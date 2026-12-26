// Every camera tour: it moves forward in time, what it highlights is in the caption on screen then,
// it never loses the picture, and it prints (and opens, with reduced motion) on the whole picture.
import { describe, it, expect } from 'vitest';
import { cameraAt, frameOf, type Shot } from '../../src/ui/components/camera';
import { HA_RESTART_SEC, lcmStateAt } from '../../src/engine/lcm';
import * as lcm from '../../src/ui/modules/lcm';
import { BOND_ORDER } from '../../src/engine/ahvnet';
import { phaseAt } from '../../src/ui/components/show';
import * as net from '../../src/ui/modules/network';
import { readSequence, writeSequence, type DpStep } from '../../src/engine/datapath';
import * as dp from '../../src/ui/modules/datapath';
import * as hci from '../../src/ui/modules/hci';
import * as central from '../../src/ui/modules/central';
import * as cloud from '../../src/ui/modules/cloud';
import { EVENTS, SIZES, applies } from '../../src/ui/modules/edge/data';
import * as edge from '../../src/ui/modules/edge';
import * as sto from '../../src/ui/modules/storage/overview';
import * as nkp from '../../src/ui/modules/nkp';
import * as ai from '../../src/ui/modules/ai/overview';
import * as gw from '../../src/ui/modules/ai/gateway';
import * as esxi from '../../src/ui/modules/partial/esxi';
import * as ops from '../../src/ui/modules/ncm/ops';
import * as ncmFront from '../../src/ui/modules/ncm/front';
import * as ncmOrder from '../../src/ui/modules/ncm/order';
import * as ncmCost from '../../src/ui/modules/ncm/cost';
import * as ncmFence from '../../src/ui/modules/ncm/fence';
import { H as NH, W as NW, type tell } from '../../src/ui/modules/ncm/parts';
import * as tier from '../../src/ui/modules/datalens/tiering';
import * as ec from '../../src/ui/modules/capacity/ec';
import * as dom from '../../src/ui/modules/capacity/domains';
import { planStrip } from '../../src/engine/stripspread';
import { planDomains } from '../../src/engine/domainspread';
import { paced, rateAt, realLength, stepsFrom, type Step } from '../../src/ui/components/clock';
import * as dr from '../../src/ui/modules/dr';
import { buildScene, type DrEvent, type Tier } from '../../src/engine/dr';
import { IDS, defFor } from '../../src/ui/modules/failures/scenarios';
import { H as GH, W as GW } from '../../src/ui/modules/failures/GauntletDiagram';
import { shotsFor as failShots } from '../../src/ui/modules/failures/shots';
import { SCENARIOS, ORDER, stepAt } from '../../src/ui/modules/cluster-lab/scenarios';
import { shotsFor as labShots } from '../../src/ui/modules/cluster-lab/shots';

interface Tour {
  name: string;
  shots: readonly Shot[];
  /** The caption on screen at time `t`. */
  text: (t: number) => string;
  w: number;
  h: number;
  /** The times that must show the whole picture. */
  poster: number;
  end: number;
  /** Clock units per real second at full speed, the steps the clock slows for, and where it loops: what the page plays at. */
  rate?: number;
  steps: readonly Step[];
  duration?: number;
}

/** Real seconds the camera stays put on a shot, at least. */
const MIN_REST = 0.75;

/** A Cloud Manager story as a tour. */
const ncmTour = (name: string, s: ReturnType<typeof tell>, end: number, poster = end - 0.5): Tour => ({ name: `Cloud Manager: ${name}`, shots: s.shots, text: (t) => s.steps[phaseAt(s.starts, t)].text, w: NW, h: NH, poster, end, steps: paced(s.starts, s.steps.map((c) => [c.k, c.text])) });

