// The lab's fixed 4-node cluster, drawn large enough to read from the back of a room:
// each node shows its VMs, its Controller VM (CVM), the hypervisor and three drives filled with
// data blocks, each labeled with the number of the VM whose data it is. Everything that moves takes
// its real route: a write goes through the CVM, traffic between nodes rides the network band under
// the cards, VMs that change nodes go over the top. Renders a Frame only.
import { useState } from 'preact/hooks';
import { DRIVES, NODES, TILE_CAP, vmNumber, type Anchor, type ArcF, type Frame, type MoveF, type NodeLook, type Slot, type VmF } from './scenarios';
import { CvmBox, DataBlock, Drive, VmBox } from '../../components/parts';
import { Snap, Stream, Trail, landing, type Pt } from '../../components/trail';
import { BAND, laneAt, laneW, type Lane } from './story';
import type { ComponentChildren } from 'preact';
import { Camera, type Shot } from '../../components/camera';

// ── geometry (viewBox units) ──
export const W = 1000;
const PAD = 10;
const GAP = 12;
export const NW = (W - PAD * 2 - GAP * (NODES - 1)) / NODES; // node card width
export const TOP = 62; // card top; the space above is where VMs travel between nodes
const VW = 42;
const VH = 28;
const VG = 10; // wide enough for a line to run between the two rows of VMs
const VMX = 12;
const VMY = 44;
const CVM_X = VMX + 3 * VW + 2 * VG + 8;
const CVM_W = NW - CVM_X - 12;
const CVM_H = 2 * VH + VG;
const HYP_Y = VMY + CVM_H + 8;
const HYP_H = 18;
const DISK_Y = HYP_Y + HYP_H + 10;
const DRIVE_Y = 16; // the drive glyph sits under its label
const DRIVE_H = 48;
const DISK_H = DRIVE_Y + DRIVE_H;
const DISK_G = 6;
const DW = (NW - 24 - DISK_G * (DRIVES - 1)) / DRIVES;
const NH = DISK_Y + DISK_H + 12;
const TS = 10.5; // data block height (its width is 1.375 times that)
const TCOLS = 4;
export const BOTTOM = TOP + NH;
const NET_Y = BOTTOM + 8;
const NET_H = 14 + BAND + 18;
export const H = NET_Y + NET_H;

export const nodeX = (n: number) => PAD + n * (NW + GAP);
const diskX = (n: number, d: number) => nodeX(n) + 12 + d * (DW + DISK_G);
const parseDisk = (id: string) => {
  const [n, d] = id.split('.').map(Number);
  return { n, d };
};

function slotXY(s: Slot) {
  const col = s.slot % 3;
  const row = Math.floor(s.slot / 3);
  return { x: nodeX(s.node) + VMX + col * (VW + VG), y: TOP + VMY + row * (VH + VG) };
}

const CVM_CX = CVM_X + CVM_W / 2;
const CVM_CY = VMY + CVM_H / 2; // also the middle of the gap between the two rows of VMs
const laneY = (lane: Lane) => NET_Y + 11 + laneAt(lane);
const gutterX = (n: number) => nodeX(n) + NW + GAP / 2;

/** From a node's CVM to the top of one of its drives, through the gap under the hypervisor. */
function cvmToDisk(disk: string): Pt[] {
  const { n, d } = parseDisk(disk);
  const x = diskX(n, d) + DW - 13;
  const cx = nodeX(n) + CVM_CX;
  const y = TOP + DISK_Y - 5;
  return [[cx, TOP + CVM_CY], [cx, y], [x, y], [x, TOP + DISK_Y + DRIVE_Y]];
}

/** From a VM to the CVM on its node, along the gap between the VM rows. */
function vmToCvm(at: Slot): Pt[] {
  const p = slotXY(at);
  const y = TOP + CVM_CY;
  return [[p.x + VW / 2, p.y + (at.slot < 3 ? VH : 0)], [p.x + VW / 2, y], [nodeX(at.node) + CVM_CX, y]];
}

/** From one node's card edge, down to the network and up to another node's CVM. */
const overNet = (from: Pt, fromX: number, to: number, lane: Lane): Pt[] => [from, [fromX, from[1]], [fromX, laneY(lane)], [gutterX(to), laneY(lane)], [gutterX(to), TOP + CVM_CY], [nodeX(to) + CVM_CX, TOP + CVM_CY]];

