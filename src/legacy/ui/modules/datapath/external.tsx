// Data Path with an external array: one write from a VM on a compute-only node to the array, and back.
// The CVM still handles every I/O; Stargate sends it over NVMe/TCP (FlashArray, PowerStore) or through
// Dell's SDC in the CVM (PowerFlex); each virtual disk is its own volume; all VM data lives on the array,
// so Nutanix writes no copies to other nodes. Facts: EXT-3 to EXT-6, EXT-16. Nothing here claims the
// EXT-13 unknowns (new cluster or not, limits, mixing HCI and external nodes).
import type { ComponentChildren } from 'preact';
import { brisk, paced, readSecs, useClock } from '../../../../ui/components/clock';
import { Follow, Illus, Legend, PlayBar } from '../../components/controls';
import { Kpis, Show } from '../../components/show';
import { CvmBox, NodeFrame, VmBox } from '../../components/parts';

const STEPS = [
  { k: 'VM writes', tone: 'ink', text: 'The VM writes to its virtual disk. As on an HCI cluster, the write goes to the Controller VM (CVM) on its own node, which handles every I/O.' },
  { k: 'Over Ethernet to the array', tone: 'flow', text: 'Stargate in the CVM sends the write to the array: over NVMe/TCP on standard Ethernet for FlashArray and PowerStore, or through Dell’s own client (SDC), which runs in the CVM, for PowerFlex.' },
  { k: 'The array keeps it', tone: 'ink', text: 'The write lands on that virtual disk’s own volume. All VM data lives on the array: the node has only a boot device, so Nutanix writes no copies to other nodes, and keeping the data safe from drive failures is the array’s job.' },
  { k: 'Done', tone: 'ok', text: 'Once the array has the write, the CVM tells the VM it is done. Snapshots, clones and DR replication still run from Nutanix, through the array’s own APIs, one volume per disk.' },
] as const;
const PACE = paced(STEPS.map((_, k) => k), STEPS.map((s) => [s.k, s.text]));
const LEN = STEPS.length;

const W = 960;
const H = 364;
const NW = 280;
const X0 = (W - (3 * NW + 2 * 24)) / 2;
const nx = (n: number) => X0 + n * (NW + 24);
const NODE = { y: 8, h: 176 };
const VM = { x: 24, y: 40, w: 96, h: 28 };
const CVM = { x: 24, y: 92, w: 150, h: 28 };
const NET_Y = 214;
/** Each CVM's link leaves its right side and drops to the Ethernet clear of the boot device. */
const LINK_X = 250;
const ARR = { x: 250, y: 248, w: 460, h: 108 };
const VOL = (k: number) => ({ x: ARR.x + 24 + k * 142, y: ARR.y + 58, w: 128, h: 32 });

/** The write's route: VM, its CVM, down to the Ethernet, along it, into vDisk 1's volume. */
const cvmY = NODE.y + CVM.y + CVM.h / 2;
const vol = VOL(0);
const TO_CVM: [number, number][] = [[nx(0) + VM.x + VM.w / 2, NODE.y + VM.y + VM.h], [nx(0) + VM.x + VM.w / 2, NODE.y + CVM.y]];
const TO_ARRAY: [number, number][] = [[nx(0) + CVM.x + CVM.w, cvmY], [nx(0) + LINK_X, cvmY], [nx(0) + LINK_X, NET_Y], [vol.x + vol.w / 2, NET_Y], [vol.x + vol.w / 2, vol.y]];

/** The point a share `f` (0..1) of the way along a polyline. */
function along(pts: [number, number][], f: number): [number, number] {
  const seg = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
  let d = Math.max(0, Math.min(1, f)) * seg.reduce((a, b) => a + b, 0);
  for (let k = 0; k < seg.length; k++) {
    if (d <= seg[k] || k === seg.length - 1) {
      const r = seg[k] ? Math.min(1, d / seg[k]) : 0;
      return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * r, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * r];
    }
    d -= seg[k];
  }
  return pts[pts.length - 1];
}
const line = (pts: [number, number][]) => pts.map((p) => p.join(',')).join(' ');