const TOURS: Tour[] = [
  ncmTour('overview', { steps: ncmFront.STEPS, starts: ncmFront.S, shots: ncmFront.SHOTS }, ncmFront.END),
  ...ncmOrder.SIZES.map((v) => ncmTour(`Self-Service, ${v}`, ncmOrder.storyOf(v), ncmOrder.END)),
  ...Array.from({ length: ncmCost.IDLE + 1 }, (_, n) => ncmTour(`Cost, ${n} idle VMs removed`, ncmCost.storyOf(n), ncmCost.END)),
  ...ncmFence.MODES.map((v) => ncmTour(`Security, ${v}`, ncmFence.storyOf(v), ncmFence.END)),
  ...ORDER.map((id) => ({ name: `cluster lab: ${id}`, shots: labShots(id), text: (t: number) => SCENARIOS[id].steps[stepAt(SCENARIOS[id], t)].text, w: 1000, h: 396, poster: SCENARIOS[id].poster, end: SCENARIOS[id].duration, steps: paced(SCENARIOS[id].steps.map((s) => s.at), SCENARIOS[id].steps.map((s) => [s.label, s.text])) })),
  ...(['healthy', 'fail'] as const).map((sc) => {
    const { sim } = lcm.simFor(sc);
    const end = sim.end + sim.end / 22;
    const poster = sim.unhealthy ? sim.unhealthy[0] + HA_RESTART_SEC + 600 : end - sim.end / 110;
    return { name: `rolling upgrade: ${sc}`, shots: lcm.shotsFor(sim), text: (t: number) => lcm.caption(sim, lcmStateAt(sim, t)).text, w: lcm.W, h: 340, poster, end, rate: sim.end / 22, steps: stepsFrom(end, (t) => lcm.caption(sim, lcmStateAt(sim, t))) };
  }),
  ...BOND_ORDER.flatMap((bond) =>
    (['none', 'one'] as const).map((fail) => ({
      name: `AHV networking: ${bond}, ${fail} link`,
      shots: net.shotsFor(fail),
      text: (t: number) => net.captionsFor(bond, fail)[phaseAt(net.startsFor(fail), t)].text,
      w: 960,
      h: 380,
      poster: fail === 'one' ? 8.2 : 6.7,
      end: fail === 'one' ? 12 : 7.2,
      steps: paced(net.startsFor(fail), net.captionsFor(bond, fail).map((c) => [c.k, c.text])),
    })),
  ),
  ...Object.entries<DpStep[]>({ 'small write': writeSequence({ rf: 2, kind: 'random', seed: 3 }), 'large write, RF3': writeSequence({ rf: 3, kind: 'sequential', seed: 3 }), read: readSequence({ source: 'local', seed: 3 }) }).map(([name, steps]) => ({
    name: `data path: ${name}`,
    shots: dp.shotsFor(steps),
    text: () => '',
    w: 952,
    h: 372,
    poster: steps.length - 0.001,
    end: steps.length - 0.001,
    rate: 0.6,
    steps: paced(steps.map((_, k) => k), steps.map((s) => [s.title, s.text])),
  })),
  { name: 'legacy vs HCI', shots: hci.SHOTS, text: (t: number) => hci.CAPTIONS[phaseAt(hci.P, t)], w: 890, h: 290, poster: hci.END, end: hci.END, steps: hci.STEPS },
  ...(['pe', 'pc', 'fed'] as const).map((v) => {
    const tl = central.timeline(v);
    return { name: `Central: ${v}`, shots: central.shotsFor(v), text: (t: number) => central.lines(v)[phaseAt(tl.starts, t)].text, w: 960, h: 420, poster: tl.view + 0.5, end: tl.end, steps: paced(tl.starts, central.lines(v).map((l) => [l.k, l.text])) };
  }),
  ...(['dr', 'burst', 'exit'] as const).map((use) => {
    const { phases, end } = cloud.USES[use];
    return { name: `cloud: ${use}`, shots: cloud.shotsFor(use, 'AWS'), text: (t: number) => phases[phaseAt(phases.map((p) => p.at), t)].text('AWS'), w: 960, h: 352, poster: phases[3].at + 1.5, end, steps: cloud.stepsOf(use, 'aws') };
  }),
  ...SIZES.flatMap((size) =>
    EVENTS.filter((e) => applies(size.id, e.id)).map((e) => {
      const tl = edge.timelineOf(size.id, e.id);
      return { name: `edge: ${size.id} node, ${e.id}`, shots: edge.shotsFor(size.id, e.id), text: () => '', w: 960, h: 334, poster: tl.starts[tl.starts.length - 1] + 0.8, end: tl.end, steps: tl.paced };
    }),
  ),
  { name: 'unified storage overview', shots: sto.SHOTS, text: (t: number) => sto.SCENES[phaseAt(sto.S, t)].text, w: 960, h: 424, poster: sto.S[3] + 7.5, end: sto.END, steps: sto.STEPS },
  { name: 'Kubernetes overview', shots: nkp.SHOTS, text: (t: number) => nkp.SCENES[phaseAt(nkp.S, t)].text, w: 960, h: 424, poster: nkp.S[3] + 8.5, end: nkp.END, steps: nkp.STEPS },
  { name: 'Enterprise AI overview', shots: ai.SHOTS, text: (t: number) => ai.STEPS[phaseAt(ai.S, t)].text, w: 960, h: 398, poster: ai.END - 1, end: ai.END, steps: paced(ai.S, ai.STEPS.map((c) => [c.k, c.text])) },
  ...[10, 50, 90].map((n) => ({ name: `Intelligent Operations: ${n} VMs`, shots: ops.shotsFor(n), text: (t: number) => ops.stepsFor(n)[phaseAt(ops.S, t)].text, w: NW, h: NH, poster: ops.END - 0.5, end: ops.END, steps: paced(ops.S, ops.stepsFor(n).map((s) => [s.k, s.text])) })),
  { name: 'Agent Gateway', shots: gw.SHOTS, text: (t: number) => gw.STEPS_TEXT[phaseAt(gw.P, t)].text, w: 960, h: 352, poster: gw.POSTER, end: gw.END, steps: gw.STEPS },
  ...(['stay', 'conv'] as const).map((go) => {
    const { end, text, h, steps } = esxi.tour(go);
    return { name: `ESXi: ${go}`, shots: esxi.shotsFor(go), text, w: 960, h, poster: end, end, steps };
  }),
  { name: 'Data Lens tiering', shots: tier.SHOTS, text: (t: number) => tier.LINES[phaseAt(tier.P, t)].text, w: 960, h: 320, poster: tier.END - 1, end: tier.END, steps: tier.STEPS },
  ...([2, 3] as const).map((rf) => {
    const plan = planStrip(rf);
    const tl = ec.ecTimeline(plan);
    return { name: `erasure coding: RF${rf}`, shots: ec.shotsFor(plan), text: () => '', w: 960, h: 400, poster: tl.done + 0.5, end: tl.end, steps: paced(ec.startsOf(tl), ec.captionsOf(plan, rf).map((c) => [c.k, c.text])) };
  }),
  ...(['node', 'block', 'rack'] as const).map((aw) => {
    const plan = planDomains(aw);
    const tl = dom.domainTimeline(plan);
    return { name: `awareness: ${aw}`, shots: dom.shotsFor(plan), text: () => '', w: 960, h: 360, poster: tl.done + 0.5, end: tl.end, steps: paced(dom.startsOf(tl), dom.captionsOf(plan)[aw].map((c) => [c.k, c.text])) };
  }),
  ...(['async', 'nearsync', 'metro'] as Tier[]).flatMap((tier) =>
    (['planned', 'unplanned'] as DrEvent[]).map((ev) => {
      const s = buildScene(tier, ev);
      return { name: `DR: ${tier}, ${ev}`, shots: dr.shotsFor(s), text: (t: number) => dr.caption(s, [...s.phases].reverse().find((p) => p.t <= t + 1e-9)!.id).text, w: 960, h: 440, poster: s.done + 0.6, end: s.end, steps: paced(s.phases.map((p) => p.t), s.phases.map((p) => [dr.caption(s, p.id).k, dr.caption(s, p.id).text])) };
    }),
  ),
  ...[...IDS.map((id) => [id, 2] as const), ['double', 3] as const].map(([id, copies]) => {
    const def = defFor(id, copies);
    return { name: `gauntlet: ${id} RF${copies}`, shots: failShots(id, copies), text: (t: number) => def.steps.filter((s) => s.at <= t + 1e-9).pop()!.text, w: GW, h: GH, poster: def.duration - 0.5, end: def.duration, steps: paced(def.steps.map((s) => s.at), def.steps.map((s) => [s.label, s.text])) };
  }),
];

