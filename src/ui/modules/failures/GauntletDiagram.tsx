// The Gauntlet's 8-node cluster in one row: four block frames of two nodes. Each node shows
// its VMs, its Controller VM (CVM) and two drives; tiles in a drive show its copies and how
// full it is (each tile is a tenth of the drive). Re-created copies go through the network band
// under the cards; VMs restarted by HA go over them. Renders a GFrame only.
import { DRIVE_SLOTS, FULL_AT, G_DRIVES, G_NODES, PER_BLOCK, type GAnchor, type GArcF, type GFrame, type GMoveF, type GNodeLook, type GVmF } from './scenarios';
import type { Slot } from '../cluster-lab/story';
import { BAND, laneAt, laneW, type Lane } from '../cluster-lab/story';
import type { ComponentChildren } from 'preact';
import { Camera, type Shot } from '../../components/camera';
import { CvmBox, NodeFrame } from '../../components/parts';
import { Snap, Stream, Trail, landing, type Pt } from '../../components/trail';

export const W = 1000;
const PAD = 6;
const BLOCK_GAP = 14;
const FP = 5;
const NODE_GAP = 6;
const BLOCKS = G_NODES / PER_BLOCK;
export const NW = (W - PAD * 2 - BLOCK_GAP * (BLOCKS - 1) - BLOCKS * FP * 2 - BLOCKS * NODE_GAP * (PER_BLOCK - 1)) / G_NODES;
const TOP = 66; // room above the cards for VMs moving between nodes
const LABEL = 18;
export const CARD_Y = TOP + LABEL;
const VW = 15;
const VG = 4;
const VM_X = 8;
const VM_Y = 26;
const CVM_W = 36;
const CVM_H = VW * 2 + VG;
export const DISK_Y = 68;
const DISK_G = 6;
const DW = (NW - 16 - DISK_G) / G_DRIVES;
const DH = 92;
const TS = 11;
const TP = 14;
const TCOLS = 2;
const NH = DISK_Y + DH + 8;
export const BOTTOM = CARD_Y + NH;
const NET_Y = BOTTOM + 13;
const NET_H = 12 + BAND + 18;
export const H = NET_Y + NET_H + 2;

const blockW = PER_BLOCK * NW + (PER_BLOCK - 1) * NODE_GAP + FP * 2;
const blockX = (g: number) => PAD + g * (blockW + BLOCK_GAP);
export const nodeX = (n: number) => blockX(Math.floor(n / PER_BLOCK)) + FP + (n % PER_BLOCK) * (NW + NODE_GAP);
const diskX = (n: number, d: number) => nodeX(n) + 8 + d * (DW + DISK_G);
const parseDisk = (id: string) => {
  const [n, d] = id.split('.').map(Number);
  return { n, d };
};

function slotXY(s: Slot) {
  return { x: nodeX(s.node) + VM_X + (s.slot % 3) * (VW + VG), y: CARD_Y + VM_Y + Math.floor(s.slot / 3) * (VW + VG) };
}

const laneY = (lane: Lane) => NET_Y + 10 + laneAt(lane);

/** The route of a line: re-created copies go through the network under the cards, redirected I/O over them. */
export function arcPath({ from, to, lane }: GArcF): Pt[] {
  const end = (a: GAnchor): Pt => {
    if (a.k === 'disk') {
      const { n, d } = parseDisk(a.disk);
      return [diskX(n, d) + DW / 2 + (lane.n > 1 ? lane.i / (lane.n - 1) - 0.5 : 0) * (DW - 12), CARD_Y + DISK_Y + DH];
    }
    if (a.k === 'cvm') return [nodeX(a.node) + NW - 8 - CVM_W / 2, CARD_Y + VM_Y + 4];
    return [nodeX(a.node) + VM_X + VW / 2 + lane.i * (VW + VG), CARD_Y + VM_Y + 4];
  };
  const [a, b] = [end(from), end(to)];
  const y = from.k === 'disk' ? laneY(lane) : TOP - 10 - lane.i * 13;
  return [a, [a[0], y], [b[0], y], b];
}

