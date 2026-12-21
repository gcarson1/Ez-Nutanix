// Cluster & DSF Lab: one fixed cluster (4 nodes, 4 VMs and 3 drives per node, RF2) and six
// short, looping stories. The engine decides the data layout, which node HA restarts each VM
// on, and where every re-created copy lands; this file only paces those results into frames.
// Pure (no DOM), so the frames are unit tested.
import { createCluster, type ClusterConfig, type ClusterState } from '../../../engine/cluster';
import { applyFailure } from '../../../engine/failures';
import { arrivalSlots as arrive, ease, flight, lanes, prog, rebuilt, settle, travel, type Lane, type Slot } from './story';

export { prog, ease };
export type { Slot };

export const NODES = 4;
export const VMS_PER_NODE = 4;
export const DRIVES = 3;
/** VM slots drawn per node: 4 home VMs plus room for VMs that arrive. */
export const SLOTS = 6;
/** Data tiles a drive can show (4 columns x 3 rows in the diagram). */
export const TILE_CAP = 12;

export const LAB_CFG: Partial<ClusterConfig> = {
  nodes: NODES,
  nodesPerBlock: 4,
  racks: 1,
  blockAware: false,
  rackAware: false,
  rf: 2,
  ft: 2,
  ecx: false,
  coldPct: 0,
  drivesPerNode: DRIVES,
  driveTB: 3.84,
  media: 'flash',
  vms: NODES * VMS_PER_NODE,
  fillPct: 30,
  items: NODES * VMS_PER_NODE * 3, // three pieces of data per VM
  seed: 11,
  locality: true,
  haReserve: false,
  vmMemLoadPct: 40,
  rebuildTBph: 1,
  storageOnly: 0,
};

// ── frame model ──────────────────────────────────────────────────────────────

export type ScenarioId = 'place' | 'migrate' | 'maint' | 'failover' | 'drive' | 'cvm';
export type NodeLook = 'up' | 'off' | 'entering' | 'maint' | 'returning' | 'cvmdown';
export type VmLook = 'run' | 'moving' | 'stopped' | 'restarting';
/** local = copy on the node where its VM runs; copy = any other copy (or every copy, when local isn't the point);
 *  single = the only copy left after a failure; planned = the only one online while its node is in maintenance. */
export type TileLook = 'local' | 'copy' | 'single' | 'planned' | 'new' | 'off' | 'lost';
export type ArcKind = 'write' | 'copy' | 'rebuild' | 'localize' | 'read' | 'remote' | 'resync' | 'redirect';

/** Endpoints for lines. `host` is a node's hypervisor, where its VMs' storage I/O leaves it. */
export type Anchor = { k: 'vm'; at: Slot } | { k: 'cvm'; node: number } | { k: 'disk'; disk: string } | { k: 'host'; node: number };

export interface TileF {
  id: string;
  look: TileLook;
  /** Engine id of the VM whose data this is; the drawing labels it with that VM's number. */
  vm: number;
  /** Seconds since this copy landed, while it settles. */
  age?: number;
}

export interface VmF {
  id: number;
  label: string;
  at: Slot;
  /** While moving: destination and 0..1 progress along the path. */
  to?: Slot;
  p?: number;
  look: VmLook;
}

export interface ArcF {
  id: string;
  kind: ArcKind;
  from: Anchor;
  to: Anchor;
  /** How far along its route the line is drawn (0..1), and its opacity as it fades. */
  p: number;
  o: number;
  /** Its lane under the cards (0 is the top one). */
  lane: Lane;
  /** Engine id of the VM whose data is moving. */
  vm?: number;
  /** Sim time for traffic that keeps flowing along the whole route (no start or end of its own). */
  flow?: number;
}

/** The route of a VM that changes nodes; the line stays after the VM has landed, until its step ends. */
export interface MoveF {
  vm: number;
  from: Slot;
  to: Slot;
  p: number;
  o: number;
  lane: number;
  look: 'moving' | 'restarting';
  /** Seconds since it landed. */
  age: number;
}

export interface Frame {
  nodes: NodeLook[];
  vms: VmF[];
  /** Tiles per drive id ("node.drive"), bottom-up order. */
  tiles: Map<string, TileF[]>;
  failedDisks: string[];
  arcs: ArcF[];
  moves?: MoveF[];
  /** Seconds since the part that is down failed. */
  age?: number;
  /** Show the "one storage pool" bracket under the drives. */
  pool: boolean;
  /** The VM the story is about right now: it and its data tiles stay bright, everything else dims. */
  focus?: number;
  /** Short confirmation shown in a node's header in place of its state. */
  tag?: { node: number; text: string };
  /** Nodes sending or receiving a re-created copy right now, marked in their header. */
  rebuilding?: number[];
}

/** The nodes at either end of the rebuild copies in flight at time t: every node that takes part. */
function rebuildingNodes(rebuilds: { from: string; to: string; start: number; end: number }[], t: number): number[] {
  const busy = new Set<number>();
  for (const r of rebuilds) if (t >= r.start && t < r.end) for (const d of [r.from, r.to]) busy.add(Number(d.split('.')[0]));
  return [...busy].sort((a, b) => a - b);
}