describe('camera tours', () => {
  for (const { name, shots, text, w, h, poster, end, rate = 1, steps, duration = end } of TOURS) {
    it(name, () => {
      const speed = (t: number) => rateAt(t, rate, steps, duration);
      // every time the camera moves it arrives and rests before moving again, in real seconds at the page's own pace
      const moves = shots.filter((s, k) => k === 0 || s.box || shots[k - 1].box);
      const rushed = moves.slice(1).flatMap((next, k) => {
        const leave = next.at - speed(next.at);
        const rest = leave >= moves[k].at ? realLength(rate, steps, duration, moves[k].at, leave) : leave - moves[k].at;
        const riding = typeof next.box === 'function'; // a ride keeps the camera moving, so there is nothing to rest on
        return k && !riding && rest < MIN_REST ? [`${moves[k].at.toFixed(1)}→${next.at.toFixed(1)} rests ${rest.toFixed(2)}`] : [];
      });
      expect(rushed).toEqual([]);
      // a highlighted phrase stays on screen long enough to be seen
      const flashed = shots.flatMap((s, k) => {
        if (!s.say) return [];
        const until = shots[k + 1]?.at ?? end;
        let t = s.at;
        while (t < until && text(t).includes(s.say)) t += (end - s.at) / 2000;
        const secs = realLength(rate, steps, duration, s.at, Math.min(t, until));
        return secs < MIN_REST ? [`${s.at.toFixed(1)} "${s.say.slice(0, 30)}" shows ${secs.toFixed(2)} s`] : [];
      });
      expect(flashed).toEqual([]);
      shots.forEach((s, k) => k && expect(s.at).toBeGreaterThan(shots[k - 1].at));
      expect(shots[shots.length - 1].at).toBeLessThan(end);
      for (const { at, say } of shots) if (say) expect(text(at)).toContain(say);
      for (let t = 0; t <= end; t += end / 200) expect(Object.values(cameraAt(shots, t, w, h, 0.5, speed).view).every(Number.isFinite)).toBe(true);
      for (const t of [0, poster]) expect(cameraAt(shots, t, w, h, 0.5, speed)).toMatchObject({ view: { x: 0, y: 0, w, h }, dim: 0 });
    });
  }
});

