// Protection & Capacity: three tabs, each one looping picture with one or two preset choices.
// Copies: pick RF2 or RF3 and a node count, and watch pieces of data land as copies on
// different nodes, a node fail, and the copies being re-created on the others (placement in
// src/engine/spread.ts). Erasure coding and Blocks and racks live in ec.tsx and domains.tsx.
import { useMemo } from 'preact/hooks';
import { setParams, useEnum, useRoute } from '../../../state/route';
import { KEYS, useScenario } from '../../../state/scenario';
import { capacityShares, planSpread } from '../../../engine/spread';
import { DEFAULT_CONFIG } from '../../../engine/cluster';
import type { RF } from '../../../engine/rules';
import { paced, useClock, useRestartOn } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar } from '../../components/controls';
import { Choice, Kpis, Show, ease, phaseAt, prog, Tabs } from '../../components/show';
import { Snap } from '../../components/trail';
import { PieceLine, RebuildLine, Shape, along, laneOf, overTop } from './shapes';
import { EcView } from './ec';
import { DomainsView } from './domains';

const NODE_OPTS = [3, 4, 5, 6, 8, 12];
const W = 960;
const PAD = 8;
const TOP = 100;
const FLIGHT = 0.7;
const REBUILD_FLIGHT = 0.9;
/** Example node size for the capacity bar, from the engine's default node (drives per node x drive size). */
const NODE_TB = DEFAULT_CONFIG.drivesPerNode * DEFAULT_CONFIG.driveTB;

function useTimeline(nodes: number, rf: RF) {
  return useMemo(() => {
    const plan = planSpread(nodes, rf);
    const dt = Math.min(1, 5 / plan.pieces);
    const t0 = 0.5;
    const writesEnd = t0 + (plan.pieces - 1) * dt + FLIGHT;
    const fail = writesEnd + 1;
    const detect = fail + 1.3;
    const rebuilds = plan.copies.filter((c) => c.kind === 'rebuild');
    const gap = Math.min(0.3, 2.4 / Math.max(1, rebuilds.length));
    const done = detect + Math.max(0, rebuilds.length - 1) * gap + REBUILD_FLIGHT + 0.2;
    const end = done + 2.4;
    const start = new Map<string, number>();
    let j = 0;
    for (const c of plan.copies) start.set(`${c.piece}:${c.node}`, c.kind === 'write' ? t0 + c.piece * dt : detect + j++ * gap);
    return { plan, start, fail, detect, done, end };
  }, [nodes, rf]);
}

