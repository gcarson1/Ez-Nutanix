// Where the camera looks during each failure: what fails, then along with the first VM to restart and
// the first copy to be re-created, each time pulling back to show that the rest do the same.
import { ride, type Box, type Shot } from '../../components/camera';
import { ease, flight, prog } from '../cluster-lab/story';
import { BOTTOM, CARD_Y, DISK_Y, H, NW, W, arcPath, movePath, nodeX } from './GauntletDiagram';
import { G_NODES, TIMING, defFor, frameAt, plan, victim, type Copies, type GId } from './scenarios';

const PAD = 6;
const DRIVES_Y = CARD_Y + DISK_Y - 4; // VMs end above it, drives start under it
/** From the first of these nodes to the last: whole cards, or part of their height. */
function nodes(list: number[], y0 = CARD_Y - PAD, y1 = BOTTOM + PAD): Box {
  const [a, b] = [Math.min(...list), Math.max(...list)];
  return { x: nodeX(a) - PAD, y: y0, w: nodeX(b) + NW - nodeX(a) + PAD * 2, h: y1 - y0 };
}
const VMS: Box = { x: 0, y: 0, w: W, h: DRIVES_Y };
const DRIVES = nodes([0, G_NODES - 1], DRIVES_Y);
const COPIES: Box = { x: 0, y: DRIVES_Y, w: W, h: H - DRIVES_Y };

const RIDE = [360, 360 * (H / W)] as const;
const AFTER = 0.5; // seconds from landing to the next shot

export function shotsFor(id: GId, copies: Copies = 2): Shot[] {
  const steps = defFor(id, copies).steps;
  const [, fails, third, fourth, last] = steps.map((s) => s.at);
  const whole = (at: number): Shot => ({ at });
  const v = victim();

  if (id === 'cvm') {
    const peers = frameAt(id, copies, third).arcs.flatMap((a) => (a.to.k === 'cvm' ? [a.to.node] : []));
    return [
      whole(0),
      { at: fails, box: nodes([v]) },
      { at: third, box: nodes([v, ...peers], 0, DRIVES_Y), say: 'Their storage I/O goes over the network to CVMs on other nodes, with a little extra latency.' },
      { at: 8, box: nodes([v]), say: 'Copies on its drives are offline meanwhile.' },
      { at: fourth, box: nodes([v]) },
      whole(last),
    ];
  }

  const p = plan(id, copies);
  const tm = TIMING[id];
  /** Ride with the first VM, then show them all. */
  const vms = (at: number, say?: string, then = say): Shot[] => {
    const { a, b } = flight(0, 0, tm.fly, p.restarts.length);
    const path = movePath(frameAt(id, copies, a).moves[0]);
    return [
      { at, box: (t) => ride(path, ease(prog(t, a, b)), ...RIDE), clear: true, say },
      { at: b + AFTER, box: VMS, say: then },
    ];
  };
  /** Ride with the first copy, then show them all. */
  const rebuild = (at: number, say: string, then: string): Shot[] => {
    const { start, end } = p.rebuilds[0];
    const path = arcPath(frameAt(id, copies, start).arcs[0]);
    return [
      { at, box: (t) => ride(path, ease(prog(t, start, end)), ...RIDE), clear: true, say },
      { at: end + AFTER, box: COPIES, say: then },
    ];
  };

  switch (id) {
    case 'disk':
      return [
        whole(0),
        { at: fails, box: nodes([v]), say: steps[1].text.split('. ')[0] + '.' },
        { at: 3.4, box: DRIVES, say: 'The copies on it are gone, but each of those pieces still has a copy on another node.' },
        ...rebuild(third, 'Every node helps re-create the missing copies from the surviving ones.', 'Every node helps re-create the missing copies from the surviving ones.'),
        whole(fourth),
      ];
    case 'node':
      return [
        whole(0),
        { at: fails, box: nodes([v]) },
        ...vms(third, 'High availability (HA) automatically restarts those VMs on other nodes with free memory,', 'once the host is declared failed (about 60 s); the rest is each guest OS booting.'),
        ...rebuild(fourth, 'Every surviving node re-creates some of the missing copies,', 'all at the same time.'),
        whole(last),
      ];
    case 'block':
      return [
        whole(0),
        { at: fails, box: nodes(p.downNodes) },
        ...vms(third),
        ...rebuild(fourth, 'Every piece still had a copy in another block,', 'so the other blocks re-create the missing copies.'),
        whole(last),
      ];
    case 'double': {
      const restart = 'HA restarts the VMs on other nodes';
      return [
        whole(0),
        // The two nodes are apart, so nothing fades: that would light up the healthy ones between them.
        { at: fails, box: nodes(p.downNodes), clear: true },
        copies === 2 ? { at: third, box: nodes(p.downNodes), clear: true } : { at: third, box: DRIVES },
        ...vms(fourth, restart),
        ...(copies === 2
          ? rebuild(tm.rebuild[0], 'Pieces that still have a copy are re-created;', 'the unavailable ones have nothing to copy from.')
          : // no room for a pull-back of its own before the last step, which pulls back anyway
            rebuild(tm.rebuild[0], 'every surviving node re-creates the missing copies.', 'every surviving node re-creates the missing copies.').slice(0, 1)),
        whole(last),
      ];
    }
    case 'full':
      return [
        whole(0),
        { at: fails, box: nodes([v]) },
        ...vms(third),
        ...rebuild(fourth, 'The other nodes start re-creating copies,', 'but their drives fill up before every copy is back.'),
        whole(last),
      ];
  }
}