const nodeOf = (a: Anchor): number => (a.k === 'vm' ? a.at.node : a.k === 'disk' ? parseDisk(a.disk).n : a.node);
const rev = (p: Pt[]): Pt[] => p.slice().reverse();

/** The route a line takes between two parts. */
export function arcPath({ kind, from, to, lane }: ArcF): Pt[] {
  if (from.k === 'vm' && to.k === 'disk') return [...vmToCvm(from.at), ...cvmToDisk(to.disk).slice(1)];
  if (from.k === 'disk' && to.k === 'vm') {
    if (kind === 'read') return [...rev(cvmToDisk(from.disk)), ...rev(vmToCvm(to.at)).slice(1)];
    // A remote read: from the other node's drive over the network to this node's CVM, then to the VM.
    const { n, d } = parseDisk(from.disk);
    const x = diskX(n, d) + DW / 2;
    return [...overNet([x, TOP + DISK_Y + DISK_H], x, to.at.node, lane), ...rev(vmToCvm(to.at)).slice(1)];
  }
  if (from.k === 'cvm' && to.k === 'disk') return [...overNet([nodeX(from.node) + CVM_CX, TOP + CVM_CY], gutterX(from.node), nodeOf(to), lane), ...cvmToDisk(to.disk).slice(1)];
  if (from.k === 'host' && to.k === 'cvm') return overNet([nodeX(from.node) + NW - 40, TOP + HYP_Y + HYP_H / 2], gutterX(from.node), to.node, lane);
  // Many copies at once (a rebuild, a catch-up): straight down from drive to network and up again, each in its lane.
  const end = (a: Anchor): Pt => {
    const { n, d } = parseDisk((a as Extract<Anchor, { k: 'disk' }>).disk);
    return [diskX(n, d) + DW / 2 + (lane.n > 1 ? lane.i / (lane.n - 1) - 0.5 : 0) * (DW - 20), TOP + DISK_Y + DISK_H];
  };
  const a = end(from);
  const b = end(to);
  return [a, [a[0], laneY(lane)], [b[0], laneY(lane)], b];
}

/** A VM's way to another node: up out of its slot, over the cards in its own lane, and down. Each row leaves on its own side. */
export function movePath(m: MoveF): Pt[] {
  const end = (s: Slot): Pt => {
    const p = slotXY(s);
    return [p.x + VW / 2 + (s.slot < 3 ? -8 : 8), p.y + VH / 2];
  };
  const [a, b] = [end(m.from), end(m.to)];
  const y = TOP - 12 - m.lane * 10;
  return [a, [a[0], y], [b[0], y], b];
}

const WORD: Record<NodeLook, { text: string; tone: 'idle' | 'ok' | 'warn' | 'bad' | 'flow' }> = {
  up: { text: 'Running', tone: 'idle' },
  off: { text: 'Powered off', tone: 'bad' },
  entering: { text: 'Entering maintenance', tone: 'warn' },
  maint: { text: 'In maintenance', tone: 'warn' },
  returning: { text: 'Catching up', tone: 'flow' },
  cvmdown: { text: 'CVM stopped', tone: 'bad' },
};

type Dimmer = (vm: number) => boolean;
type Hover = (vm: number | null) => void;

/** A node that loses power cracks as one piece: its card, its CVM and its VMs are separate layers, all cut along the same line. */
function Whole({ n, frame, children }: { n: number; frame: Frame; children: ComponentChildren }) {
  return (
    <Snap whole x={nodeX(n)} y={TOP} w={NW} h={NH} age={frame.nodes[n] === 'off' ? frame.age : 0}>
      {children}
    </Snap>
  );
}

