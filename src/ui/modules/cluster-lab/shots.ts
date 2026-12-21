// Where the camera looks in each story: the part that changes, then along with the first VM or copy
// that moves, pulling back to show that the rest do the same. A story's poster (what prints) must
// fall on a shot of the whole cluster.
import { ride, type Box, type Shot } from '../../components/camera';
import type { Pt } from '../../components/trail';
import { BOTTOM, H, NW, TOP, W, arcPath, movePath, nodeX } from './LabDiagram';
import { frameAt, type ScenarioId } from './scenarios';
import type { ArcF, MoveF } from './scenarios';

const PAD = 12;
/** From one node's card to another's: the cards alone, or with the network below them. */
const nodes = (a: number, b = a, y1 = BOTTOM + PAD): Box => ({ x: nodeX(a) - PAD, y: TOP - PAD, w: nodeX(b) + NW - nodeX(a) + PAD * 2, h: y1 - TOP + PAD });
const DRIVES_Y = TOP + 148; // drives start here, under the hypervisor
const VMS_Y = TOP + 104; // and VMs end here, above it
const TOPS: Box = { x: 0, y: 0, w: W, h: VMS_Y + PAD };
const COPIES: Box = { x: 0, y: DRIVES_Y - PAD, w: W, h: H - DRIVES_Y + PAD };
const RIDE = [440, 440 * (H / W)] as const;

/** Rides with the line `pick` finds, between the times it leaves and lands. */
function along<L extends { p: number }>(pick: (t: number) => L, path: (l: L) => Pt[], from: number, to: number) {
  return (t: number): Box => {
    const l = pick(Math.max(from, Math.min(to, t)));
    return ride(path(l), l.p, ...RIDE);
  };
}
const vm = (id: ScenarioId, from: number, to: number) => along<MoveF>((t) => frameAt(id, t).moves![0], movePath, from, to);
const copy = (id: ScenarioId, from: number, to: number, line?: string) => along<ArcF>((t) => frameAt(id, t).arcs.find((a) => !line || a.id === line)!, arcPath, from, to);

export function shotsFor(id: ScenarioId): Shot[] {
  switch (id) {
    case 'place':
      return [
        { at: 0 },
        { at: 1, box: COPIES, say: 'The drives in all four nodes form one storage pool: the Distributed Storage Fabric (DSF).' },
        { at: 3.5, box: nodes(0) },
        { at: 7, box: copy(id, 7.21, 8.79, 'cp'), clear: true, say: 'It sends a second copy to another node.' },
        { at: 9.1, box: nodes(0), say: 'The write is confirmed only after both copies are saved.' },
        { at: 10.5 },
      ];
    case 'migrate':
      return [
        { at: 0 },
        { at: 1, box: nodes(0), say: 'VM2 runs on Node 1 and reads its data from Node 1’s own drives.' },
        { at: 3.5, box: vm(id, 3.81, 5.99), clear: true, say: 'VM2 live-migrates to Node 2.' },
        { at: 6.5, box: nodes(1), say: 'only the pieces whose second copy happened to be there are read locally.' },
        { at: 8, box: nodes(0, 1, H), say: 'For the rest, Node 2’s CVM reads over the network from the original node, Node 1.' },
        { at: 10, say: 'As VM2 reads, that data is copied to Node 2.' },
        { at: 12.5, box: nodes(1), say: 'New writes land there right away.' },
        { at: 14 },
      ];
    case 'maint':
      return [
        { at: 0 },
        { at: 1, box: nodes(2) },
        { at: 2.5, box: vm(id, 2.81, 4.79), clear: true, say: 'Its VMs live-migrate to the other nodes.' },
        { at: 5.2, box: TOPS, say: 'They keep running: no downtime.' },
        { at: 7, box: nodes(2), say: 'Node 3’s CVM shuts down.' },
        { at: 8.4, say: 'Data with a copy on Node 3 is read from its other copy.' },
        { at: 11, box: nodes(2), say: 'Node 3 comes back' },
        { at: 12.4, box: COPIES, say: 'and catches up on changes made while it was away.' },
        { at: 14.5, box: vm(id, 14.81, 16.79), clear: true, say: 'Its VMs move back,' },
        { at: 17, box: TOPS, say: 'and every piece of data has two copies again.' },
        { at: 18.8 },
      ];
    case 'failover':
      return [
        { at: 0 },
        { at: 2, box: nodes(1), say: 'Node 2 loses power. Its 4 VMs stop and the copies on its drives go offline.' },
        { at: 5.5, box: vm(id, 5.81, 7.79), clear: true, say: 'High availability (HA) automatically restarts those VMs on other nodes with free memory,' },
        { at: 8.2, box: TOPS, say: 'once the host is declared failed (about 60 s); the rest is each guest OS booting.' },
        { at: 10, box: copy(id, 10.01, 12.19), clear: true, say: 'At the same time, Nodes 1, 3 and 4 all re-create the missing copies, in parallel:' },
        { at: 12.8, box: COPIES, say: 'each sends copies it holds and takes in new ones, so no single node does the rebuild.' },
        { at: 15.5 },
      ];
    case 'drive':
      return [
        { at: 0 },
        { at: 2, box: nodes(0) },
        { at: 3.6, box: COPIES, say: 'Each of those pieces still has its other copy on another node,' },
        { at: 5.5, box: copy(id, 5.71, 7.4), clear: true, say: 'All four nodes take part, Node 1 included:' },
        { at: 7.5, say: 'each re-creates missing copies from the surviving ones, in parallel.' },
        { at: 11 },
      ];
    case 'cvm':
      return [
        { at: 0 },
        { at: 2, box: nodes(1), say: 'The CVM on Node 2 stops.' },
        { at: 3.6, box: nodes(1), say: 'The copies on Node 2’s drives go offline with their CVM.' },
        { at: 5, box: nodes(1, 2, H), say: 'Here Node 3’s CVM serves Node 2’s VMs over the network, with some extra latency.' },
        { at: 10, say: 'Every piece of data is still readable from its other copy.' },
        { at: 13.5, box: nodes(1) },
        { at: 15.5 },
      ];
  }
}
