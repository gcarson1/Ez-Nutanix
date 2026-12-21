import { describe, expect, it } from 'vitest';
import { bounced, route, stepEnd, type Pt } from '../../src/ui/components/trail';
import { BAND, laneAt, laneW, lanes } from '../../src/ui/modules/cluster-lab/story';

const elbow: Pt[] = [[0, 0], [100, 0], [100, 50]];

describe('trail', () => {
  it('starts and ends on the ends of the route, and stays between them past either end', () => {
    const g = route(elbow);
    expect(g.at(-5)).toEqual([0, 0]);
    expect(g.at(g.len + 5)).toEqual([100, 50]);
    expect(g.len).toBeLessThan(150); // the corner is rounded
    expect(g.len).toBeGreaterThan(140);
  });

  it('draws routes whose points repeat without NaN', () => {
    const g = route([[0, 0], [0, 0], [0, 0], [40, 0]]);
    expect(g.cut(0, g.len)).not.toContain('NaN');
    expect(route([[7, 7], [7, 7]]).at(0)).toEqual([7, 7]);
  });

  it('keeps a line until the next step, or the end of the loop in the last one', () => {
    const steps = [0, 4, 9].map((at) => ({ at, read: 0 }));
    expect(stepEnd(steps, 3.9, 12)).toBe(4);
    expect(stepEnd(steps, 4, 12)).toBe(9);
    expect(stepEnd(steps, 10, 12)).toBe(12);
  });

  it('bounces a refused line back from the wall, and leaves a piece to see however short the route is', () => {
    expect(bounced(elbow, 0)).toBe(1);
    expect(bounced(elbow, 0.2)).toBeLessThan(1);
    for (const len of [10, 20, 38, 400]) {
      const left = bounced([[0, 0], [len, 0]], 5) * len;
      expect(left).toBeGreaterThanOrEqual(Math.min(len, 16) - 1e-9);
      expect(left).toBeLessThanOrEqual(len);
    }
    expect(bounced([[7, 7], [7, 7]], 1)).toBe(1);
  });

  it('gives every copy of a busy rebuild a lane of its own that does not touch the next', () => {
    const list = lanes(Array.from({ length: 24 }, (_, i) => ({ start: 24 - i, end: 30 })), 30);
    const ys = list.map((c) => laneAt(c.lane));
    expect(list[0].start).toBe(1); // in the order they leave
    expect(Math.max(...ys)).toBeLessThanOrEqual(BAND);
    ys.slice(1).forEach((y, i) => expect(y - ys[i]).toBeGreaterThan(laneW(list[i].lane, 8)));
    expect(laneAt({ i: 0, n: 1 })).toBe(0);
    expect(laneW({ i: 0, n: 1 }, 8)).toBe(8);
  });
});