/** A node's card with its hypervisor and drives. */
function Node({ n, frame, dim, hover }: { n: number; frame: Frame; dim: Dimmer; hover: Hover }) {
  const x = nodeX(n);
  const look = frame.nodes[n];
  return (
    <g class={`dl-node ${look}`}>
     <Whole n={n} frame={frame}>
      <rect class="dl-card" x={x} y={TOP} width={NW} height={NH} />
      <rect class={`dl-hyp${look === 'off' ? ' off' : ''}`} x={x + 12} y={TOP + HYP_Y} width={NW - 24} height={HYP_H} />
      <text class={`dl-hypt${look === 'off' ? ' bad-fill' : ''}`} x={x + 19} y={TOP + HYP_Y + 12.5}>
        {look === 'off' ? 'AHV hypervisor · off' : look === 'maint' || look === 'entering' ? 'AHV · maintenance mode' : 'AHV hypervisor'}
      </text>
      {Array.from({ length: DRIVES }, (_, d) => {
        const id = `${n}.${d}`;
        const dx = diskX(n, d);
        const dy = TOP + DISK_Y;
        const failed = frame.failedDisks.includes(id);
        const list = frame.tiles.get(id) || [];
        const pitchX = (DW - 4) / TCOLS;
        const pitchY = TS + 2;
        const drive = (
          <>
            <Drive x={dx} y={dy + DRIVE_Y} w={DW} h={DRIVE_H} state={failed ? 'down' : undefined} />
            {list.slice(0, TILE_CAP).map((tl, i) => (
              <g key={tl.id} class={dim(tl.vm) ? 'dl-dimmed' : undefined} onPointerEnter={(e) => e.pointerType !== 'touch' && hover(tl.vm)} onPointerLeave={(e) => e.pointerType !== 'touch' && hover(null)}>
                <DataBlock x={dx + 2 + ((i % TCOLS) + 0.5) * pitchX} y={dy + DRIVE_Y + 5 + (Math.floor(i / TCOLS) + 0.5) * pitchY} letter={String(vmNumber(tl.vm))} size={TS} cls={`t-${tl.look}`} age={tl.age} />
              </g>
            ))}
          </>
        );
        return (
          <g key={id} class={`dl-drive${look === 'off' || look === 'maint' ? ' dim' : ''}`}>
            <text class={`dl-dl${failed ? ' bad' : ''}`} x={dx + (failed ? -1 : 2)} y={dy + 11}>
              Drive {d + 1}
              {failed && ' failed'}
            </text>
            {failed ? (
              <Snap x={dx} y={dy + DRIVE_Y} w={DW} h={DRIVE_H} age={frame.age}>
                {drive}
              </Snap>
            ) : (
              drive
            )}
          </g>
        );
      })}
     </Whole>
    </g>
  );
}

/** A node's name, state and CVM: drawn over the lines, so a route that passes behind never hides them. */
function NodeTop({ n, frame, busy }: { n: number; frame: Frame; busy: boolean }) {
  const x = nodeX(n);
  const look = frame.nodes[n];
  const word = frame.tag?.node === n ? { text: `✓ ${frame.tag.text}`, tone: 'ok' } : frame.rebuilding?.includes(n) ? { text: 'Rebuilding', tone: 'flow' } : WORD[look];
  const stopped = look === 'off' || look === 'maint';
  const cvm = { x: x + CVM_X, y: TOP + VMY, w: CVM_W, h: CVM_H };
  return (
    <g class={`dl-node ${look}`}>
      <text class="dl-name" x={x + 12} y={TOP + 24}>
        Node {n + 1}
      </text>
      <text class={`dl-word ${word.tone}`} x={x + NW - 12} y={TOP + 24} text-anchor="end">
        {word.text}
      </text>
      {look === 'cvmdown' ? (
        <Snap {...cvm} age={frame.age}>
          <CvmBox {...cvm} />
        </Snap>
      ) : (
        <Whole n={n} frame={frame}>
          <CvmBox {...cvm} label={stopped ? 'CVM off' : 'CVM'} state={look === 'off' ? 'off' : look === 'maint' ? 'warn' : busy ? 'busy' : undefined} />
        </Whole>
      )}
    </g>
  );
}

const VM_STATE = { run: undefined, moving: 'moving', restarting: 'warn', stopped: 'down' } as const;

const NEW_FOR = 0.9; // seconds a VM stands out in its new place

/** A VM stays where it was while its line draws the way; it appears in its new place when the line lands (`move`: the line that brought it). */
function Vm({ vm, frame, move, dim, hl, hover }: { vm: VmF; frame: Frame; move?: MoveF; dim: boolean; hl: boolean; hover: Hover }) {
  const { x, y } = slotXY(vm.at);
  const fresh = !!move && move.age >= 0 && move.age < NEW_FOR;
  const look = fresh ? move.look : vm.to && vm.look === 'restarting' ? 'stopped' : vm.look;
  return (
    <g class={dim ? 'dl-dimmed' : undefined} transform={landing(x + VW / 2, y + VH / 2, move?.age)} onPointerEnter={(e) => e.pointerType !== 'touch' && hover(vm.id)} onPointerLeave={(e) => e.pointerType !== 'touch' && hover(null)}>
      <Whole n={vm.at.node} frame={frame}>
        <VmBox x={x} y={y} w={VW} h={VH} name={vm.label} state={VM_STATE[look]} hl={hl} />
      </Whole>
    </g>
  );
}

