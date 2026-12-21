// Erasure coding tab: data is written as RF copies, write-cold data is encoded into one strip
// (data pieces plus parity, each on a different node) and the extra copies are deleted. A node
// fails, the lost strip piece is recomputed from the rest of its strip and lost hot copies are
// copied again. The model lives in src/engine/stripspread.ts; this file only animates it.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { useScenario } from '../../../state/scenario';
import { planStrip, blendedOverhead, type StripPlan } from '../../../engine/stripspread';
import type { RF } from '../../../engine/rules';
import { Camera, type Shot } from '../../components/camera';
import { paced, useClock, useRestartOn } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar, type Tone } from '../../components/controls';
import { Choice, Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { Fly, Snap } from '../../components/trail';
import { PieceLine, RebuildLine, Shape, along, laneOf, overTop } from './shapes';

const W = 960;
const PAD = 8;
const TOP = 160;
const GAP = 14;
const FLIGHT = 0.7;
/** Illustrative share of data that is write-cold, for the blended number. */
const COLD_SHARE = 0.5;

type Item = { key: string; piece: number; node: number; slot: number; parity?: boolean };

export function ecTimeline(plan: StripPlan) {
  const pieces = plan.cold.length + plan.hot.length;
  const dt = 0.45;
  const t0 = 0.5;
  const writesEnd = t0 + (pieces - 1) * dt + FLIGHT;
  const encode = writesEnd + 0.8;
  const free = encode + 1.9;
  const fail = free + 1.8;
  const rebuild = fail + 1.4;
  const done = rebuild + 1.4 + 0.7;
  const end = done + 2.4;

  // Slots in arrival order per node: writes, then parity, then rebuilt pieces.
  const count = Array.from({ length: plan.nodes }, () => 0);
  const writes: (Item & { at: number })[] = [];
  const all = [...plan.cold, ...plan.hot].sort((a, b) => a.piece - b.piece);
  for (const p of all) p.copies.forEach((node, k) => writes.push({ key: `w${p.piece}.${k}`, piece: p.piece, node, slot: count[node]++, at: t0 + p.piece * dt }));
  const parity = plan.members.filter((m) => m.role === 'parity').map((m) => ({ key: `p${-m.id}`, piece: m.id, node: m.node, slot: count[m.node]++, parity: true }));
  const remade = plan.recompute.map((r) => ({ key: `r${r.id}`, piece: r.id, node: r.to, slot: count[r.to]++, parity: r.role === 'parity', reads: r.reads }));
  const recopied = plan.recopy.map((r, i) => ({ key: `c${r.piece}.${i}`, piece: r.piece, node: r.to, slot: count[r.to]++, from: r.from }));
  const freed = new Set(plan.freed.map((f) => `${f.piece}@${f.node}`));
  const strip = new Set(plan.members.filter((m) => m.role === 'data').map((m) => `${m.id}@${m.node}`));
  const maxSlot = Math.max(...count);
  return { t0, dt, writesEnd, encode, free, fail, rebuild, done, end, writes, parity, remade, recopied, freed, strip, maxSlot };
}

function layout(plan: StripPlan, maxSlot: number) {
  const nW = (W - PAD * 2 - GAP * (plan.nodes - 1)) / plan.nodes;
  const cols = Math.max(2, Math.min(4, Math.floor((nW - 10) / 22)));
  const sz = Math.min(36, (nW - 10) / cols);
  const nH = 34 + Math.ceil((maxSlot || 1) / cols) * sz + 12;
  return { nW, cols, sz, nH, H: TOP + nH + 30, nodeX: (n: number) => PAD + n * (nW + GAP) };
}

/** The camera goes to the nodes that fail, then watches the survivors rebuild what was on them. */
export function shotsFor(plan: StripPlan): Shot[] {
  const tl = ecTimeline(plan);
  const { nW, nH, H, nodeX } = layout(plan, tl.maxSlot);
  const [a, b] = [Math.min(...plan.failed), Math.max(...plan.failed)];
  return [
    { at: 0 },
    { at: tl.fail, box: { x: nodeX(a) - 6, y: TOP - 6, w: nodeX(b) - nodeX(a) + nW + 12, h: nH + 12 } },
    { at: tl.rebuild + 0.2, box: { x: 0, y: TOP - 4, w: W, h: H - TOP + 4 } },
    { at: tl.done },
  ];
}

function Picture({ plan, tl, t }: { plan: StripPlan; tl: ReturnType<typeof ecTimeline>; t: number }) {
  const nodes = plan.nodes;
  const { nW, cols, sz, nH, H, nodeX } = layout(plan, tl.maxSlot);
  const down = new Set(plan.failed);
  const isDown = (n: number) => down.has(n) && t >= tl.fail;
  const box = (n: number) => ({ whole: true, x: nodeX(n), y: TOP, w: nW, h: nH, age: isDown(n) ? t - tl.fail : 0 });
  const at = (n: number, s: number) => {
    const x0 = nodeX(n) + (nW - cols * sz) / 2;
    return { x: x0 + (s % cols) * sz + sz / 2, y: TOP + 34 + Math.floor(s / cols) * sz + sz / 2 };
  };
  const src = { x: W / 2, y: 62 };
  const r = sz * 0.32;
  const parityAt = tl.encode + 1.2;
  const lanes = Math.max(tl.parity.length, tl.remade.length + tl.recopied.length);
  /** Reads for one new piece share a lane under the nodes, so they arrive as one line. */
  const under = (a: { x: number; y: number }, b: { x: number; y: number }, lane = 0) => overTop(a, b, laneOf(lane, lanes, TOP + nH + 7, TOP + nH + 25));
  const lines: JSX.Element[] = [];

  // Parity being computed: every data piece of the strip feeds the parity piece(s).
  tl.parity.forEach((par, i) => {
    for (const w of tl.writes.filter((x) => tl.strip.has(`${x.piece}@${x.node}`)))
      lines.push(<Fly key={`pl${par.key}${w.key}`} t={t} a={tl.encode} b={parityAt} end={parityAt + 0.6} path={under(at(w.node, w.slot), at(par.node, par.slot), i)} w={6} tone={i ? 'alt' : 'flow'} />);
  });
  // A lost strip piece is recomputed by reading every surviving piece of its strip.
  const remadeAt = tl.rebuild + 1.4;
  tl.remade.forEach((m, i) => {
    const sources = [...tl.writes.filter((w) => tl.strip.has(`${w.piece}@${w.node}`) && !down.has(w.node)), ...tl.parity.filter((x) => !down.has(x.node))];
    for (const s of sources) lines.push(<Fly key={`rl${m.key}${s.key}`} t={t} a={tl.rebuild} b={remadeAt} end={remadeAt + 0.6} path={under(at(s.node, s.slot), at(m.node, m.slot), i)} w={6} tone={i ? 'alt' : 'flow'} />);
  });

  const items: JSX.Element[] = [];
  for (const w of tl.writes) {
    if (t < w.at) continue;
    const to = at(w.node, w.slot);
    const k = ease(prog(t, w.at, w.at + FLIGHT));
    const path = overTop(src, to, 78);
    const [x, y] = along(path, k);
    lines.push(<PieceLine key={`wl${w.key}`} t={t} a={w.at} b={w.at + FLIGHT} path={path} />);
    const isFreed = tl.freed.has(`${w.piece}@${w.node}`);
    if (isFreed && t >= tl.free + 0.9) continue;
    const fading = isFreed && t >= tl.free;
    const cls = isDown(w.node) ? 'cp-lost' : fading ? 'cp-freed' : 'cp-copy';
    items.push(
      <Snap key={w.key} {...box(w.node)}>
        <Shape kind={w.piece} x={x} y={y} r={r} cls={cls} style={fading ? { opacity: 1 - prog(t, tl.free, tl.free + 0.9) } : undefined} />
      </Snap>,
    );
  }
  const parityTile = (key: string, c: { x: number; y: number }, cls: string) => (
    <g key={key} class={cls}>
      <rect x={c.x - 16} y={c.y - 12} width={32} height={24} rx={3} />
      <text x={c.x} y={c.y + 4} text-anchor="middle">
        P
      </text>
    </g>
  );
  if (t >= parityAt) for (const par of tl.parity) items.push(<Snap key={par.key} {...box(par.node)}>{parityTile(par.key, at(par.node, par.slot), isDown(par.node) ? 'cp-par lost' : 'cp-par')}</Snap>);
  if (t >= remadeAt)
    for (const m of tl.remade) {
      const c = at(m.node, m.slot);
      const fresh = t < remadeAt + 0.9;
      if (m.parity) items.push(parityTile(m.key, c, fresh ? 'cp-par new' : 'cp-par'));
      else items.push(<Shape key={m.key} kind={m.piece} x={c.x} y={c.y} r={r} cls={fresh ? 'cp-new' : 'cp-copy'} />);
    }
  plan.recopy.forEach((rc, i) => {
    const m = tl.recopied[i];
    const start = tl.rebuild + 0.3 + i * 0.15;
    if (t < start) return;
    const fromItem = tl.writes.find((w) => w.piece === rc.piece && w.node === rc.from)!;
    const from = at(fromItem.node, fromItem.slot);
    const to = at(m.node, m.slot);
    const k = ease(prog(t, start, start + 0.9));
    const path = under(from, to, i + tl.remade.length);
    const [x, y] = along(path, k);
    const fresh = t < start + 1.7;
    lines.push(<RebuildLine key={`cl${m.key}`} t={t} a={start} b={start + 0.9} path={path} />);
    items.push(<Shape key={m.key} kind={m.piece} x={x} y={y} r={r} cls={fresh ? 'cp-new' : 'cp-copy'} />);
  });

  // The strip as one row, A B C D | P, with a line to the node where each member lives.
  const remadeAt2 = tl.rebuild + 1.4;
  const members = [...plan.members.filter((m) => m.role === 'data'), ...plan.members.filter((m) => m.role === 'parity')];
  const cw = 40;
  const gapP = 22;
  const rowW = members.length * cw + gapP;
  const rx0 = W / 2 - rowW / 2;
  const rowY = 118;
  const ties: JSX.Element[] = [];
  const cells = members.map((m, i) => {
    const cx = rx0 + i * cw + cw / 2 + (m.role === 'parity' ? gapP : 0);
    const shown = t >= (m.role === 'parity' ? parityAt : tl.encode);
    let node = m.node;
    let slot = m.role === 'parity' ? tl.parity.find((p) => p.piece === m.id)!.slot : tl.writes.find((w) => w.piece === m.id && w.node === m.node)!.slot;
    const re = tl.remade.find((x) => x.piece === m.id);
    if (re && t >= remadeAt2) {
      node = re.node;
      slot = re.slot;
    }
    const gone = isDown(node);
    if (shown) {
      const to = at(node, slot);
      ties.push(<line key={`tie${m.id}`} class={`wire${gone ? ' bad' : ''}`} x1={cx} y1={rowY + 13} x2={to.x} y2={TOP} />);
    }
    if (!shown) return <rect key={`s${m.id}`} class="cp-slot" x={cx - 16} y={rowY - 12} width={32} height={24} rx={3} />;
    if (m.role === 'parity') return parityTile(`sp${m.id}`, { x: cx, y: rowY }, gone ? 'cp-par lost' : 'cp-par');
    return <Shape key={`sd${m.id}`} kind={m.id} x={cx} y={rowY} r={r} cls={gone ? 'cp-lost' : 'cp-copy'} />;
  });
  const sepX = rx0 + plan.strip.data * cw + gapP / 2;

  return (
    <svg class="diagram cp-spread" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Erasure coding on ${nodes} nodes: write-cold data is encoded into a ${plan.strip.data}/${plan.strip.parity} strip, each piece on a different node, and a lost piece is rebuilt from the rest of its strip.`}>
     <Camera shots={shotsFor(plan)} w={W} h={H}>
      <rect class="cp-src" x={W / 2 - 90} y={18} width={180} height={40} />
      <text x={W / 2} y={43} text-anchor="middle" class="cp-src-t">
        Apps write data
      </text>
      {Array.from({ length: nodes }, (_, n) => (
        <g key={n}>
          <Snap {...box(n)}>
            <rect class={`node-box${isDown(n) ? ' down' : ''}`} x={nodeX(n)} y={TOP} width={nW} height={nH} />
          </Snap>
          {isDown(n) && (
            <text x={nodeX(n) + nW - 8} y={TOP + 21} text-anchor="end" class="bad-fill d-fine" style={{ fontWeight: 600 }}>
              ✕ down
            </text>
          )}
        </g>
      ))}
      <g aria-hidden="true">{lines}</g>
      {Array.from({ length: nodes }, (_, n) => (
        <text key={`n${n}`} x={nodeX(n) + 10} y={TOP + 21} class={`d-title${isDown(n) ? '' : ' cp-nl'}`} style={{ fontWeight: 600 }}>
          N{n + 1}
        </text>
      ))}
      <text x={rx0 - 12} y={rowY + 4} text-anchor="end" class="d-label cp-strip-t">
        Example {plan.strip.data}+{plan.strip.parity} strip
      </text>
      <line x1={sepX} x2={sepX} y1={rowY - 14} y2={rowY + 14} class="wire" />
      <g aria-hidden="true">{ties}</g>
      {cells}
      {items}
     </Camera>
    </svg>
  );
}

const x2 = (v: number) => `${v.toFixed(2).replace(/0$/, '')}×`;

export function captionsOf(plan: StripPlan, rf: RF): { tone: Tone | 'ink'; k: string; text: string }[] {
  const { data, parity } = plan.strip;
  const ec = plan.overhead.strip;
  const names = plan.failed.map((n) => `N${n + 1}`).join(' and ');
  const lostPieces = plan.recompute.length;
  return [
    { tone: 'ink' as const, k: 'Copies written', text: `New data is written as ${rf} copies on different nodes, like any other data.` },
    { tone: 'flow' as const, k: 'Cold data encoded', text: `Data that has not been overwritten for a while is encoded in the background into a strip: ${data} data pieces and ${parity} parity piece${parity === 1 ? '' : 's'} (P), each on a different node. The lines show where each member lives.` },
    { tone: 'ok' as const, k: 'Extra copies deleted', text: `The encoded data’s extra copies are deleted, so cold data uses ${x2(ec)} its size instead of ${rf}×. Hot data keeps its copies.` },
    { tone: 'bad' as const, k: rf === 2 ? 'A node fails' : 'Two nodes fail at once', text: `${names} ${rf === 2 ? 'goes' : 'go'} down. The strip loses ${lostPieces === 1 ? 'a piece' : `${lostPieces} pieces`} and some hot copies are gone, but nothing is lost.` },
    { tone: 'flow' as const, k: 'Lost pieces rebuilt', text: `A lost strip piece is recomputed by reading the rest of its strip, which takes more work than copying. Lost hot copies are simply copied again.` },
    { tone: 'ok' as const, k: 'Protected again', text: `Full protection again, with less capacity spent on cold data than ${rf} copies would use.` },
  ];
}

export const startsOf = (tl: ReturnType<typeof ecTimeline>) => [0, tl.encode, tl.free, tl.fail, tl.rebuild, tl.done];

export function EcView() {
  const { cfg, set } = useScenario();
  const rf: RF = cfg.rf === 3 ? 3 : 2;
  const plan = useMemo(() => planStrip(rf), [rf]);
  const tl = useMemo(() => ecTimeline(plan), [plan]);
  const { data, parity } = plan.strip;
  const ec = plan.overhead.strip;
  const blend = blendedOverhead(rf, ec, COLD_SHARE);

  const captions = captionsOf(plan, rf);
  const starts = startsOf(tl);
  const clock = useClock({ rate: 1, duration: tl.end, keys: true, poster: tl.done + 0.5, steps: paced(starts, captions.map((c) => [c.k, c.text])) });
  useRestartOn(clock, [rf]);
  const t = clock.t;
  const phase = phaseAt(starts, t);
  const caption = captions[phase];

  const bars = [
    { k: `Copies only (RF${rf})`, v: 1 / rf, note: '' },
    { k: 'Half the data write-cold', v: 1 / blend, note: 'illustrative' },
    { k: 'All data write-cold', v: 1 / ec, note: 'theoretical maximum, rarely reached' },
  ];

  return (
    <Show clock={clock}
      top={
        <Choice<RF>
          label="Copies"
          value={rf}
          onChange={(v) => set({ rf: v, ft: v, ecx: false })}
          options={[
            { value: 2, label: 'RF2 · 4/1 strip' },
            { value: 3, label: 'RF3 · 4/2 strip' },
          ]}
        />
      }
      foot={
        <>
          <Follow tone={caption.tone} k={caption.k}>
            <p>{caption.text}</p>
          </Follow>
          <Kpis
            items={[
              { k: `Copies (RF${rf})`, v: `${rf}×`, sub: 'space per unit of data' },
              { k: `Strip ${data}/${parity}`, v: x2(ec), sub: 'for write-cold data', tone: 'ok' },
              { k: 'Half the data cold', v: x2(blend), sub: 'illustrative blend', tip: 'Assumes half the data is write-cold. Real savings depend on how much of your data stays cold, so size on copies and treat erasure coding as a bonus until measured.' },
            ]}
          />
          <div class="cp-ec" role="img" aria-label={`Usable share of raw capacity before the rebuild reserve: ${bars.map((b) => `${b.k} ${Math.round(b.v * 100)}%`).join(', ')}`}>
            <div class="cp-ec-h">Usable share of raw, before the rebuild reserve</div>
            {bars.map((b) => (
              <div class="cp-ec-row" key={b.k}>
                <span class="k">{b.k}</span>
                <span class="bar">
                  <i style={{ width: `${Math.round(b.v * 100)}%` }} />
                </span>
                <span class="v">
                  {Math.round(b.v * 100)}%{b.note && <small> {b.note}</small>}
                </span>
              </div>
            ))}
          </div>
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture plan={plan} tl={tl} t={t} />
      </div>
      <Legend
        items={[
          { color: 'var(--ink)', label: 'Copy of a piece of data' },
          { color: 'var(--line-2)', label: 'Where each strip piece lives' },
          { color: 'var(--flow)', label: 'Parity (P), a re-created piece, and what it is made from' },
          ...(rf === 3 ? [{ color: 'var(--flow-alt)', label: 'Reads for the second piece' }] : []),
          { color: 'var(--bad)', label: 'Piece lost with the failed node' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Erasure coding animation"
        extra={<Illus why={`Shown on 8 nodes with one strip of ${data} cold pieces and three hot pieces. Encoding happens in the background long after data is written; it is compressed here. Strip width depends on the configuration and cluster size.`} />}
      />
    </Show>
  );
}