function ExternalDiagram({ i, frac }: { i: number; frac: number }) {
  const back = [...TO_CVM, ...TO_ARRAY].reverse();
  const dot = i === 0 ? along(TO_CVM, frac) : i === 1 ? along(TO_ARRAY, frac) : i === 2 ? along(TO_ARRAY, 1) : along(back, frac);
  return (
    <svg class="diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Three compute-only nodes, each with a VM, a CVM and a boot device, connected over Ethernet to an external array that holds one volume per virtual disk">
      {[0, 1, 2].map((n) => (
        <NodeFrame key={n} x={nx(n)} y={NODE.y} w={NW} h={NODE.h} title={`Node ${n + 1} · compute only`}>
          <VmBox x={nx(n) + VM.x} y={NODE.y + VM.y} w={VM.w} h={VM.h} name={`VM ${n + 1}`} hl={n === 0 && i < 1} />
          <CvmBox x={nx(n) + CVM.x} y={NODE.y + CVM.y} w={CVM.w} h={CVM.h} label="CVM · Stargate" />
          <rect class="dp-box" x={nx(n) + 24} y={NODE.y + 136} width={190} height={22} />
          <text class="d-sub" x={nx(n) + 119} y={NODE.y + 151} text-anchor="middle">Boot device · no data drives</text>
          <polyline class="dpx-link" fill="none" points={line([[nx(n) + CVM.x + CVM.w, cvmY], [nx(n) + LINK_X, cvmY], [nx(n) + LINK_X, NET_Y]])} />
        </NodeFrame>
      ))}
      <line class="dpx-net" x1={nx(0) + 40} x2={nx(2) + NW - 10} y1={NET_Y} y2={NET_Y} />
      <text class="d-sub" x={nx(2) + NW - 10} y={NET_Y + 18} text-anchor="end">Ethernet · NVMe/TCP, or Dell SDC for PowerFlex</text>
      <line class="dpx-link" x1={vol.x + vol.w / 2} x2={vol.x + vol.w / 2} y1={NET_Y} y2={ARR.y} />
      <rect class="dpx-array" x={ARR.x} y={ARR.y} width={ARR.w} height={ARR.h} />
      <text class="d-label" x={ARR.x + ARR.w - 24} y={ARR.y + 24} text-anchor="end">External array</text>
      <text class="d-sub" x={ARR.x + ARR.w - 24} y={ARR.y + 42} text-anchor="end">All VM data lives here · the array keeps it safe</text>
      {[0, 1, 2].map((k) => {
        const v = VOL(k);
        const on = k === 0 && i >= 2;
        return (
          <g key={k}>
            <rect class={`dp-box${on ? ' hit' : ''}`} x={v.x} y={v.y} width={v.w} height={v.h} />
            <text class="d-sub" x={v.x + v.w / 2} y={v.y + 20} text-anchor="middle">{`vDisk ${k + 1} · its volume`}</text>
          </g>
        );
      })}
      {(i === 0 ? [TO_CVM] : [TO_CVM, TO_ARRAY]).map((pts, k) => (
        <polyline key={k} class={`dp-hop ${i === 3 ? 'ack' : 'io'}`} points={line(pts)} />
      ))}
      {i !== 2 && <circle class={`dp-dot ${i === 3 ? 'ack' : 'io'}`} cx={dot[0]} cy={dot[1]} r={7} />}
    </svg>
  );
}

export function ExternalPath({ where }: { where: ComponentChildren }) {
  const clock = useClock({ rate: 0.6, duration: LEN - 0.001, keys: true, poster: LEN - 0.001, steps: PACE });
  const i = Math.min(LEN - 1, Math.floor(clock.t));
  const s = STEPS[i];
  const frac = brisk(clock.t, i, i + 1, readSecs(s.k, s.text), 0.6);
  return (
    <Show
      clock={clock}
      top={where}
      license={{ v: 'NCI Compute (NCI-C)', sub: 'Per core · FlashArray needs AOS 7.5 and AHV 11 or later' }}
      about="With an external array, compute-only nodes run AHV and a CVM each, and the CVM still handles every I/O, but the data lives on the array: one volume per virtual disk, kept safe by the array. Nutanix still drives snapshots, clones and DR through the array's APIs."
      foot={
        <>
          <Follow tone={s.tone} k={s.k}>
            <p>{s.text}</p>
          </Follow>
          <Kpis
            items={[
              { k: 'Copies on other nodes', v: 'None', sub: 'the array keeps the data', tip: 'All VM data lives on the array, and the nodes have no data drives, so there is no replication factor between nodes. How the array protects data depends on the array.' },
              { k: 'Path', v: 'NVMe/TCP or SDC', sub: 'FlashArray, PowerStore · PowerFlex' },
              { k: 'App told “done”', v: i === 3 ? 'Yes' : 'Not yet', tone: i === 3 ? 'ok' : undefined },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <ExternalDiagram i={i} frac={frac} />
      </div>
      <Legend
        items={[
          { color: 'var(--ink-fg)', label: 'Write on its way' },
          { color: 'var(--ok)', label: 'Acknowledgement' },
        ]}
      />
      <PlayBar clock={clock} label="External array data path animation" extra={<Illus why="Three compute-only nodes and one array are drawn, and one write is followed, slowed down so it can be read. How the array protects its data, and any caching along the way, depend on the array and are not shown." />} />
    </Show>
  );
}