export interface Step {
  at: number;
  /** Short event phrase for the step tracker and the caption heading. */
  label: string;
  text: string;
}

export interface LegendItem {
  look: TileLook | 'arc-rebuild' | 'arc-localize' | 'arc-read' | 'arc-write' | 'arc-redirect';
  label: string;
}

export interface ScenarioDef {
  id: ScenarioId;
  label: string;
  icon: string;
  title: string;
  lede: string;
  steps: Step[];
  why: string;
  legend: LegendItem[];
  /** Loop length in seconds. */
  duration: number;
  /** Frame shown when motion is reduced (the clock starts paused here). */
  poster: number;
}

// ── helpers ──────────────────────────────────────────────────────────────────

export function stepAt(def: ScenarioDef, t: number): number {
  let i = 0;
  def.steps.forEach((s, k) => {
    if (t >= s.at - 1e-9) i = k;
  });
  return i;
}

interface Rec {
  id: string;
  item: number;
  node: number;
  disk: string;
  bornAt?: number;
  goneAt?: number;
}

export interface Lab {
  s0: ClusterState;
  home: Map<number, Slot>;
  labels: Map<number, string>;
  /** Initial copies, one record per member, grouped later by drive. */
  recs: Rec[];
  byLabel: (label: string) => number;
}

let LAB: Lab | null = null;

/** The fixed cluster and its initial layout (built once). */
export function lab(): Lab {
  if (LAB) return LAB;
  const s0 = createCluster(LAB_CFG);
  const home = new Map<number, Slot>();
  const labels = new Map<number, string>();
  for (let n = 0; n < NODES; n++) {
    const ids = s0.vms.filter((v) => v.node === n).map((v) => v.id).sort((a, b) => a - b);
    ids.forEach((id, slot) => {
      home.set(id, { node: n, slot });
      labels.set(id, `VM${n * VMS_PER_NODE + slot + 1}`);
    });
  }
  const recs: Rec[] = [];
  for (const it of s0.items) it.members.forEach((m, k) => recs.push({ id: `${it.id}.${k}`, item: it.id, node: m.node, disk: m.disk }));
  const byLabel = (label: string) => {
    for (const [id, l] of labels) if (l === label) return id;
    throw new Error(`no VM labeled ${label}`);
  };
  LAB = { s0, home, labels, recs, byLabel };
  return LAB;
}

/** The number a VM is shown with (VM5 -> 5), which its data blocks repeat. VMs are numbered per node, not by engine id. */
export function vmNumber(id: number): number {
  return Number(lab().labels.get(id)!.slice(2));
}

/** Group visible tiles by drive, keeping a stable bottom-up order (initial copies first, new ones on top). */
function group(recs: Rec[], t: number, look: (r: Rec) => TileLook | null): Map<string, TileF[]> {
  const items = lab().s0.items;
  const out = new Map<string, TileF[]>();
  for (let n = 0; n < NODES; n++) for (let d = 0; d < DRIVES; d++) out.set(`${n}.${d}`, []);
  for (const r of recs) {
    if (r.bornAt !== undefined && t < r.bornAt) continue;
    if (r.goneAt !== undefined && t >= r.goneAt) continue;
    const l = look(r);
    if (!l) continue;
    out.get(r.disk)!.push({ id: r.id, look: l, vm: items[r.item].vm, age: r.bornAt === undefined ? undefined : t - r.bornAt });
  }
  return out;
}

/** Lines for copies in flight at time t, one lane each. `until` is when their step ends. */
function copyArcs(kind: ArcKind, list: { item: number; from: string; to: string; start: number; end: number }[], until: number, t: number): ArcF[] {
  const arcs: ArcF[] = [];
  for (const r of lanes(list, until)) {
    const at = travel(t, r);
    if (at) arcs.push({ id: `${kind}${r.item}-${r.to}`, kind, from: { k: 'disk', disk: r.from }, to: { k: 'disk', disk: r.to }, ...at, lane: r.lane, vm: lab().s0.items[r.item].vm });
  }
  return arcs;
}

const ALONE: Lane = { i: 0, n: 1 };

/** Traffic that keeps flowing, such as reads. */
const stream = (id: string, kind: ArcKind, from: Anchor, to: Anchor, flow: number): ArcF => ({ id, kind, from, to, p: 1, o: 1, lane: ALONE, flow });

/** When the step of `id` that contains time `t` ends. */
const stepEnds = (id: ScenarioId, t: number) => SCENARIOS[id].steps.find((s) => s.at > t)?.at ?? SCENARIOS[id].duration;

/** Slots that VMs arriving at a node take, in arrival order (after the home slots). */
const arrivalSlots = (moves: { vm: number; to: number }[]) => arrive(moves, VMS_PER_NODE);

function homeVms(L: Lab, look: (id: number) => VmLook = () => 'run'): VmF[] {
  return L.s0.vms.map((v) => ({ id: v.id, label: L.labels.get(v.id)!, at: L.home.get(v.id)!, look: look(v.id) }));
}