function Spread({ nodes, rf, t, tl }: { nodes: number; rf: RF; t: number; tl: ReturnType<typeof useTimeline> }) {
  const { plan, start, fail } = tl;
  const gap = nodes > 8 ? 8 : 14;
  const nW = (W - PAD * 2 - gap * (nodes - 1)) / nodes;
  const maxSlots = Math.max(...plan.copies.map((c) => c.slot)) + 1;
  // Few pieces, so use only as many columns as a node needs and let the shapes grow.
  const cols = Math.max(2, Math.min(4, maxSlots, Math.floor((nW - 10) / 22)));
  const sz = Math.min(38, (nW - 10) / cols);
  const rows = Math.ceil(maxSlots / cols);
  const nH = 34 + rows * sz + 24;
  const H = TOP + nH + 8;
  const down = new Set(plan.failed);
  const isDown = (n: number) => down.has(n) && t >= fail;
  const nodeX = (n: number) => PAD + n * (nW + gap);
  const slotXY = (n: number, s: number) => {
    const gridW = cols * sz;
    const x0 = nodeX(n) + (nW - gridW) / 2;
    return { x: x0 + (s % cols) * sz + sz / 2, y: TOP + 34 + Math.floor(s / cols) * sz + sz / 2 };
  };
  const src = { x: W / 2, y: 62 };
  const rebuilds = plan.copies.filter((c) => c.kind === 'rebuild');
  const way = (c: (typeof plan.copies)[number]) =>
    c.kind === 'write' ? overTop(src, slotXY(c.node, c.slot), TOP - 10) : overTop(slotXY(c.from!.node, c.from!.slot), slotXY(c.node, c.slot), laneOf(rebuilds.indexOf(c), rebuilds.length, TOP - 6, 64));
  const box = (n: number) => ({ whole: true, x: nodeX(n), y: TOP, w: nW, h: nH, age: isDown(n) ? t - fail : 0 });
  const r = sz * 0.32;
  // How full each node's drives are: copies it holds now, against a roomy illustrative capacity.
  const cap = maxSlots + 2;
  const held = (n: number) => plan.copies.filter((c) => c.node === n && t >= start.get(`${c.piece}:${c.node}`)!).length;

  return (
    <svg class="diagram cp-spread" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${nodes} nodes with RF${rf}: each piece of data is kept as ${rf} copies on different nodes. When ${rf === 2 ? 'a node fails' : 'two nodes fail'}, the other nodes re-create the missing copies.`}>
      <rect class="cp-src" x={W / 2 - 90} y={18} width={180} height={40} />
      <text x={W / 2} y={43} text-anchor="middle" class="cp-src-t">
        Apps write data
      </text>
      {Array.from({ length: nodes }, (_, n) => (
        <g key={n}>
          <Snap {...box(n)}>
            <rect class={`node-box${isDown(n) ? ' down' : ''}`} x={nodeX(n)} y={TOP} width={nW} height={nH} />
            <rect class="cp-fill" x={nodeX(n) + 10} y={TOP + nH - 13} width={nW - 20} height={6} />
          </Snap>
          {isDown(n) && (
            <text x={nodeX(n) + nW - 8} y={TOP + 21} text-anchor="end" class="bad-fill d-fine" style={{ fontWeight: 600 }}>
              ✕ {nW > 90 ? 'down' : ''}
            </text>
          )}
          <rect class="cp-fill-i" x={nodeX(n) + 10} y={TOP + nH - 13} width={isDown(n) ? 0 : ((nW - 20) * Math.min(held(n), cap)) / cap} height={6} />
        </g>
      ))}
      {plan.copies.map((c) => {
        const t0 = start.get(`${c.piece}:${c.node}`)!;
        const key = `l${c.piece}:${c.node}`;
        return c.kind === 'write' ? <PieceLine key={key} t={t} a={t0} b={t0 + FLIGHT} path={way(c)} /> : <RebuildLine key={key} t={t} a={t0} b={t0 + REBUILD_FLIGHT} path={way(c)} />;
      })}
      {Array.from({ length: nodes }, (_, n) => (
        <text key={`n${n}`} x={nodeX(n) + 10} y={TOP + 21} class={`${nodes > 8 ? 'd-sub' : 'd-title'}${isDown(n) ? '' : ' cp-nl'}`} style={{ fontWeight: 600 }}>
          N{n + 1}
        </text>
      ))}
      {plan.copies.map((c) => {
        const t0 = start.get(`${c.piece}:${c.node}`)!;
        if (t < t0) return null;
        const k = ease(prog(t, t0, t0 + (c.kind === 'write' ? FLIGHT : REBUILD_FLIGHT)));
        const [x, y] = along(way(c), k);
        const lost = isDown(c.node);
        const fresh = c.kind === 'rebuild' && t < t0 + REBUILD_FLIGHT + 0.8;
        const cls = lost ? 'cp-lost' : fresh ? 'cp-new' : 'cp-copy';
        return (
          <Snap key={`${c.piece}:${c.node}`} {...box(c.node)}>
            <Shape kind={c.piece} x={x} y={y} r={r} cls={cls} />
          </Snap>
        );
      })}
    </svg>
  );
}

function pct(x: number) {
  return `${Math.round(x * 100)}%`;
}

/** Node count the Copies tab opens with when the link names none: the smallest cluster for each RF. */
const FIRST_NODES: Record<RF, number> = { 2: 3, 3: 5 };

function CopiesView() {
  const { cfg, set } = useScenario();
  const route = useRoute();
  const rf: RF = cfg.rf === 3 ? 3 : 2;
  const named = route.params[KEYS.nodes] !== undefined;
  const nodes = named ? Math.min(16, Math.max(3, cfg.nodes)) : FIRST_NODES[rf];
  // The shared default (8) is never written to the URL, so this tab writes its node count
  // explicitly; otherwise picking 8 would fall back to the first view.
  const setNodes = (n: number) => setParams({ [KEYS.nodes]: n });
  const tl = useTimeline(nodes, rf);
  const failedNames = tl.plan.failed.map((n) => `N${n + 1}`).join(' and ');
  const captions = [
    { tone: 'ink' as const, k: 'Copies written', text: `Every piece of data is stored as ${rf} copies, each on a different node. No node holds two copies of the same piece.` },
    { tone: 'bad' as const, k: rf === 2 ? 'A node fails' : 'Two nodes fail at once', text: `${failedNames} ${rf === 2 ? 'goes' : 'go'} down. Every piece still has a copy on a healthy node, so nothing is lost and VMs keep running.` },
    { tone: 'flow' as const, k: 'Copies re-created', text: 'Each missing copy is copied from a surviving copy to another healthy node. Different nodes copy at the same time, so the cluster heals quickly.' },
    { tone: 'ok' as const, k: 'Protected again', text: `Back to ${rf} copies of everything, on the nodes that are left. The cluster can take another failure.` },
  ];
  const starts = [0, tl.fail, tl.detect, tl.done];
  const clock = useClock({ rate: 1, duration: tl.end, keys: true, poster: tl.done + 0.5, steps: paced(starts, captions.map((c) => [c.k, c.text])) });
  useRestartOn(clock, [nodes, rf]);
  const t = clock.t;
  const phase = phaseAt(starts, t);
  const caption = captions[phase];
  const share = capacityShares(nodes, rf);
  const rawTB = nodes * NODE_TB;
  const tb = (x: number) => Math.round(x * rawTB);
  const opts = NODE_OPTS.includes(nodes) ? NODE_OPTS : [...NODE_OPTS, nodes].sort((a, b) => a - b);

  return (
    <Show clock={clock}
      top={
        <>
          <Choice<RF>
            label="Copies"
            value={rf}
            onChange={(v) => {
              set(v === 3 ? { rf: 3, ft: 3, ecx: false } : { rf: 2, ft: 2, ecx: false });
              setNodes(v === 3 ? Math.max(5, nodes) : nodes);
            }}
            options={[
              { value: 2, label: 'RF2 · 2 copies' },
              { value: 3, label: 'RF3 · 3 copies' },
            ]}
          />
          <Choice<number>
            label="Nodes"
            value={nodes}
            onChange={setNodes}
            why={rf === 3 ? 'RF3 needs at least 5 nodes.' : null}
            options={opts.map((n) => ({ value: n, label: String(n), disabled: rf === 3 && n < 5, title: rf === 3 && n < 5 ? 'RF3 needs at least 5 nodes' : undefined }))}
          />
        </>
      }
      foot={
        <>
          <Follow tone={caption.tone} k={caption.k}>
            <p>{caption.text}</p>
          </Follow>
          <Kpis
            items={[
              { k: 'Copies of each piece', v: rf },
              { k: 'Survives', v: rf === 2 ? '1 failure' : '2 at once', tone: 'ok' },
              { k: 'Usable', v: pct(share.data), sub: 'of raw after the reserve (estimate)', tip: `Raw divided by ${rf} copies, after keeping ${share.reserveNodes === 1 ? 'one node' : 'two nodes'} of free space so data can fully re-protect after a failure. With nodes of different sizes, keep the largest ${share.reserveNodes === 1 ? 'node' : 'two'} free. This is sizing guidance; the real figure depends on the design and data reduction.` },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Spread nodes={nodes} rf={rf} t={t} tl={tl} />
      </div>
      <div class="cp-share" role="img" aria-label={`Raw capacity of ${nodes} example nodes, ${Math.round(rawTB)} TB: ${tb(share.data)} TB your data, ${tb(share.copies)} TB extra copies, ${tb(share.reserve)} TB kept free for a rebuild`}>
        <div class="cp-share-h">
          Raw capacity, {nodes} example nodes of {NODE_TB.toFixed(1)} TB = {Math.round(rawTB)} TB (example sizes)
        </div>
        <div class="cp-share-bar">
          <i class="cp-d" style={{ width: pct(share.data) }} />
          <i class="cp-c" style={{ width: pct(share.copies) }} />
          <i class="cp-r" style={{ width: pct(share.reserve) }} />
        </div>
        <div class="cp-share-l">
          <span>
            <b class="cp-d" /> Your data {pct(share.data)} · {tb(share.data)} TB
          </span>
          <span>
            <b class="cp-c" /> Extra copies {pct(share.copies)} · {tb(share.copies)} TB
          </span>
          <span>
            <b class="cp-r" /> Kept free for a rebuild {pct(share.reserve)} · {tb(share.reserve)} TB
          </span>
        </div>
      </div>
      <Legend
        items={[
          { color: 'var(--ink)', label: 'Copy of a piece of data' },
          { color: 'var(--ink)', label: 'Bar in each node: how full its drives are' },
          { color: 'var(--flow)', label: 'Copy being re-created' },
          { color: 'var(--bad)', label: 'Copy lost with the failed node' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Data placement animation"
        extra={<Illus why="A few pieces of data stand in for the whole data set, the bars under each node are not measurements, the TB figures use one example node size, and the failure and rebuild are compressed into seconds. A real rebuild takes as long as the data to re-protect and the cluster’s load require." />}
      />
    </Show>
  );
}

type TabId = 'copies' | 'ec' | 'domains';
const TABS: { id: TabId; label: string }[] = [
  { id: 'copies', label: 'Copies (RF2, RF3)' },
  { id: 'ec', label: 'Erasure coding (EC-X)' },
  { id: 'domains', label: 'Blocks and racks' },
];

export default function Capacity() {
  const [tab, setTab] = useEnum<TabId>('tab', 'copies', ['copies', 'ec', 'domains']);
  return (
    <Tabs label="Protection topics" value={tab} tabs={TABS} onChange={setTab}>
      {tab === 'copies' && <CopiesView />}
      {tab === 'ec' && <EcView />}
      {tab === 'domains' && <DomainsView />}
    </Tabs>
  );
}