/** A VM's way to its new node: up, over the cards in its own lane, and down. */
export function movePath(m: GMoveF): Pt[] {
  const [a, b] = [m.from, m.to].map((s): Pt => {
    const p = slotXY(s);
    return [p.x + VW / 2, p.y + VW / 2];
  });
  const y = TOP - 9 - m.lane * 9.5;
  return [a, [a[0], y], [b[0], y], b];
}

const WORD: Record<GNodeLook, string> = { up: '', down: 'Down', cvm: 'CVM down' };

/** A node that loses power cracks as one piece: its card, its CVM and its VMs are separate layers, all cut along the same line. */
function Whole({ n, frame, children }: { n: number; frame: GFrame; children: ComponentChildren }) {
  return (
    <Snap whole x={nodeX(n)} y={CARD_Y} w={NW} h={NH} age={frame.nodes[n] === 'down' ? frame.age : 0}>
      {children}
    </Snap>
  );
}

function Node({ n, frame }: { n: number; frame: GFrame }) {
  const x = nodeX(n);
  const y = CARD_Y;
  const look = frame.nodes[n];
  return (
    <g class={`gx-node ${look}`}>
     <Whole n={n} frame={frame}>
      <NodeFrame x={x} y={y} w={NW} h={NH} title="" tone={look === 'up' ? undefined : 'bad'} />
      {Array.from({ length: G_DRIVES }, (_, d) => {
        const id = `${n}.${d}`;
        const dx = diskX(n, d);
        const dy = y + DISK_Y;
        const list = frame.tiles.get(id) || [];
        const isFailed = frame.failedDisks.includes(id);
        const live = list.filter((t) => t.look !== 'off' && t.look !== 'gone' && t.look !== 'lost').length;
        const full = look === 'up' && !isFailed && live >= FULL_AT;
        const gridW = TCOLS * TP - (TP - TS);
        const drive = (
          <>
            <rect class="gx-disk" x={dx} y={dy} width={DW} height={DH} />
            {list.slice(0, DRIVE_SLOTS).map((tl, i) => (
              <rect key={tl.id} class={`gt-${tl.look}`} x={dx + (DW - gridW) / 2 + (i % TCOLS) * TP} y={dy + DH - 6 - TS - Math.floor(i / TCOLS) * TP} width={TS} height={TS} rx={3} />
            ))}
          </>
        );
        return (
          <g key={id}>
            {isFailed ? (
              <Snap x={dx} y={dy} w={DW} h={DH} age={frame.age}>
                {drive}
              </Snap>
            ) : (
              drive
            )}
            {(isFailed || full) && (
              <text class={`gx-dlabel ${isFailed ? 'bad' : 'warn'}`} x={dx + DW / 2} y={dy + 13} text-anchor="middle">
                {isFailed ? 'Failed' : 'Full'}
              </text>
            )}
          </g>
        );
      })}
     </Whole>
    </g>
  );
}

/** A node's name, state and CVM, drawn over the lines. */
function NodeTop({ n, frame, busy }: { n: number; frame: GFrame; busy: boolean }) {
  const at = { x: nodeX(n) + NW - 8 - CVM_W, y: CARD_Y + VM_Y, w: CVM_W, h: CVM_H };
  const look = frame.nodes[n];
  return (
    <g class={look === 'up' ? 'gx-up' : undefined}>
      <text x={nodeX(n) + 10} y={CARD_Y + 18} class="d-label pt-node-t gx-name">
        N{n + 1}
      </text>
      {WORD[look] && (
        <text x={nodeX(n) + NW - 10} y={CARD_Y + 18} text-anchor="end" class="d-fine pt-node-s bad-fill">
          {WORD[look]}
        </text>
      )}
      {look === 'cvm' ? (
        <Snap {...at} age={frame.age}>
          <CvmBox {...at} />
        </Snap>
      ) : (
        <Whole n={n} frame={frame}>
          <CvmBox {...at} state={look === 'down' ? 'off' : busy ? 'busy' : undefined} />
        </Whole>
      )}
    </g>
  );
}

const NEW_FOR = 0.9; // seconds a VM stands out in its new place