// ── 1. Data placement ────────────────────────────────────────────────────────

const PLACE = { vm: 'VM1', w1: [3.9, 4.6], w2: [4.6, 5.4], copy: [7.2, 8.8], ok: [9.2, 10.4] } as const;

function placeFrame(t: number): Frame {
  const L = lab();
  const vm = L.byLabel(PLACE.vm);
  const item = L.s0.items.find((it) => it.vm === vm)!;
  const local = item.members.find((m) => m.node === L.home.get(vm)!.node)!;
  const remote = item.members.find((m) => m !== local)!;
  const focus = t >= 3.5 && t < 10.5;
  const flashLocal = t >= PLACE.w2[1] && t < PLACE.w2[1] + 1.1;
  const flashRemote = t >= PLACE.copy[1] && t < PLACE.copy[1] + 1.1;
  const vmNode = (it: number) => L.s0.vms[L.s0.items[it].vm].node;
  const tiles = group(L.recs, t, (r) => {
    if (r.item === item.id && r.disk === local.disk && flashLocal) return 'new';
    if (r.item === item.id && r.disk === remote.disk && flashRemote) return 'new';
    return r.node === vmNode(r.item) ? 'local' : 'copy';
  });
  const at = L.home.get(vm)!;
  const arcs: ArcF[] = [];
  const line = (id: string, kind: ArcKind, span: readonly [number, number], from: Anchor, to: Anchor) => {
    const p = travel(t, { start: span[0], end: span[1], hold: stepEnds('place', span[1]) });
    if (p) arcs.push({ id, kind, from, to, ...p, lane: ALONE, vm });
  };
  // One write: from the VM through its CVM to a drive, then on to a second CVM and its drive.
  line('w', 'write', [PLACE.w1[0], PLACE.w2[1]], { k: 'vm', at }, { k: 'disk', disk: local.disk });
  line('cp', 'copy', PLACE.copy, { k: 'cvm', node: at.node }, { k: 'disk', disk: remote.disk });
  return {
    nodes: Array(NODES).fill('up'),
    vms: homeVms(L),
    tiles,
    failedDisks: [],
    arcs,
    focus: focus ? vm : undefined,
    pool: t < 3.5 || t >= 10.5,
    tag: t >= PLACE.ok[0] && t < PLACE.ok[1] ? { node: at.node, text: 'Write confirmed' } : undefined,
  };
}

// ── 2. Live migration ────────────────────────────────────────────────────────

const MIG = { vm: 'VM2', to: 1, fly: [3.8, 6.0], remote: [6.5, 10], loc: [10.2, 13.6], end: 14 } as const;

interface MigPlan {
  vm: number;
  dest: Slot;
  moves: { item: number; fromRec: string; from: { node: number; disk: string }; to: { node: number; disk: string }; start: number; end: number }[];
  recs: Rec[];
}
let MIGPLAN: MigPlan | null = null;

/**
 * Localization the way the engine does it: for each piece of the VM's data with no copy on the
 * new node, a copy is made on the new node and the copy on the old node is dropped, so there
 * are two copies throughout.
 */
export function migPlan(): MigPlan {
  if (MIGPLAN) return MIGPLAN;
  const L = lab();
  const vm = L.byLabel(MIG.vm);
  const from = L.home.get(vm)!.node;
  const dest = arrivalSlots([{ vm, to: MIG.to }]).get(vm)!;
  const recs = L.recs.map((r) => ({ ...r }));
  const load = new Map<string, number>();
  for (const r of recs) load.set(r.disk, (load.get(r.disk) || 0) + 1);
  const need = L.s0.items.filter((it) => it.vm === vm && !it.members.some((m) => m.node === MIG.to));
  const span = (MIG.loc[1] - MIG.loc[0]) / Math.max(1, need.length);
  const moves: MigPlan['moves'] = [];
  need.forEach((it, k) => {
    const old = it.members.find((m) => m.node === from) ?? it.members[0];
    const disks = Array.from({ length: DRIVES }, (_, d) => `${MIG.to}.${d}`).sort((a, b) => (load.get(a) || 0) - (load.get(b) || 0) || a.localeCompare(b));
    const disk = disks[0];
    load.set(disk, (load.get(disk) || 0) + 1);
    const start = MIG.loc[0] + k * span;
    const end = start + Math.min(1.1, span * 0.85);
    const oldRec = recs.find((r) => r.item === it.id && r.disk === old.disk)!;
    oldRec.goneAt = end;
    recs.push({ id: `${it.id}.m`, item: it.id, node: MIG.to, disk, bornAt: end });
    moves.push({ item: it.id, fromRec: oldRec.id, from: { node: old.node, disk: old.disk }, to: { node: MIG.to, disk }, start, end });
  });
  MIGPLAN = { vm, dest, moves, recs };
  return MIGPLAN;
}

