import { describe, it, expect } from 'vitest';
import { GIF_FPS, MAX_FRAMES, gifFrames, gifName, gifWriter } from '../../src/ui/components/gif';
import { realLength, type Step } from '../../src/ui/components/clock';

const sum = (f: { ms: number }[]) => f.reduce((a, x) => a + x.ms, 0);

describe('GIF frames', () => {
  it('plays one loop at the clock rate and speed, then holds the last frame', () => {
    const f = gifFrames({ duration: 10, rate: 1, hold: 0.6 }, 1);
    expect(f[0]).toEqual({ t: 0, ms: 1000 / GIF_FPS });
    expect(f[f.length - 1]).toEqual({ t: 10, ms: 1000 / GIF_FPS + 600 });
    expect(Math.abs(sum(f) - (10_000 + 600 + 1000 / GIF_FPS))).toBeLessThanOrEqual(1000 / GIF_FPS);
    // Twice the rate or twice the speed: half the frames.
    expect(gifFrames({ duration: 10, rate: 2, hold: 0 }, 1).length).toBe(gifFrames({ duration: 10, rate: 1, hold: 0 }, 2).length);
    // 5 s of loop plus the last frame, give or take one frame of float rounding.
    expect(Math.abs(sum(gifFrames({ duration: 10, rate: 1, hold: 0 }, 2)) - 5050)).toBeLessThanOrEqual(1000 / GIF_FPS);
  });
  it('slows down for a long caption exactly as the clock does', () => {
    const steps: Step[] = [
      { at: 0, read: 6 },
      { at: 2, read: 0 },
    ];
    const f = gifFrames({ duration: 4, rate: 1, hold: 0 }, 1);
    const slow = gifFrames({ duration: 4, rate: 1, hold: 0, steps }, 1);
    expect(slow.length).toBeGreaterThan(f.length);
    expect(sum(slow) / 1000).toBeCloseTo(realLength(1, steps, 4) + 1 / GIF_FPS, 0);
  });
  it('stops counting past the frame limit', () => {
    expect(gifFrames({ duration: 1e6, rate: 1, hold: 0 }, 1).length).toBe(MAX_FRAMES + 2);
  });
});

describe('GIF file names', () => {
  it('names the file for the page and its choices', () => {
    expect(gifName('Cluster & DSF Lab', 'Data placement')).toBe('cluster-dsf-lab-data-placement.gif');
    expect(gifName('Don’t want the full stack?', null, undefined)).toBe('don-t-want-the-full-stack.gif');
    expect(gifName('Café')).toBe('cafe.gif');
    expect(gifName('', '!!')).toBe('animation.gif');
    expect(gifName('x'.repeat(200)).length).toBe(84);
  });
});

describe('GIF writer', () => {
  const W = 8;
  const H = 4;
  const frame = (paint: (i: number) => number[]) => new Uint8Array(Array.from({ length: W * H }, (_, i) => paint(i)).flat());
  const red = frame(() => [255, 0, 0, 255]);
  const dot = frame((i) => (i === 9 ? [0, 0, 255, 255] : [255, 0, 0, 255]));
  // Each frame starts with a graphic control extension (0x21 0xF9 0x04): packed flags at byte 3, delay in hundredths at bytes 4-5.
  const gces = (b: Uint8Array) => {
    const at: number[] = [];
    for (let i = 0; i + 5 < b.length; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4) at.push(i);
    return at;
  };
  const delays = (b: Uint8Array) => gces(b).map((i) => b[i + 4] | (b[i + 5] << 8));

  it('writes a GIF89a that loops', () => {
    const w = gifWriter(W, H);
    w.add(red, 50);
    const b = w.finish();
    expect(new TextDecoder().decode(b.slice(0, 6))).toBe('GIF89a');
    expect(new TextDecoder().decode(b)).toContain('NETSCAPE2.0');
    expect(b[b.length - 1]).toBe(0x3b);
  });
  it('merges unchanged frames into the one before, adding their time', () => {
    const w = gifWriter(W, H);
    w.add(red, 50);
    w.add(red.slice(), 50);
    w.add(red.slice(), 50);
    w.add(dot, 50);
    w.add(dot.slice(), 650);
    expect(delays(w.finish())).toEqual([15, 70]);
  });
  it('makes unchanged pixels transparent and keeps the frame under them', () => {
    const w = gifWriter(W, H);
    w.add(red, 50);
    w.add(dot, 50);
    const b = w.finish();
    const [first, second] = gces(b);
    // Packed flags: disposal 1 (leave in place), and the transparency flag on the second frame only.
    expect(b[first + 3]).toBe(1 << 2);
    expect(b[second + 3]).toBe((1 << 2) | 1);
  });
  it('keeps the common colors exact when a frame has too many to fit', () => {
    const n = 40;
    // Two flat fills one shade apart, and 800 colors used once.
    const px = Array.from({ length: n * n }, (_, i) => (i < 400 ? [241, 243, 245, 255] : i < 800 ? [242, 243, 245, 255] : [i & 255, i >> 8, 99, 255]));
    const w = gifWriter(n, n);
    w.add(new Uint8Array(px.flat()), 50);
    const b = [...w.finish().slice(0, 13 + 768)].join();
    expect(b).toContain('241,243,245');
    expect(b).toContain('242,243,245');
  });
  it('refuses a frame of the wrong size', () => {
    expect(() => gifWriter(W, H).add(new Uint8Array(4), 50)).toThrow(/expected/);
  });
});