export function LabDiagram({ frame, label, shots }: { frame: Frame; label: string; shots?: readonly Shot[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const focus = hovered ?? frame.focus;
  const dim: Dimmer = (vm) => focus !== undefined && focus !== vm;
  const firstDisk = diskX(0, 0);
  const lastDisk = diskX(NODES - 1, DRIVES - 1) + DW;
  const moving = (a: ArcF) => a.flow !== undefined || a.p < 1;
  // A CVM lights up while data passes through it: every copy and read goes through the CVMs at its two ends.
  const busy = new Set(frame.arcs.filter(moving).flatMap((a) => [a.from, a.to].filter((e) => e.k !== 'host').map(nodeOf)));
  const nodes = Array.from({ length: NODES }, (_, n) => n);
  const picture = (
    <>
      <rect class={frame.pool ? 'dl-pool' : 'dl-net'} x={PAD} y={NET_Y} width={W - PAD * 2} height={NET_H} />
      {frame.pool ? (
        <text class="dl-poolt" x={(firstDisk + lastDisk) / 2} y={NET_Y + NET_H / 2 + 5} text-anchor="middle">
          One storage pool across all four nodes: the Distributed Storage Fabric
        </text>
      ) : (
        <text class="dl-lanet" x={PAD + 10} y={NET_Y + NET_H - 9}>
          Network
        </text>
      )}
      {nodes.map((n) => (
        <Node key={n} n={n} frame={frame} dim={dim} hover={setHovered} />
      ))}
      {frame.arcs.map((a) =>
        a.flow !== undefined ? (
          <Stream key={a.id} path={arcPath(a)} t={a.flow} />
        ) : (
          <Trail key={a.id} path={arcPath(a)} p={a.p} o={a.o} w={laneW(a.lane, 8)} tone={a.lane.i % 2 ? 'alt' : 'flow'} label={a.vm === undefined ? undefined : vmNumber(a.vm)} />
        ),
      )}
      {frame.moves?.map((m) => <Trail key={`m${m.vm}-${m.to.node}`} path={movePath(m)} p={m.p} o={m.o} tone={m.look === 'restarting' ? 'warn' : m.lane % 2 ? 'alt' : 'flow'} label={frame.vms.find((v) => v.id === m.vm)?.label} />)}
      {nodes.map((n) => (
        <NodeTop key={n} n={n} frame={frame} busy={busy.has(n)} />
      ))}
      {frame.vms.map((vm) => (
        <Vm key={vm.id} vm={vm} frame={frame} move={vm.to ? undefined : frame.moves?.find((m) => m.vm === vm.id && m.to.node === vm.at.node && m.to.slot === vm.at.slot)} dim={dim(vm.id)} hl={focus === vm.id} hover={setHovered} />
      ))}
    </>
  );
  return (
    <svg class="diagram dl-dia" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {shots ? (
        <Camera shots={shots} w={W} h={H}>
          {picture}
        </Camera>
      ) : (
        picture
      )}
    </svg>
  );
}

/** Legend swatches that match the diagram's tiles and lines. */
export function LabLegend({ items }: { items: { look: string; label: string }[] }) {
  return (
    <div class="legend dl-legend">
      {items.map((i) => (
        <span key={i.label}>
          <svg class="dl-sw" viewBox="0 0 16 12" aria-hidden="true">
            {i.look.startsWith('arc-') ? (
              <path class="dl-swline" d="M3 6 H13" />
            ) : (
              <DataBlock x={8} y={6} letter="" size={9} cls={`t-${i.look}`} />
            )}
            {/* copies that travel side by side are told apart by a second color */}
            {(i.look === 'new' || i.look === 'arc-localize') && <path class="dl-swalt" d={i.look === 'new' ? 'M8 1.5H11.5a3 3 0 0 1 3 3V7.5a3 3 0 0 1 -3 3H8z' : 'M8 3.5H13a2.5 2.5 0 0 1 0 5H8z'} />}
          </svg>
          {i.label}
        </span>
      ))}
    </div>
  );
}