function migrateFrame(t: number): Frame {
  const L = lab();
  const P = migPlan();
  const vm = P.vm;
  const home = L.home.get(vm)!;
  const arrived = t >= MIG.fly[1];
  const vmNodeNow = arrived ? MIG.to : home.node;
  const born = new Map(P.moves.map((m) => [`${m.item}.m`, m.end]));
  const tiles = group(P.recs, t, (r) => {
    const b = born.get(r.id);
    if (b !== undefined && t - b < 1.1) return 'new';
    const owner = L.s0.items[r.item].vm;
    const ownerNode = owner === vm ? vmNodeNow : L.s0.vms[owner].node;
    return r.node === ownerNode ? 'local' : 'copy';
  });
  const vms = homeVms(L).map((v) => {
    if (v.id !== vm) return v;
    if (t < MIG.fly[0]) return v;
    if (!arrived) return { ...v, to: P.dest, p: ease(prog(t, MIG.fly[0], MIG.fly[1])), look: 'moving' as VmLook };
    return { ...v, at: P.dest };
  });
  const arcs: ArcF[] = [];
  const at = arrived ? P.dest : home;
  // Reads: local before the move and after localization, remote in between.
  const myItems = L.s0.items.filter((it) => it.vm === vm);
  if (t < MIG.fly[0]) {
    for (const it of myItems) {
      const m = it.members.find((x) => x.node === home.node);
      if (m) arcs.push(stream(`rl${it.id}`, 'read', { k: 'disk', disk: m.disk }, { k: 'vm', at }, t + it.id * 0.9));
    }
  } else if (arrived && t < MIG.loc[0]) {
    for (const it of myItems) {
      const local = it.members.find((x) => x.node === MIG.to);
      const src = local ?? it.members.find((x) => x.node === home.node) ?? it.members[0];
      // Data already on Node 2 is read locally; the rest crosses the network from its old node.
      arcs.push(stream(`rr${it.id}`, local ? 'read' : 'remote', { k: 'disk', disk: src.disk }, { k: 'vm', at }, t + it.id * 0.9));
    }
  } else if (arrived && t < MIG.end) {
    arcs.push(...copyArcs('localize', P.moves.map((mv) => ({ ...mv, from: mv.from.disk, to: mv.to.disk })), MIG.end - 0.5, t));
  } else if (t >= MIG.end) {
    for (const it of myItems) {
      const mv = P.moves.find((x) => x.item === it.id);
      const disk = mv ? mv.to.disk : it.members.find((x) => x.node === MIG.to)?.disk;
      if (disk) arcs.push(stream(`rl2${it.id}`, 'read', { k: 'disk', disk }, { k: 'vm', at }, t + it.id * 0.9));
    }
  }
  const path = travel(t, { start: MIG.fly[0], end: MIG.fly[1], hold: stepEnds('migrate', MIG.fly[1]) });
  return { nodes: Array(NODES).fill('up'), vms, tiles, failedDisks: [], arcs, moves: path ? [{ vm, from: home, to: P.dest, ...path, lane: 0, look: 'moving' }] : [], pool: false, focus: vm };
}

// ── 3. Planned shutdown (maintenance) ────────────────────────────────────────

const MAINT = { node: 2, enter: 1, fly: [2.8, 6.6], down: 7, back: 11, resync: [11.3, 13.4], flyBack: [14.8, 18.0] } as const;

interface MaintPlan {
  away: Map<number, Slot>;
  order: number[];
  partners: Set<number>;
  /** Pieces written while the node was away: their copy on the node must catch up. */
  resync: { item: number; from: string; to: string; start: number; end: number }[];
  ok: number;
}
let MAINTPLAN: MaintPlan | null = null;

export function maintPlan(): MaintPlan {
  if (MAINTPLAN) return MAINTPLAN;
  const L = lab();
  const order = L.s0.vms.filter((v) => v.node === MAINT.node).map((v) => v.id).sort((a, b) => a - b);
  const targets = Array.from({ length: NODES }, (_, n) => n).filter((n) => n !== MAINT.node);
  const away = arrivalSlots(order.map((vm, k) => ({ vm, to: targets[k % targets.length] })));
  const held = L.s0.items.filter((it) => it.members.some((m) => m.node === MAINT.node));
  const partners = new Set(held.map((it) => it.id));
  // Illustrative: about a third of the pieces on the node changed while it was away.
  const changed = held.filter((it) => it.id % 3 === 0);
  const each = 1;
  const gap = changed.length > 1 ? (MAINT.resync[1] - MAINT.resync[0] - each) / (changed.length - 1) : 0;
  const resync = changed.map((it, k) => {
    const start = MAINT.resync[0] + k * gap;
    const on = it.members.find((m) => m.node === MAINT.node)!;
    const other = it.members.find((m) => m.node !== MAINT.node)!;
    return { item: it.id, from: other.disk, to: on.disk, start, end: start + each };
  });
  const ok = resync.length ? Math.max(...resync.map((r) => r.end)) : MAINT.back;
  MAINTPLAN = { away, order, partners, resync, ok };
  return MAINTPLAN;
}