describe('camera', () => {
  const shots = [{ at: 0 }, { at: 5, box: { x: 400, y: 0, w: 100, h: 100 } }, { at: 9 }];

  it('is in place when its shot starts, and back on the whole picture at the end', () => {
    expect(cameraAt(shots, 3, 1000, 400, 1)).toMatchObject({ view: { x: 0, y: 0, w: 1000, h: 400 }, dim: 0 });
    expect(cameraAt(shots, 5, 1000, 400, 1)).toMatchObject({ view: { x: 325, y: 0, w: 250, h: 100 }, dim: 0.7 });
    expect(cameraAt(shots, 9, 1000, 400, 1)).toMatchObject({ view: { x: 0, y: 0, w: 1000, h: 400 }, dim: 0 });
  });

  it('never looks past the edges of the picture', () => {
    for (const box of [{ x: 0, y: 0, w: 50, h: 50 }, { x: 950, y: 350, w: 50, h: 50 }])
      for (const zoom of [0, 0.5, 1, 1.3]) {
        const v = frameOf(box, 1000, 400, zoom);
        expect(v.x).toBeGreaterThanOrEqual(0);
        expect(v.y).toBeGreaterThanOrEqual(0);
        expect(v.x + v.w).toBeLessThanOrEqual(1000 + 1e-9);
        expect(v.y + v.h).toBeLessThanOrEqual(400 + 1e-9);
      }
  });
});

describe('camera framing', () => {
  const covers = (f: { x: number; w: number }, from: number, to: number) => f.x <= from && f.x + f.w >= to;

  it('rolling upgrade: the whole row is in view while the first node empties, at the real clock speed', () => {
    for (const sc of ['healthy', 'fail'] as const) {
      const { sim } = lcm.simFor(sc);
      const end = sim.end + sim.end / 22;
      const steps = stepsFrom(end, (t) => lcm.caption(sim, lcmStateAt(sim, t)));
      const rate = (t: number) => rateAt(t, sim.end / 22, steps, end);
      const move = sim.segs.find((g) => g.batch === 'ahv' && g.phase === 'evacuate')!;
      const { focus } = cameraAt(lcm.shotsFor(sim), (move.start + move.end) / 2, lcm.W, 340, 0.5, rate);
      expect(covers(focus, 10, lcm.W - 10), sc).toBe(true);
    }
  });

  it('edge: once a fault is shown, both nodes of a two-node site stay in view', () => {
    for (const ev of ['node', 'drive'] as const) {
      const shot = edge.shotsFor('2', ev)[2];
      const first = edge.shotsFor('2', ev)[1];
      expect((shot.box as { w: number }).w, ev).toBeGreaterThan(2 * (first.box as { w: number }).w - 20);
    }
  });
});