/** A VM that restarts elsewhere stays where it stopped while its line draws the way, and appears when the line lands. */
function Vm({ vm, frame, move }: { vm: GVmF; frame: GFrame; move?: GMoveF }) {
  const { x, y } = slotXY(vm.at);
  const fresh = !!move && move.age >= 0 && move.age < NEW_FOR;
  const look = fresh ? 'restarting' : vm.to ? 'stopped' : vm.look;
  return (
    <g class={`gx-vm ${look}`} transform={landing(x + VW / 2, y + VW / 2, move?.age)}>
      <Whole n={vm.at.node} frame={frame}>
        <rect x={x} y={y} width={VW} height={VW} rx={4} />
      </Whole>
    </g>
  );
}

export function GauntletDiagram({ frame, label, shots }: { frame: GFrame; label: string; shots: readonly Shot[] }) {
  // A CVM lights up while data passes through it.
  const busy = new Set(frame.arcs.filter((a) => a.flow !== undefined || a.p < 1).flatMap((a) => [a.from, a.to].flatMap((e) => (e.k === 'vms' ? [] : [e.k === 'disk' ? parseDisk(e.disk).n : e.node]))));
  const nodes = Array.from({ length: G_NODES }, (_, n) => n);
  return (
    <svg class="diagram gx-dia" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
     <Camera shots={shots} w={W} h={H}>
      {Array.from({ length: BLOCKS }, (_, g) => {
        const down = [0, 1].every((k) => frame.nodes[g * PER_BLOCK + k] === 'down');
        return (
          <g key={`b${g}`}>
            <rect class={`gx-block${down ? ' down' : ''}`} x={blockX(g)} y={TOP} width={blockW} height={LABEL + NH + FP} rx={12} />
            <text class="gx-blabel" x={blockX(g) + FP + 4} y={TOP + 13}>
              Block {g + 1}
            </text>
          </g>
        );
      })}
      <rect class="gx-block" x={PAD} y={NET_Y} width={W - PAD * 2} height={NET_H} rx={10} />
      <text class="gx-blabel" x={PAD + 10} y={NET_Y + NET_H - 8}>
        Network
      </text>
      {nodes.map((n) => (
        <Node key={n} n={n} frame={frame} />
      ))}
      {frame.arcs.map((a) => (a.flow !== undefined ? <Stream key={a.id} path={arcPath(a)} t={a.flow} w={7} tone={a.lane.i % 2 ? 'alt' : 'flow'} /> : <Trail key={a.id} path={arcPath(a)} p={a.p} o={a.o} w={laneW(a.lane, 7)} tone={a.lane.i % 2 ? 'alt' : 'flow'} />))}
      {frame.moves.map((m) => (
        <Trail key={`m${m.vm}`} path={movePath(m)} p={m.p} o={m.o} w={6} tone="warn" />
      ))}
      {nodes.map((n) => (
        <NodeTop key={n} n={n} frame={frame} busy={busy.has(n)} />
      ))}
      {frame.vms.map((vm) => (
        <Vm key={vm.id} vm={vm} frame={frame} move={vm.to ? undefined : frame.moves.find((m) => m.vm === vm.id)} />
      ))}
     </Camera>
    </svg>
  );
}

/** Small legend with only the marks the chosen story uses. */
export function GauntletLegend({ items }: { items: { look: string; label: string }[] }) {
  return (
    <div class="legend gx-legend">
      {items.map((i) => (
        <span key={i.label}>
          <svg class="gx-sw" viewBox="0 0 16 12" aria-hidden="true">
            {i.look.startsWith('arc-') ? (
              <path class="dl-swline" d="M3 6 H13" />
            ) : (
              <rect class={`gt-${i.look}`} x="3" y="1" width="10" height="10" rx="3" />
            )}
            {/* lines that run side by side are told apart by a second color */}
            {(i.look === 'new' || i.look === 'arc-redirect') && <path class="dl-swalt" d={i.look === 'new' ? 'M8 1H10a3 3 0 0 1 3 3V8a3 3 0 0 1 -3 3H8z' : 'M8 3.5H13a2.5 2.5 0 0 1 0 5H8z'} />}
          </svg>
          {i.label}
        </span>
      ))}
    </div>
  );
}