function maintFrame(t: number): Frame {
  const L = lab();
  const P = maintPlan();
  const down = t >= MAINT.down && t < MAINT.back;
  const look: NodeLook = t < MAINT.enter ? 'up' : t < MAINT.down ? 'entering' : t < MAINT.back ? 'maint' : t < P.ok ? 'returning' : 'up';
  const nodes: NodeLook[] = Array.from({ length: NODES }, (_, n) => (n === MAINT.node ? look : 'up'));
  const syncedAt = new Map(P.resync.map((r) => [r.item, r.end]));
  // Unchanged copies count again as soon as the node is back; changed ones once they catch up.
  const behind = (item: number) => t >= MAINT.back && t < (syncedAt.get(item) ?? -Infinity);
  const tiles = group(L.recs, t, (r) => {
    if (r.node === MAINT.node) {
      if (down) return 'off';
      return behind(r.item) ? 'new' : 'copy';
    }
    if (P.partners.has(r.item) && (down || behind(r.item))) return 'planned';
    return 'copy';
  });
  const n = P.order.length;
  const vms = homeVms(L).map((v) => {
    const k = P.order.indexOf(v.id);
    if (k < 0) return v;
    const dest = P.away.get(v.id)!;
    const out = flight(t, k, MAINT.fly, n);
    const back = flight(t, k, MAINT.flyBack, n);
    if (t < out.a) return v;
    if (t < out.b) return { ...v, to: dest, p: out.p, look: 'moving' as VmLook };
    if (t < back.a) return { ...v, at: dest };
    if (t < back.b) return { ...v, at: dest, to: v.at, p: back.p, look: 'moving' as VmLook };
    return v;
  });
  const moves: MoveF[] = P.order.flatMap((vm, k) => {
    const home = L.home.get(vm)!;
    const away = P.away.get(vm)!;
    return [
      { span: MAINT.fly, from: home, to: away },
      { span: MAINT.flyBack, from: away, to: home },
    ].flatMap(({ span, from, to }) => flightPath('maint', vm, k, n, span, from, to, 'moving', t));
  });
  return { nodes, vms, tiles, failedDisks: [], arcs: copyArcs('resync', P.resync, stepEnds('maint', P.ok), t), moves, pool: false };
}

/** The line behind the k-th of n VMs that change nodes during `span`. */
function flightPath(id: ScenarioId, vm: number, k: number, n: number, span: readonly [number, number], from: Slot, to: Slot, look: MoveF['look'], t: number): MoveF[] {
  const f = flight(t, k, span, n);
  const at = travel(t, { start: f.a, end: f.b, hold: stepEnds(id, f.b) });
  return at ? [{ vm, from, to, ...at, lane: k, look }] : [];
}

// ── 4. VM failover (node failure) ────────────────────────────────────────────

const FAIL = { node: 1, at: 2, fly: [5.8, 9.6], rebuild: [10.0, 15.3], arc: 2.2 } as const;

interface FailPlan {
  restarts: { vm: number; dest: Slot; order: number }[];
  rebuilds: { item: number; from: string; to: string; start: number; end: number }[];
  recs: Rec[];
  affected: Set<number>;
}
let FAILPLAN: FailPlan | null = null;

export function failPlan(): FailPlan {
  if (FAILPLAN) return FAILPLAN;
  const L = lab();
  const s1 = applyFailure(L.s0, { kind: 'node', node: FAIL.node });
  const s2 = settle(s1);
  const ha = (s2.ha || []).filter((r) => r.from === FAIL.node && r.to !== null && !r.failed).sort((a, b) => a.order - b.order);
  const dests = arrivalSlots(ha.map((r) => ({ vm: r.vm, to: r.to! })));
  const restarts = ha.map((r) => ({ vm: r.vm, dest: dests.get(r.vm)!, order: r.order }));
  const affected = new Set(s1.items.filter((it) => it.members.some((m) => m.node === FAIL.node)).map((it) => it.id));
  const list = rebuilt(s1, s2, (it) => affected.has(it.id));
  const recs = L.recs.map((r) => ({ ...r }));
  const span = FAIL.rebuild[1] - FAIL.rebuild[0] - FAIL.arc;
  const rebuilds = list.map((x, k) => {
    const start = FAIL.rebuild[0] + (list.length > 1 ? (k * span) / (list.length - 1) : 0);
    const end = start + FAIL.arc;
    recs.push({ id: `${x.item}.r${k}`, item: x.item, node: x.to.node, disk: x.to.disk, bornAt: end });
    return { item: x.item, from: x.from.disk, to: x.to.disk, start, end };
  });
  FAILPLAN = { restarts, rebuilds, recs, affected };
  return FAILPLAN;
}

