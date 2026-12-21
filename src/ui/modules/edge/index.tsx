// Edge & ROBO: the outcomes table at the top is the control. Each cell is a site size (1 node,
// 2 nodes with a Witness, 3 nodes) and something that happens; pick one and watch the site respond
// on a loop. Scenario moments live in data.ts.
import { useMemo } from 'preact/hooks';
import { useEnum } from '../../../state/route';
import { Camera, type Box, type Shot } from '../../components/camera';
import { paced, readSecs, useClock, useRestartOn } from '../../components/clock';
import { Icon } from '../../components/Icon';
import { Follow, Illus, Legend, PlayBar, type Tone as ChipTone } from '../../components/controls';
import { Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { Snap, Stop, Stream, Trail, landing, type Pt } from '../../components/trail';
import { EVENTS, MATRIX, SIZES, applies, stepsFor, type EventId, type Size, type Step } from './data';

const SIZE_IDS = SIZES.map((s) => s.id);
const EVENT_IDS = EVENTS.map((e) => e.id);
const TONE_WORD = { ok: 'Keeps running', warn: 'Degraded', bad: 'Down', na: 'n/a' } as const;

/** Seconds each moment stays on screen: long enough to read its caption, plus a beat to look. */
function hold(s: Step): number {
  return Math.max(2.6, 1 + readSecs(s.k, s.text));
}

export function timelineOf(size: Size, ev: EventId) {
  const steps = stepsFor(size, ev);
  const starts: number[] = [];
  let t = 0;
  for (const s of steps) {
    starts.push(t);
    t += hold(s);
  }
  return { steps, starts, end: t, paced: paced(starts, steps.map((s) => [s.k, s.text])) };
}

function useTimeline(size: Size, ev: EventId) {
  return useMemo(() => timelineOf(size, ev), [size, ev]);
}

/** Which legend marks a scenario draws at some point, so the legend lists only those. */
function marksUsed(nodes: number, steps: Step[]) {
  const m = { stopped: false, restarted: false, healed: false, moved: false };
  steps.forEach((s, i) => {
    const prev = steps[Math.max(0, i - 1)];
    if (s.heal?.length) m.healed = true;
    const before = new Map(placeVms(nodes, prev).map((v) => [v.id, v.host]));
    for (const v of placeVms(nodes, s)) {
      const from = before.get(v.id)!;
      if (from !== v.host && (s.planned || prev.planned || s.extra)) m.moved = true;
      if (v.off || (from !== v.host && stopsOn(s, from))) m.stopped = true;
      else if (v.moved && !s.planned && !prev.planned && !s.extra) m.restarted = true;
    }
  });
  return m;
}


export default function Edge() {
  const [size, setSize] = useEnum<Size>('sz', '2', SIZE_IDS);
  const [evRaw, setEv] = useEnum<EventId>('ev', 'node', EVENT_IDS);
  const ev: EventId = applies(size, evRaw) ? evRaw : 'node';
  const tl = useTimeline(size, ev);
  const clock = useClock({ rate: 1, duration: tl.end, keys: true, poster: tl.starts[tl.starts.length - 1] + 0.8, steps: tl.paced });
  useRestartOn(clock, [size, ev]);
  const t = clock.t;
  const idx = phaseAt(tl.starts, t);
  const step = tl.steps[idx];
  const prev = tl.steps[Math.max(0, idx - 1)];
  const nodes = SIZES.find((s) => s.id === size)!.nodes;
  // Adding a node needs one more place in the drawing, kept for the whole loop so nothing shifts.
  const slots = nodes + (ev === 'expand' ? 1 : 0);
  const vms = placeVms(nodes, step);
  const running = vms.filter((v) => !v.off).length;
  const inCluster = nodes + (step.extra === 'joined' ? 1 : 0);
  const serving = inCluster - (step.down?.length ?? 0) - (step.cut?.length ?? 0);
  const cell = MATRIX.find((r) => r.ev === ev)!.cells[size];
  const tone = (n: number, of: number): ChipTone => (n === of ? 'ok' : n === 0 ? 'bad' : 'warn');
  const marks = marksUsed(nodes, tl.steps);
  const pick = (s: Size, e: EventId) => {
    setSize(s);
    setEv(e);
  };

  return (
    <Show clock={clock}
        top={<EdgeMatrix size={size} ev={ev} pick={pick} />}
        foot={
          <>
            <Follow tone={step.tone} k={step.k}>
              <p>
                {step.text} {step.illus && <Illus why={step.illus} />}
              </p>
            </Follow>
            <Kpis
              items={[
                { k: 'VMs running', v: `${running} of ${vms.length}`, tone: tone(running, vms.length) },
                { k: 'Nodes serving', v: `${serving} of ${inCluster}`, tone: tone(serving, inCluster) },
                { k: 'Outcome at this size', v: cell.word ?? TONE_WORD[cell.tone], tone: cell.tone === 'na' ? undefined : cell.tone, tip: cell.text },
              ]}
            />
          </>
        }
      >
        <div class="diagram-scroll">
          <SiteDiagram size={size} nodes={nodes} slots={slots} step={step} prev={prev} t={t} t0={tl.starts[idx]} shots={shotsFor(size, ev)} />
        </div>
        <Legend
          items={[
            { color: 'var(--ink)', label: 'VM running' },
            ...(marks.stopped ? [{ color: 'var(--bad)', label: 'VM stopped' }] : []),
            ...(marks.restarted ? [{ color: 'var(--warn)', label: 'VM restarted by HA' }] : []),
            ...(marks.healed || marks.moved
              ? [{ color: 'var(--flow)', label: [marks.healed && 'Copies being re-created', marks.moved && 'VM moving'].filter(Boolean).join(' · ') }]
              : []),
          ]}
        />
        <PlayBar
          clock={clock}
          label="Site animation"
          extra={<Illus why="Time is compressed: a resync that takes hours is drawn in seconds. Each node is drawn with a few VMs and four drives; real sites vary. The timings in the captions (30 to 60 seconds, about 15 minutes, hours) are typical, not guaranteed." />}
        />
    </Show>
  );
}

const SHORT: Partial<Record<EventId, string>> = { wan: 'Link to DC drops' };

/** The outcomes table is the control (N2-031): rows are site sizes, columns are events, and each
 *  cell plays that size and event. Status is an icon plus a word, never color alone. */
function EdgeMatrix({ size, ev, pick }: { size: Size; ev: EventId; pick: (s: Size, e: EventId) => void }) {
  return (
    <div class="edge-pick">
      <table class="edge-matrix">
        <caption class="sr-only">What each size survives: pick a cell to play it</caption>
        <thead>
          <tr>
            <th scope="col">What each size survives</th>
            {EVENTS.map((e) => (
              <th key={e.id} scope="col" class={e.id === ev ? 'on' : ''} data-group="What happens" data-label={e.label} aria-current={e.id === ev ? 'true' : undefined} title={e.tip}>
                {SHORT[e.id] ?? e.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SIZES.map((s) => (
            <tr key={s.id} class={s.id === size ? 'on' : ''}>
              <th scope="row" data-group="Site size" data-label={s.label} aria-current={s.id === size ? 'true' : undefined}>
                {s.label}
              </th>
              {EVENTS.map((e) => {
                const r = MATRIX.find((x) => x.ev === e.id)!;
                const c = r.cells[s.id];
                const on = s.id === size && r.ev === ev;
                const na = c.tone === 'na';
                return (
                  <td key={r.ev} class={on ? 'on' : ''}>
                    <button type="button" class={`edge-cell ${na ? 'na' : `${c.tone}-text`}`} disabled={na} aria-pressed={on} title={c.text} onClick={() => pick(s.id, r.ev)}>
                      {!na && <Icon name={CELL_ICON[c.tone]} />}
                      {na ? 'n/a' : c.word ?? TONE_WORD[c.tone]}
                      <span class="sr-only">
                        : {s.label}, {r.row}. {c.text}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CELL_ICON = { ok: 'ok', warn: 'warn', bad: 'bad', na: 'info' } as const;

// ── geometry ──
const W = 960;
const DC = { x: 8, y: 34, w: 250, h: 290 };
const SITE = { x: 330, y: 34, w: 622, h: 290 };
const NW = 176;
const NG = 26;
const NY = SITE.y + 58;
const NH = 196;
const H = SITE.y + SITE.h + 10;
const WAN_Y = DC.y + 50;
const WIT_Y = DC.y + 176;
const VM = 22;
const VM_GAP = 6;
const DRIVE_Y = NY + NH - 38;

const vmsPerNode = (nodes: number) => (nodes === 1 ? 6 : nodes === 2 ? 4 : 3);

/** Node places across the site: `slots` boxes, centered, narrower when four must fit. */
interface Geo {
  nw: number;
  x: (i: number) => number;
  /** VMs per row inside a node. */
  perRow: number;
}
function geo(slots: number, nodes: number): Geo {
  const nw = Math.min(NW, (SITE.w - 28 - (slots - 1) * NG) / slots);
  const x0 = SITE.x + (SITE.w - (slots * nw + (slots - 1) * NG)) / 2;
  return { nw, x: (i) => x0 + i * (nw + NG), perRow: nodes === 1 ? 3 : Math.floor((nw - 24 + VM_GAP) / (VM + VM_GAP)) };
}

interface PlacedVm {
  id: string;
  host: number;
  slot: number;
  moved: boolean;
  off: boolean;
}

/** Whether the VMs on node `i` stop in this step: the node failed, or the others cut it off. */
const stopsOn = (s: Step, i: number) => (!s.planned && !!s.down?.includes(i)) || (!!s.fenced && !!s.cut?.includes(i));

/** Where every VM runs at a moment: VMs of a down node go to `vmsTo` in turn. */
function placeVms(nodes: number, s: Step): PlacedVm[] {
  const all: { id: string; owner: number; host: number }[] = [];
  for (let o = 0; o < nodes; o++)
    for (let k = 0; k < vmsPerNode(nodes); k++) {
      const moves = s.vmsTo && !s.vmsTo.includes(o);
      all.push({ id: `${o}:${k}`, owner: o, host: moves ? s.vmsTo![k % s.vmsTo!.length] : o });
    }
  // VMs that stay keep their slots; arrivals fill in after them.
  const count = new Map<number, number>();
  const out: PlacedVm[] = [];
  for (const v of [...all.filter((v) => v.host === v.owner), ...all.filter((v) => v.host !== v.owner)]) {
    const slot = count.get(v.host) ?? 0;
    count.set(v.host, slot + 1);
    out.push({ id: v.id, host: v.host, slot, moved: v.host !== v.owner, off: !!s.vmsOff || stopsOn(s, v.host) });
  }
  return out;
}

function vmXY(g: Geo, v: PlacedVm) {
  return { x: g.x(v.host) + 12 + (v.slot % g.perRow) * (VM + VM_GAP), y: NY + 72 + Math.floor(v.slot / g.perRow) * (VM + VM_GAP) };
}

/** Center of a node's drive `d` (0..3). */
function driveXY(g: Geo, n: number, d: number) {
  const dw = (g.nw - 20) / 4;
  return { x: g.x(n) + 10 + d * dw + (dw - 6) / 2, y: DRIVE_Y + 13 };
}

const MODE_CLS: Record<string, string> = { 'Two-node mode': 'ok-fill', 'Three-node cluster': 'ok-fill', 'Adding N3': 'flow-fill' };
const EXTRA_WORD = { new: { w: 'new node', c: 'flow-fill' }, blocked: { w: '✕ cannot join', c: 'bad-fill' } } as const;


/** The part of the site where this step's change happens; nothing for a step about the whole of it. */
function lookAt(s: Step, prev: Step, nodes: number, g: Geo): Box | undefined {
  const span = (a: number, b: number, y: number, h: number): Box => ({ x: g.x(a) - 8, y, w: g.x(b) - g.x(a) + g.nw + 16, h });
  const node = (i: number) => span(i, i, NY - 20, NH + 56);
  if (s.ask) return { x: DC.x, y: WIT_Y - 24, w: g.x(1) + g.nw - DC.x, h: 130 };
  if (s.peer && !prev.peer) return span(0, 1, NY - 34, NH + 44);
  const before = placeVms(nodes, prev);
  if (placeVms(nodes, s).some((v) => v.host !== before.find((b) => b.id === v.id)!.host)) return span(0, nodes - 1, NY - 20, NH + 56);
  if (s.heal?.length) return span(Math.min(...s.heal.flat()), Math.max(...s.heal.flat()), NY - 20, NH + 56);
  // once the fault has been shown, what follows is about the other nodes too
  // two nodes: the whole site, so the mode label in its corner stays lit
  if (nodes === 2 && ((s.disk && prev.disk) || (s.down && prev.down))) return { x: SITE.x, y: SITE.y, w: SITE.w, h: SITE.h };
  if (s.fenced && !prev.fenced) return span(0, nodes - 1, NY - 20, NH + 56);
  if (s.disk) return node(s.disk[0]);
  if (s.extra) return node(nodes);
  const hit = s.down?.[0] ?? s.cut?.[0];
  if (hit !== undefined) return node(hit);
  if (s.wan && !prev.wan) return { x: DC.x, y: DC.y - 24, w: SITE.x - DC.x + 20, h: DC.h + 28 };
  return undefined;
}

/** The camera goes to what each step changes and pulls back for the last one. */
export function shotsFor(size: Size, ev: EventId): Shot[] {
  const { steps, starts } = timelineOf(size, ev);
  const nodes = SIZES.find((x) => x.id === size)!.nodes;
  const g = geo(nodes + (ev === 'expand' ? 1 : 0), nodes);
  return steps.map((s, i) => ({ at: starts[i], box: i && i < steps.length - 1 ? lookAt(s, steps[i - 1], nodes, g) : undefined }));
}

function SiteDiagram({ size, nodes, slots, step, prev, t, t0, shots }: { size: Size; nodes: number; slots: number; step: Step; prev: Step; t: number; t0: number; shots: readonly Shot[] }) {
  const g = geo(slots, nodes);
  const NW = g.nw;
  const nodeX = (_: number, i: number) => g.x(i);
  const down = new Set(step.down ?? []);
  const cut = new Set(step.cut ?? []);
  const members = nodes + (step.extra === 'joined' ? 1 : 0);
  const two = size === '2';
  const wanCut = !!step.wan;
  const vms = placeVms(nodes, step);
  const before = new Map(placeVms(nodes, prev).map((v) => [v.id, v]));
  // VMs that change nodes: each draws its line first, in a lane above the VMs, and appears on the new node when it lands
  const MOVE = 1.2;
  const planned = !!(step.planned || prev.planned);
  const movers = vms.filter((v) => before.get(v.id)!.host !== v.host);
  const vmWay = (v: PlacedVm): Pt[] => {
    const [a, b] = [vmXY(g, before.get(v.id)!), vmXY(g, v)];
    const lane = NY + 61 + movers.indexOf(v) * Math.min(3.5, 9 / Math.max(1, movers.length - 1));
    // from a lower row, up through the gap beside the VM above
    const up = (p: { x: number; y: number }): Pt[] => (p.y > NY + 72 ? [[p.x, p.y + VM / 2], [p.x - VM_GAP / 2, p.y + VM / 2], [p.x - VM_GAP / 2, lane]] : [[p.x + VM / 2, p.y], [p.x + VM / 2, lane]]);
    return [...up(a), ...up(b).reverse()];
  };
  /** A node that fails cracks as one piece, with the VMs on it; one that is down for an upgrade does not. */
  const box = (i: number) => ({ whole: true, x: nodeX(nodes, i), y: NY, w: NW, h: NH, age: !down.has(i) || step.planned ? 0 : step !== prev && prev.down?.includes(i) ? undefined : t - t0 });
  // each node's own way to the Witness, between the sites and under the nodes; the two never cross
  const wit = (i: number): Pt[] => {
    const x = (DC.x + DC.w + SITE.x) / 2 + (i ? -8 : 8);
    const y = WIT_Y + 27 + (i ? 8 : -8);
    const lane = NY + NH + (i ? 30 : 21);
    const n = nodeX(nodes, i) + NW / 2;
    return [[n, NY + NH], [n, lane], [x, lane], [x, y], [DC.x + DC.w - 16, y]];
  };

  return (
    <svg class="diagram edge-dia" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${SIZES.find((s) => s.id === size)!.label} cluster at a branch site, managed from the data center. ${step.k}: ${step.text}`}>
     <Camera shots={shots} w={W} h={H}>
      {/* data center */}
      <rect x={DC.x} y={DC.y} width={DC.w} height={DC.h} class="frame" />
      <text x={DC.x + 12} y={DC.y - 12} class="edge-cap muted">
        Data center
      </text>
      <rect x={DC.x + 16} y={DC.y + 18} width={DC.w - 32} height={64} class="ink-fill" />
      <text x={DC.x + DC.w / 2} y={DC.y + 45} text-anchor="middle" class="edge-t" style={{ fill: 'var(--ink-text)' }}>
        Prism Central
      </text>
      <text x={DC.x + DC.w / 2} y={DC.y + 66} text-anchor="middle" class="edge-s" style={{ fill: 'var(--ink-text)', opacity: 0.85 }}>
        manages every site
      </text>
      {['Site 2', 'Site 3', 'Site 4'].map((s, i) => (
        <g key={s}>
          <rect x={DC.x + 16 + i * 74} y={DC.y + 100} width={66} height={34} class="node-box" />
          <text x={DC.x + 49 + i * 74} y={DC.y + 122} text-anchor="middle" class="edge-xs muted">
            {s}
          </text>
        </g>
      ))}
      {two && (
        <g class={step.ask ? 'lit' : undefined}>
          <rect x={DC.x + 16} y={WIT_Y} width={DC.w - 32} height={54} class={`node-box${step.ask ? ' sel' : ''}`} />
          <text x={DC.x + DC.w / 2} y={WIT_Y + 23} text-anchor="middle" class="edge-t">
            Witness VM
          </text>
          <text x={DC.x + DC.w / 2} y={WIT_Y + 42} text-anchor="middle" class="edge-xs muted">
            {wanCut ? 'out of reach' : step.ask ? 'deciding who carries on' : 'separate failure domain'}
          </text>
        </g>
      )}

      <rect x={SITE.x} y={SITE.y} width={SITE.w} height={SITE.h} class="frame" />
      {/* the WAN, with status flowing to Prism Central while it is up */}
      <line x1={DC.x + DC.w} y1={WAN_Y} x2={SITE.x} y2={WAN_Y} class={`wire${wanCut ? ' bad' : ''}`} />
      {wanCut && <Stop x={(DC.x + DC.w + SITE.x) / 2} y={WAN_Y} />}
      <text x={(DC.x + DC.w + SITE.x) / 2} y={WAN_Y - 10} text-anchor="middle" class={`edge-xs ${wanCut ? 'bad-fill' : 'muted'}`}>
        {wanCut ? '✕ WAN down' : 'WAN'}
      </text>
      {!wanCut && <Stream path={[[SITE.x, WAN_Y], [DC.x + DC.w, WAN_Y]]} t={t} tone="ok" w={6} n={1} />}
      {two &&
        [0, 1].map((i) => {
          const p = wit(i);
          return (
            <g key={i}>
              <polyline points={p.map((q) => q.join()).join(' ')} class={`wire${wanCut ? ' bad' : ''}`} />
              {step.ask && <Stream path={p} t={t + i} w={6} n={2} />}
            </g>
          );
        })}

      {/* site */}
      <text x={SITE.x + 12} y={SITE.y - 12} class="edge-cap muted">
        Branch site
      </text>
      <text x={SITE.x + 14} y={SITE.y + 28} class="edge-s muted">
        Prism Element runs on the cluster
      </text>
      {step.mode && (
        <text x={SITE.x + SITE.w - 14} y={SITE.y + 28} text-anchor="end" class={`edge-s edge-mode ${MODE_CLS[step.mode] ?? 'warn-fill'}`}>
          {step.mode}
        </text>
      )}
      {/* links between the nodes; when they lose contact, the one next to N1 is cut */}
      {Array.from({ length: members - 1 }, (_, i) => {
        const broken = !!step.peer && i === 0;
        return (
          <g key={`l${i}`}>
            <line x1={nodeX(nodes, i) + NW} y1={NY + 47} x2={nodeX(nodes, i + 1)} y2={NY + 47} class={`wire${broken ? ' bad' : ''}`} />
            {broken && <Stop x={nodeX(nodes, 0) + NW + NG / 2} y={NY + 47} />}
            {broken && (
              <text x={nodeX(nodes, 0) + NW + NG / 2} y={NY - 10} text-anchor="middle" class="edge-s bad-fill">
                ✕ no link
              </text>
            )}
          </g>
        );
      })}
      {Array.from({ length: members }, (_, i) => {
        const isDown = down.has(i);
        const planned = isDown && step.planned;
        const off = cut.has(i);
        const warm = planned || (off && !isDown);
        const x = nodeX(nodes, i);
        return (
          <g key={i}>
            <Snap {...box(i)}>
              <rect x={x} y={NY} width={NW} height={NH} class={`node-box ${isDown ? (planned ? 'warn' : 'down') : off ? 'warn' : ''}`} />
            </Snap>
            <text x={x + 12} y={NY + 24} class="edge-t">
              N{i + 1}
            </text>
            <text x={x + NW - 12} y={NY + 24} text-anchor="end" class={`edge-xs ${isDown ? (planned ? 'warn-fill' : 'bad-fill') : off ? 'warn-fill' : 'ok-fill'}`}>
              {isDown ? (planned ? '⚠ upgrading' : '✕ down') : off ? `⚠ ${step.cutWord ?? 'cut off'}` : '✓ up'}
            </text>
           <Snap {...box(i)}>
            <rect x={x + 10} y={NY + 36} width={NW - 20} height={22} class={`cvm ${isDown ? (planned ? 'warn' : 'down') : off ? 'warn' : ''}`} />
            <text x={x + 18} y={NY + 51} class="edge-xs" style={{ fill: warm ? 'var(--bg)' : 'var(--part-cvm-text)' }}>
              CVM
            </text>
            <text x={x + 12} y={DRIVE_Y - 8} class="edge-xs muted">
              drives
            </text>
            {Array.from({ length: 4 }, (_, d) => {
              const dw = (NW - 20) / 4;
              const bad = step.disk && step.disk[0] === i && step.disk[1] === d;
              return <rect key={d} x={x + 10 + d * dw} y={DRIVE_Y} width={dw - 6} height={26} class={`disk${bad ? ' failed' : ''}`} />;
            })}
           </Snap>
          </g>
        );
      })}
      {/* the node being added, before it joins */}
      {step.extra && step.extra !== 'joined' && (() => {
        const x = nodeX(nodes, nodes);
        const cluster = step.extra === 'cluster';
        const word = step.extra === 'cluster' ? null : EXTRA_WORD[step.extra];
        return (
          <g class="edge-new">
            <rect x={x} y={NY} width={NW} height={NH} class={`node-box ${step.extra === 'blocked' ? 'down' : ''}`} />
            <text x={x + 12} y={NY + 24} class="edge-t">
              {cluster ? 'New cluster' : `N${nodes + 1}`}
            </text>
            {word && (
              <text x={x + NW - 12} y={NY + 24} text-anchor="end" class={`edge-xs ${word.c}`}>
                {word.w}
              </text>
            )}
            <text x={x + 12} y={NY + 51} class="edge-xs muted">
              {cluster ? 'built on new nodes' : 'imaged to match'}
            </text>
            <text x={x + 12} y={DRIVE_Y - 8} class="edge-xs muted">
              drives
            </text>
            {Array.from({ length: 4 }, (_, d) => {
              const dw = (NW - 20) / 4;
              return <rect key={d} x={x + 10 + d * dw} y={DRIVE_Y} width={dw - 6} height={26} class="disk" />;
            })}
          </g>
        );
      })()}
      {movers.map((v) => (
        <Trail key={`m${v.id}`} path={vmWay(v)} p={Math.max(1e-3, ease(prog(t, t0, t0 + MOVE)))} o={1 - prog(t, t0 + MOVE + 1, t0 + MOVE + 1.4)} tone={planned || step.extra ? 'flow' : 'warn'} w={3} />
      ))}
      {vms.map((v) => {
        const was = before.get(v.id)!;
        const moves = was.host !== v.host;
        const at = moves && t < t0 + MOVE ? was : v;
        const p = vmXY(g, at);
        const cls = at.off || stopsOn(step, at.host) ? 'failed' : at === v && v.moved && !planned && !step.extra ? 'restart' : 'hl';
        return (
          <g key={v.id} transform={moves && at === v ? landing(p.x + VM / 2, p.y + VM / 2, t - t0 - MOVE) : undefined}>
            <Snap {...box(at.host)}>
              <rect x={p.x} y={p.y} width={VM} height={VM} class={`vm ${cls}`} />
            </Snap>
          </g>
        );
      })}
      {(step.heal ?? []).map(([a, b], j) => {
        const same = a === b;
        // under the drives, within one node or across to another
        const p0 = driveXY(g, a, same || a > b ? 0 : 3);
        const p1 = driveXY(g, b, same || a > b ? 3 : 0);
        const lane = NY + NH + 10 + (same ? 0 : j * 10);
        return <Stream key={j} path={[[p0.x, DRIVE_Y + 26], [p0.x, lane], [p1.x, lane], [p1.x, DRIVE_Y + 26]]} t={t} w={6} n={3} />;
      })}
     </Camera>
    </svg>
  );
}
