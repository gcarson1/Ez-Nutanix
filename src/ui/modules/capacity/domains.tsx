// Blocks and racks tab: nodes sit in blocks (chassis) or racks. With block or rack awareness,
// the two copies of every piece go to different blocks or racks, so a whole one can fail
// without losing access to anything. When it fails, HA restarts its VMs in the other blocks or
// racks at once, the copies are re-created, and at the end the block or rack comes back. "Node only" shows the risk without awareness: a piece
// whose copies share a block has no copy online while that block is down. The model lives in
// src/engine/domainspread.ts; this file only animates it.
import { useMemo } from 'preact/hooks';
import { useEnum } from '../../../state/route';
import { planDomains, type Awareness, type DomainPlan } from '../../../engine/domainspread';
import { Camera, type Shot } from '../../components/camera';
import { paced, useClock, useRestartOn } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar, type Tone } from '../../components/controls';
import { Choice, Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { NodeFrame, VmBox } from '../../components/parts';
import { Fly, Snap, landing, type Pt } from '../../components/trail';
import { PieceLine, RebuildLine, Shape, along, laneOf, overTop, xy } from './shapes';

const W = 960;
const PAD = 8;
const TOP = 96;
const NODE_GAP = 8;
const GROUP_GAP = 18;
const FP = 8; // frame padding
const LABEL = 22; // group label height inside the frame
const FLIGHT = 0.7;
const VMS_PER_NODE = 2;
const VM_H = 18;
const VM_ROW = 3 * (VM_H + 3) + 4; // the area under each node's data where its VMs run (up to 3 stacked)

export function domainTimeline(plan: DomainPlan) {
  const dt = 0.42;
  const t0 = 0.5;
  const writesEnd = t0 + (plan.pieces - 1) * dt + FLIGHT;
  const fail = writesEnd + 1;
  const vms = fail + 1.4;
  const rebuild = vms + 1.6;
  const gap = 0.16;
  const done = rebuild + Math.max(0, plan.rebuild.length - 1) * gap + 0.9 + 0.4;
  const back = done + 2;
  const end = back + 2.6;
  return { t0, dt, fail, vms, rebuild, gap, done, back, end };
}

function layout(plan: DomainPlan) {
  const { nodes, groups, groupOf } = plan;
  const perGroup = nodes / groups;
  const avail = W - PAD * 2 - (groups - 1) * GROUP_GAP - groups * FP * 2;
  const nW = (avail - (nodes - groups) * NODE_GAP) / nodes;
  const cols = Math.max(2, Math.min(4, Math.floor((nW - 10) / 22)));
  const sz = Math.min(34, (nW - 10) / cols);
  const maxSlot = Math.max(...plan.copies.map((c) => c.slot), ...plan.rebuild.map((r) => r.slot)) + 1;
  const rows = Math.ceil(maxSlot / cols);
  const nH = 30 + rows * sz + 10 + VM_ROW;
  const frameW = perGroup * nW + (perGroup - 1) * NODE_GAP + FP * 2;
  const frameH = LABEL + nH + FP;
  const H = TOP + frameH + 34;
  const groupX = (g: number) => PAD + g * (frameW + GROUP_GAP);
  const nodeX = (n: number) => groupX(groupOf[n]) + FP + (n % perGroup) * (nW + NODE_GAP);
  return { nW, cols, sz, nH, frameW, frameH, H, groupX, nodeX };
}

/** The camera goes to what goes down, then the VMs restarting, then the copies being re-created. */
export function shotsFor(plan: DomainPlan): Shot[] {
  const tl = domainTimeline(plan);
  const { nH, frameW, frameH, H, groupX } = layout(plan);
  const nodeY = TOP + LABEL;
  const failed = { x: groupX(plan.failedGroup) - 6, y: TOP - 6, w: frameW + 12, h: frameH + 12 };
  return [
    { at: 0 },
    { at: tl.fail, box: failed },
    { at: tl.vms, box: { x: 0, y: nodeY + nH - VM_ROW - 6, w: W, h: H - (nodeY + nH - VM_ROW - 6) } },
    { at: tl.rebuild, box: { x: 0, y: 40, w: W, h: nodeY + nH - VM_ROW - 34 } },
    { at: tl.done },
    { at: tl.back, box: failed },
    { at: tl.back + 1.8 },
  ];
}

function Picture({ plan, tl, t }: { plan: DomainPlan; tl: ReturnType<typeof domainTimeline>; t: number }) {
  const { nodes, groups } = plan;
  const { nW, cols, sz, nH, frameW, frameH, H, groupX, nodeX } = layout(plan);
  const nodeY = TOP + LABEL;
  const at = (n: number, s: number) => {
    const x0 = nodeX(n) + (nW - cols * sz) / 2;
    return { x: x0 + (s % cols) * sz + sz / 2, y: nodeY + 30 + Math.floor(s / cols) * sz + sz / 2 };
  };
  const failed = t >= tl.fail && t < tl.back;
  const isBack = t >= tl.back;
  const down = new Set(plan.failedNodes);
  // Each node runs two VMs; the failed nodes' VMs restart round-robin on the surviving nodes.
  const up = Array.from({ length: nodes }, (_, n) => n).filter((n) => !down.has(n));
  const vmW = nW - 16;
  const vmAt = (n: number, k: number) => ({ x: nodeX(n) + 8, y: nodeY + nH - VM_ROW + 2 + k * (VM_H + 3) });
  const vms = Array.from({ length: nodes * VMS_PER_NODE }, (_, v) => {
    const home = Math.floor(v / VMS_PER_NODE);
    const j = plan.failedNodes.indexOf(home) * VMS_PER_NODE + (v % VMS_PER_NODE);
    const host = down.has(home) ? up[j % up.length] : home;
    const slot = down.has(home) ? VMS_PER_NODE + Math.floor(j / up.length) : v % VMS_PER_NODE;
    return { v, home, host, slot, moved: down.has(home) };
  });
  // HA restarts them one after another: each draws its line first, under the nodes, and appears when it lands
  const movers = vms.filter((m) => m.moved);
  const moveAt = (m: (typeof vms)[number]) => tl.vms + movers.indexOf(m) * 0.1;
  const MOVE = 0.9;
  const vmWay = (m: (typeof vms)[number]): Pt[] => {
    const [a, b] = [vmAt(m.home, m.v % VMS_PER_NODE), vmAt(m.host, m.slot)];
    const side = (n: number) => nodeX(n) + 4; // up and down beside the VMs, inside the node
    const y = laneOf(movers.indexOf(m), movers.length, nodeY + nH + 5, nodeY + nH + 25);
    return [[a.x, a.y + VM_H / 2], [side(m.home), a.y + VM_H / 2], [side(m.home), y], [side(m.host), y], [side(m.host), b.y + VM_H / 2], [b.x, b.y + VM_H / 2]];
  };
  const box = (n: number) => ({ whole: true, x: nodeX(n), y: nodeY, w: nW, h: nH, age: failed && down.has(n) ? t - tl.fail : 0 });
  const src = { x: W / 2, y: 58 };
  const source = (rb: (typeof plan.rebuild)[number]) => at(rb.from, plan.copies.find((c) => c.piece === rb.piece && c.node === rb.from)!.slot);
  const rebuildWay = (rb: (typeof plan.rebuild)[number], i: number) => overTop(source(rb), at(rb.to, rb.slot), laneOf(i, plan.rebuild.length, TOP - 6, 60));
  const r = sz * 0.32;
  const word = plan.groupKind === 'rack' ? 'Rack' : 'Block';
  const unavailable = new Set(plan.unavailable);

  return (
    <svg
      class="diagram cp-spread"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${nodes} nodes in ${groups} ${plan.groupKind}s. ${plan.awareness === 'node' ? 'Copies are only kept on different nodes.' : `Copies are kept in different ${plan.groupKind}s.`} ${word} ${plan.failedGroup + 1} fails.`}
    >
     <Camera shots={shotsFor(plan)} w={W} h={H}>
      <rect class="cp-src" x={W / 2 - 90} y={14} width={180} height={40} />
      <text x={W / 2} y={39} text-anchor="middle" class="cp-src-t">
        Apps write data
      </text>
      {Array.from({ length: groups }, (_, g) => {
        const isDown = failed && g === plan.failedGroup;
        return (
          <g key={`g${g}`}>
            <rect class={`cp-group${isDown ? ' down' : ''}`} x={groupX(g)} y={TOP} width={frameW} height={frameH} />
          </g>
        );
      })}
      {Array.from({ length: nodes }, (_, n) => {
        const isDown = failed && down.has(n);
        return (
          <g key={n}>
            <Snap {...box(n)}>
              <NodeFrame x={nodeX(n)} y={nodeY} w={nW} h={nH} title="" tone={isDown ? 'bad' : undefined} />
            </Snap>
            {isDown && (
              <text x={nodeX(n) + nW - 10} y={nodeY + 18} text-anchor="end" class="d-fine pt-node-s bad-fill">
                {nW < 80 ? '✕' : '✕ down'}
              </text>
            )}
            {isBack && down.has(n) && t < tl.back + 1.6 && (
              <text x={nodeX(n) + nW - 6} y={nodeY + 19} text-anchor="end" class="ok-fill d-fine" style={{ fontWeight: 600 }}>
                ✓ up
              </text>
            )}
          </g>
        );
      })}
      {/* VMs: the failed nodes' VMs go down, then HA restarts them on the surviving nodes */}
      {movers.map((m) => (
        <Fly key={`m${m.v}`} t={t} a={moveAt(m)} b={moveAt(m) + MOVE} path={vmWay(m)} tone="warn" w={3} />
      ))}
      {vms.map((m) => {
        const age = t - moveAt(m) - MOVE;
        const here = !m.moved || age >= 0;
        const p = here ? vmAt(m.host, m.slot) : vmAt(m.home, m.v % VMS_PER_NODE);
        return (
          <g key={`vm${m.v}`} transform={m.moved ? landing(p.x + vmW / 2, p.y + VM_H / 2, age) : undefined}>
            <Snap {...box(here ? m.host : m.home)}>
              <VmBox {...p} w={vmW} h={VM_H} name={`vm${m.v + 1}`} state={!m.moved ? undefined : here ? 'new' : t >= tl.fail ? 'down' : undefined} />
            </Snap>
          </g>
        );
      })}
      {plan.copies.map((c) => (
        <PieceLine key={`l${c.piece}:${c.node}`} t={t} a={tl.t0 + c.piece * tl.dt} b={tl.t0 + c.piece * tl.dt + FLIGHT} path={overTop(src, at(c.node, c.slot), TOP - 10)} />
      ))}
      {plan.rebuild.map((rb, i) => (
        <RebuildLine key={`l${rb.piece}`} t={t} a={tl.rebuild + i * tl.gap} b={tl.rebuild + i * tl.gap + 0.9} path={rebuildWay(rb, i)} />
      ))}
      {Array.from({ length: groups }, (_, g) => {
        const isDown = failed && g === plan.failedGroup;
        return (
          <text key={`g${g}`} x={groupX(g) + FP + 2} y={TOP + 15} class={`cp-group-t${isDown ? ' bad-fill' : isBack && g === plan.failedGroup ? ' ok-fill' : ''}`}>
            {word} {g + 1}
            {isDown ? ' · down' : isBack && g === plan.failedGroup ? ' · back up' : ''}
          </text>
        );
      })}
      {Array.from({ length: nodes }, (_, n) => (
        <text key={`n${n}`} x={nodeX(n) + 10} y={nodeY + 18} class={`d-label pt-node-t${failed && down.has(n) ? '' : ' cp-nl'}`}>
          N{n + 1}
        </text>
      ))}
      {plan.copies.map((c) => {
        const start = tl.t0 + c.piece * tl.dt;
        if (t < start) return null;
        const k = ease(prog(t, start, start + FLIGHT));
        const lost = failed && down.has(c.node);
        // When the block is back, its old copies are no longer needed, except for a piece that had no other copy.
        if (isBack && down.has(c.node) && !unavailable.has(c.piece)) return null;
        const cls = lost ? (unavailable.has(c.piece) ? 'cp-lost gone' : 'cp-lost') : 'cp-copy';
        return (
          <Snap key={`${c.piece}:${c.node}`} {...box(c.node)}>
            <Shape kind={c.piece} {...xy(along(overTop(src, at(c.node, c.slot), TOP - 10), k))} r={r} cls={cls} />
          </Snap>
        );
      })}
      {plan.rebuild.map((rb, i) => {
        const start = tl.rebuild + i * tl.gap;
        if (t < start) return null;
        const k = ease(prog(t, start, start + 0.9));
        const fresh = t < start + 1.7;
        return <Shape key={`rb${rb.piece}`} kind={rb.piece} {...xy(along(rebuildWay(rb, i), k))} r={r} cls={fresh ? 'cp-new' : 'cp-copy'} />;
      })}
      {failed && plan.unavailable.length > 0 && (
        <text x={groupX(plan.failedGroup) + frameW / 2} y={TOP + frameH + 22} text-anchor="middle" class="bad-fill cp-warn-t">
          {plan.unavailable.length === 1 ? '1 piece has no copy online' : `${plan.unavailable.length} pieces have no copy online`}
        </text>
      )}
     </Camera>
    </svg>
  );
}

const OPTIONS: { value: Awareness; label: string }[] = [
  { value: 'node', label: 'Node only' },
  { value: 'block', label: 'Block' },
  { value: 'rack', label: 'Rack' },
];

export function captionsOf(plan: DomainPlan): Record<Awareness, { tone: Tone | 'ink'; k: string; text: string }[]> {
  const kind = plan.groupKind;
  const failedName = `${kind === 'rack' ? 'Rack' : 'Block'} ${plan.failedGroup + 1}`;
  const VM_LINE = { tone: 'flow' as const, k: 'VMs restart elsewhere', text: `High availability (HA) automatically restarts ${failedName}’s VMs on nodes in the other ${kind}s, once the host is declared failed (about 60 s); the rest is each guest OS booting.` };
  const backLine = () => ({ tone: 'ok' as const, k: `The ${kind} comes back`, text: `${failedName} is back up and its nodes rejoin the cluster. Every piece already has its two copies again, so nothing waits on it.` });

  return {
    block: [
      { tone: 'ink', k: 'Copies land in different blocks', text: '8 nodes in 4 blocks (chassis of 2 nodes). With block awareness, the two copies of every piece go to different blocks.' },
      { tone: 'bad', k: 'A block fails', text: `${failedName} loses power and both of its nodes go down at once. Every piece still has a copy in another block.` },
      VM_LINE,
      { tone: 'flow', k: 'Copies re-created', text: 'The other blocks re-create the missing copies, still keeping each piece’s copies in different blocks.' },
      { tone: 'ok', k: 'Protected again', text: 'No piece was unavailable at any point. Block awareness needs at least 3 blocks with RF2, or 5 with RF3.' },
      backLine(),
    ],
    node: [
      { tone: 'ink', k: 'Copies land on nodes only', text: 'Without block awareness, copies only have to be on different nodes, so a piece can end up with both copies in one block. Here 1 piece of 8 does.' },
      { tone: 'bad', k: 'A block fails', text: `${failedName} loses power. The piece with both copies in that block has no copy online until the block comes back.` },
      VM_LINE,
      { tone: 'flow', k: 'Copies re-created', text: 'Pieces that still have a copy are re-created on other nodes. The unavailable piece has nothing to copy from.' },
      { tone: 'warn', k: 'Some data unavailable', text: 'That piece is back only when the block is. Block awareness prevents this once the cluster has at least 3 blocks.' },
      { tone: 'ok', k: 'The block comes back', text: `${failedName} is powered back on and its nodes rejoin. Only now is the piece that had both copies there available again.` },
    ],
    rack: [
      { tone: 'ink', k: 'Copies land in different racks', text: '12 nodes in 3 racks, which an administrator defines. With rack awareness, the two copies of every piece go to different racks.' },
      { tone: 'bad', k: 'A rack fails', text: `${failedName} goes down, for example its power or top-of-rack switches. Every piece still has a copy in another rack.` },
      VM_LINE,
      { tone: 'flow', k: 'Copies re-created', text: 'The other racks re-create the missing copies, still keeping each piece’s copies in different racks.' },
      { tone: 'ok', k: 'Protected again', text: 'No piece was unavailable at any point. Rack awareness needs at least 3 racks with RF2, or 5 with RF3.' },
      backLine(),
    ],
  };
}
export const startsOf = (tl: ReturnType<typeof domainTimeline>) => [0, tl.fail, tl.vms, tl.rebuild, tl.done, tl.back];

export function DomainsView() {
  const [aw, setAw] = useEnum<Awareness>('aw', 'block', ['node', 'block', 'rack']);
  const plan = useMemo(() => planDomains(aw), [aw]);
  const tl = useMemo(() => domainTimeline(plan), [plan]);
  const kind = plan.groupKind;
  const lost = plan.unavailable.length;
  const captions = captionsOf(plan);
  const starts = startsOf(tl);
  const clock = useClock({ rate: 1, duration: tl.end, keys: true, poster: tl.done + 0.5, steps: paced(starts, captions[aw].map((c) => [c.k, c.text])) });
  useRestartOn(clock, [aw]);
  const t = clock.t;
  const phase = phaseAt(starts, t);
  const caption = captions[aw][phase];
  const vmTotal = plan.nodes * VMS_PER_NODE;
  const vmDown = plan.failedNodes.length * VMS_PER_NODE;
  const third =
    aw === 'block'
      ? { k: 'Free space to keep', v: 'One block', sub: '2 nodes here', tip: 'Common sizing guidance: with RF2, keep a block’s worth of free space (two blocks with RF3) so the cluster can fully re-protect after losing a whole block.' }
      : aw === 'rack'
        ? { k: 'Minimum racks', v: '3 · 5', sub: 'RF2 · RF3 (4 · 6 with EC-X)', tip: 'From current Nutanix documentation. Confirm it for the AOS version and design.' }
        : { k: 'Minimum blocks for awareness', v: '3 · 5', sub: 'RF2 · RF3 (4 · 6 with EC-X)', tip: 'From current Nutanix documentation. Confirm it for the AOS version and design.' };

  return (
    <Show clock={clock}
      top={<Choice<Awareness> label="Keep copies apart by" value={aw} onChange={setAw} options={OPTIONS} />}
      foot={
        <>
          <Follow tone={caption.tone} k={caption.k}>
            <p>{caption.text}</p>
          </Follow>
          <Kpis
            items={[
              { k: `Survives a whole ${kind}`, v: lost ? 'No' : 'Yes', tone: lost ? 'bad' : 'ok' },
              { k: 'VMs running', v: `${t >= tl.fail && t < tl.vms ? vmTotal - vmDown : vmTotal} of ${vmTotal}`, tone: t >= tl.fail && t < tl.vms ? 'bad' : t >= tl.vms ? 'ok' : undefined, sub: t >= tl.vms ? 'restarted automatically by HA' : undefined },
              { k: 'Unavailable during the failure', v: `${lost} of ${plan.pieces}`, sub: 'pieces', tone: lost ? 'bad' : 'ok' },
              third,
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture plan={plan} tl={tl} t={t} />
      </div>
      <Legend
        items={[
          { color: 'var(--ink)', label: 'Copy of a piece of data' },
          { color: 'var(--flow)', label: 'Copy being re-created' },
          { color: 'var(--bad)', label: `Copy lost with the failed ${kind}` },
          { color: 'var(--warn)', label: 'VM being restarted by HA' },
          { color: 'var(--ok)', label: 'VM restarted' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Block and rack awareness animation"
        extra={
          <Illus
            why={
              aw === 'node'
                ? 'Eight pieces with two copies each (RF2). If copies were placed at random on 8 nodes in 4 blocks, about 1 piece in 7 would have both copies in one block; this picture shows 1 of 8. Timings are compressed.'
                : 'Eight pieces with two copies each (RF2), on a layout that meets the minimum for awareness. Timings are compressed.'
            }
          />
        }
      />
    </Show>
  );
}