function failoverFrame(t: number): Frame {
  const L = lab();
  const P = failPlan();
  const failed = t >= FAIL.at;
  const nodes: NodeLook[] = Array.from({ length: NODES }, (_, n) => (n === FAIL.node && failed ? 'off' : 'up'));
  const doneAt = new Map<number, number>();
  for (const r of P.rebuilds) doneAt.set(r.item, Math.max(doneAt.get(r.item) ?? 0, r.end));
  const born = new Map(P.recs.filter((r) => r.bornAt !== undefined).map((r) => [r.id, r.bornAt!]));
  const tiles = group(P.recs, t, (r) => {
    if (r.node === FAIL.node && failed) return 'off';
    const b = born.get(r.id);
    if (b !== undefined && t - b < 1.1) return 'new';
    if (failed && P.affected.has(r.item) && t < (doneAt.get(r.item) ?? Infinity)) return 'single';
    return 'copy';
  });
  const n = P.restarts.length;
  const vms = homeVms(L).map((v) => {
    if (L.home.get(v.id)!.node !== FAIL.node || !failed) return v;
    const k = P.restarts.findIndex((r) => r.vm === v.id);
    if (k < 0) return { ...v, look: 'stopped' as VmLook };
    const f = flight(t, k, FAIL.fly, n);
    if (t < f.a) return { ...v, look: 'stopped' as VmLook };
    if (t < f.b) return { ...v, to: P.restarts[k].dest, p: f.p, look: 'restarting' as VmLook };
    return { ...v, at: P.restarts[k].dest };
  });
  const arcs = copyArcs('rebuild', P.rebuilds, stepEnds('failover', FAIL.rebuild[0]), t);
  const moves = P.restarts.flatMap((r, k) => flightPath('failover', r.vm, k, n, FAIL.fly, L.home.get(r.vm)!, r.dest, 'restarting', t));
  return { nodes, vms, tiles, failedDisks: [], arcs, moves, age: t - FAIL.at, pool: false, rebuilding: rebuildingNodes(P.rebuilds, t) };
}

// ── 5. Drive failure ─────────────────────────────────────────────────────────

const DRIVE = { disk: '0.1', at: 2, lostFor: 0.9, rebuild: [5.7, 10.8], arc: 2.2 } as const;

interface DrivePlan {
  rebuilds: { item: number; from: string; to: string; start: number; end: number }[];
  recs: Rec[];
  affected: Set<number>;
}
let DRIVEPLAN: DrivePlan | null = null;

export function drivePlan(): DrivePlan {
  if (DRIVEPLAN) return DRIVEPLAN;
  const L = lab();
  const affected = new Set(L.s0.items.filter((it) => it.members.some((m) => m.disk === DRIVE.disk)).map((it) => it.id));
  const s1 = applyFailure(L.s0, { kind: 'disk', disk: DRIVE.disk });
  const s2 = settle(s1);
  const list = rebuilt(s1, s2, (it) => affected.has(it.id));
  const recs = L.recs.map((r) => (r.disk === DRIVE.disk ? { ...r, goneAt: DRIVE.at + DRIVE.lostFor } : { ...r }));
  const span = DRIVE.rebuild[1] - DRIVE.rebuild[0] - DRIVE.arc;
  const rebuilds = list.map((x, k) => {
    const start = DRIVE.rebuild[0] + (list.length > 1 ? (k * span) / (list.length - 1) : 0);
    const end = start + DRIVE.arc;
    recs.push({ id: `${x.item}.d${k}`, item: x.item, node: x.to.node, disk: x.to.disk, bornAt: end });
    return { item: x.item, from: x.from.disk, to: x.to.disk, start, end };
  });
  DRIVEPLAN = { rebuilds, recs, affected };
  return DRIVEPLAN;
}

function driveFrame(t: number): Frame {
  const L = lab();
  const P = drivePlan();
  const failed = t >= DRIVE.at;
  const doneAt = new Map<number, number>();
  for (const r of P.rebuilds) doneAt.set(r.item, Math.max(doneAt.get(r.item) ?? 0, r.end));
  const born = new Map(P.recs.filter((r) => r.bornAt !== undefined).map((r) => [r.id, r.bornAt!]));
  const tiles = group(P.recs, t, (r) => {
    if (r.disk === DRIVE.disk && failed) return 'lost';
    const b = born.get(r.id);
    if (b !== undefined && t - b < 1.1) return 'new';
    if (failed && P.affected.has(r.item) && t < (doneAt.get(r.item) ?? Infinity)) return 'single';
    return 'copy';
  });
  const arcs = copyArcs('rebuild', P.rebuilds, stepEnds('drive', DRIVE.rebuild[0]), t);
  return { nodes: Array(NODES).fill('up'), vms: homeVms(L), tiles, failedDisks: failed ? [DRIVE.disk] : [], arcs, age: t - DRIVE.at, pool: false, rebuilding: rebuildingNodes(P.rebuilds, t) };
}

// ── 6. CVM failure ───────────────────────────────────────────────────────────

const CVMF = { node: 1, serve: 2, at: 2, redirect: 5, back: 13.5 } as const;

function cvmFrame(t: number): Frame {
  const L = lab();
  const down = t >= CVMF.at && t < CVMF.back;
  const nodes: NodeLook[] = Array.from({ length: NODES }, (_, n) => (n === CVMF.node && down ? 'cvmdown' : 'up'));
  // The host's VMs keep running, but its CVM owns the drives: copies on them are offline while it is down.
  const partners = new Set(L.s0.items.filter((it) => it.members.some((m) => m.node === CVMF.node)).map((it) => it.id));
  const tiles = group(L.recs, t, (r) => {
    if (!down) return 'copy';
    if (r.node === CVMF.node) return 'off';
    return partners.has(r.item) ? 'single' : 'copy';
  });
  const redirected = t >= CVMF.redirect && t < CVMF.back;
  const arcs: ArcF[] = redirected ? [stream('rd', 'redirect', { k: 'host', node: CVMF.node }, { k: 'cvm', node: CVMF.serve }, t)] : [];
  return { nodes, vms: homeVms(L), tiles, failedDisks: [], arcs, age: t - CVMF.at, pool: false, tag: redirected ? { node: CVMF.serve, text: 'Serving Node 2’s I/O' } : undefined };
}

// ── scenario copy ────────────────────────────────────────────────────────────


export const SCENARIOS: Record<ScenarioId, ScenarioDef> = {
  place: {
    id: 'place',
    label: 'Data placement',
    icon: 'layers',
    title: 'Data placement',
    lede: 'How the cluster stores data so that any one node or drive can fail.',
    steps: [
      { at: 0, label: 'Drives form a pool', text: 'The drives in all four nodes form one storage pool: the Distributed Storage Fabric (DSF).' },
      { at: 3.5, label: 'First copy saved', text: 'VM1 writes. The Controller VM (CVM) on its node keeps one copy on Node 1’s own drives.' },
      { at: 7, label: 'Second copy sent', text: 'It sends a second copy to another node. The write is confirmed only after both copies are saved.' },
      { at: 10.5, label: 'Copies spread out', text: 'Every VM works this way, so second copies end up spread across all the other nodes.' },
    ],
    why: 'There is no separate storage array to buy or outgrow. Each node adds drives and a CVM, and if any one node or drive fails, every piece of data still has a copy.',
    legend: [
      { look: 'local', label: 'Copy on the VM’s own node' },
      { look: 'copy', label: 'Copy on another node' },
      { look: 'new', label: 'Copy being written' },
    ],
    duration: 15,
    poster: 11,
  },
  migrate: {
    id: 'migrate',
    label: 'Live migration',
    icon: 'move',
    title: 'Live migration',
    lede: 'Move a running VM to another node and watch its data follow.',
    steps: [
      { at: 0, label: 'VM2 runs on Node 1', text: 'VM2 runs on Node 1 and reads its data from Node 1’s own drives. Its second copies are spread over the other nodes, not kept together on one.' },
      { at: 3.5, label: 'VM2 moves to Node 2', text: 'VM2 live-migrates to Node 2. It keeps running the whole time.' },
      { at: 6.5, label: 'Reads cross the network', text: 'Not all of VM2’s data is on Node 2: only the pieces whose second copy happened to be there are read locally. For the rest, Node 2’s CVM reads over the network from the original node, Node 1.' },
      { at: 10, label: 'Data follows VM2', text: 'As VM2 reads, that data is copied to Node 2. New writes land there right away.' },
      { at: 14, label: 'Reads local again', text: 'VM2 reads locally again. Its data kept two copies the whole time.' },
    ],
    why: 'Keeping a VM’s data on the node where it runs (data locality) keeps reads fast and off the network, even after VMs move for maintenance or balancing.',
    legend: [
      { look: 'local', label: 'Copy on the node where its VM runs' },
      { look: 'copy', label: 'Copy on another node' },
      { look: 'arc-read', label: 'Reads' },
      { look: 'arc-localize', label: 'Data copied to the new node' },
    ],
    duration: 17,
    poster: 11.2,
  },
  maint: {
    id: 'maint',
    label: 'Planned shutdown',
    icon: 'power',
    title: 'Planned shutdown',
    lede: 'Take a node down for maintenance without stopping any VM.',
    steps: [
      { at: 0, label: 'Maintenance starts', text: 'Node 3 needs maintenance, such as a firmware or hypervisor upgrade.' },
      { at: 2.5, label: 'VMs move off Node 3', text: 'Its VMs live-migrate to the other nodes. They keep running: no downtime.' },
      { at: 7, label: 'Node 3 goes offline', text: 'Node 3’s CVM shuts down. Data with a copy on Node 3 is read from its other copy.' },
      { at: 11, label: 'Node 3 returns', text: 'Node 3 comes back and catches up on changes made while it was away.' },
      { at: 14.5, label: 'VMs move back', text: 'Its VMs move back, and every piece of data has two copies again.' },
    ],
    why: 'Upgrades and hardware fixes do not need VM downtime. Life Cycle Manager (LCM) runs this sequence for each node in turn.',
    legend: [
      { look: 'copy', label: 'Copy of a piece of data' },
      { look: 'planned', label: 'Only one copy online' },
      { look: 'off', label: 'Offline while in maintenance' },
      { look: 'new', label: 'Copy catching up' },
    ],
    duration: 19,
    poster: 8.5,
  },
  failover: {
    id: 'failover',
    label: 'VM failover',
    icon: 'zap',
    title: 'VM failover',
    lede: 'A node loses power. Its VMs restart on other nodes and the cluster heals itself.',
    steps: [
      { at: 0, label: 'Cluster healthy', text: 'A healthy cluster: every piece of data has two copies, on different nodes.' },
      { at: 2, label: 'Node 2 fails', text: 'Node 2 loses power. Its 4 VMs stop and the copies on its drives go offline.' },
      { at: 5.5, label: 'VMs restart', text: 'High availability (HA) automatically restarts those VMs on other nodes with free memory, once the host is declared failed (about 60 s); the rest is each guest OS booting.' },
      { at: 10, label: 'Copies re-created', text: 'At the same time, Nodes 1, 3 and 4 all re-create the missing copies, in parallel: each sends copies it holds and takes in new ones, so no single node does the rebuild.' },
      { at: 15.5, label: 'Fully protected', text: 'Every piece of data has two copies again, without anyone stepping in.' },
    ],
    why: 'Recovery is automatic. HA restarts the VMs automatically once the host is declared failed (about 60 s), and full protection returns on its own, before anyone repairs the failed node.',
    legend: [
      { look: 'copy', label: 'Copy of a piece of data' },
      { look: 'single', label: 'Only one copy online' },
      { look: 'off', label: 'Offline copy' },
      { look: 'new', label: 'Copy being re-created' },
    ],
    duration: 19,
    poster: 15.5,
  },
  drive: {
    id: 'drive',
    label: 'Drive failure',
    icon: 'disk',
    title: 'Drive failure',
    lede: 'A drive dies. Every node helps rebuild its data from the other copies.',
    steps: [
      { at: 0, label: 'Cluster healthy', text: 'A healthy cluster: every piece of data has two copies, on different nodes.' },
      { at: 2, label: 'A drive fails', text: 'Drive 2 in Node 1 fails. The copies it held are gone.' },
      { at: 3.6, label: 'VMs keep running', text: 'Each of those pieces still has its other copy on another node, so VMs keep running.' },
      { at: 5.5, label: 'Copies re-created', text: 'All four nodes take part, Node 1 included: each re-creates missing copies from the surviving ones, in parallel.' },
      { at: 11, label: 'Fully protected', text: 'Two copies of everything again. Replace the drive whenever it suits you.' },
    ],
    why: 'Rebuild work is shared by every node instead of funneled into one spare drive, so no single drive or node becomes the bottleneck.',
    legend: [
      { look: 'copy', label: 'Copy of a piece of data' },
      { look: 'single', label: 'Only one copy online' },
      { look: 'lost', label: 'Copy lost with the drive' },
      { look: 'new', label: 'Copy being re-created' },
    ],
    duration: 15,
    poster: 8,
  },
  cvm: {
    id: 'cvm',
    label: 'CVM fails',
    icon: 'server',
    title: 'CVM failure',
    lede: 'A Controller VM stops but its host does not. The host’s storage I/O is redirected to another node’s CVM and the VMs keep running.',
    steps: [
      { at: 0, label: 'Cluster healthy', text: 'A healthy cluster: each host sends its VMs’ storage I/O to the CVM on its own node.' },
      { at: 2, label: 'Node 2’s CVM fails', text: 'The CVM on Node 2 stops. The host and its 4 VMs keep running. The copies on Node 2’s drives go offline with their CVM.' },
      { at: 5, label: 'I/O is redirected', text: 'On AHV, iSCSI redirection sends the host’s I/O to another CVM. Here Node 3’s CVM serves Node 2’s VMs over the network, with some extra latency.' },
      { at: 10, label: 'VMs keep running', text: 'No VM restarts and nobody steps in. Every piece of data is still readable from its other copy.' },
      { at: 13.5, label: 'CVM returns', text: 'When Node 2’s CVM is healthy again, the host’s storage sessions move back to it.' },
    ],
    why: 'Losing a Controller VM is not losing a host: the VMs on it keep running, and their storage requests are answered by a CVM elsewhere in the cluster.',
    legend: [
      { look: 'copy', label: 'Copy of a piece of data' },
      { look: 'single', label: 'Only one copy online' },
      { look: 'off', label: 'Offline copy' },
      { look: 'arc-redirect', label: 'Host I/O redirected to another CVM' },
    ],
    duration: 17,
    poster: 11,
  },
};

export const ORDER: ScenarioId[] = ['place', 'migrate', 'maint', 'failover', 'drive', 'cvm'];

export function frameAt(id: ScenarioId, t: number): Frame {
  switch (id) {
    case 'place':
      return placeFrame(t);
    case 'migrate':
      return migrateFrame(t);
    case 'maint':
      return maintFrame(t);
    case 'failover':
      return failoverFrame(t);
    case 'drive':
      return driveFrame(t);
    case 'cvm':
      return cvmFrame(t);
  }
}
