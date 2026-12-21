// Data in motion, drawn one way everywhere (decision 79): a solid line that draws itself along its
// route behind a small block and stays until its step ends (Trail, Fly), a pale pipe with capsules
// moving through it for traffic that never stops (Stream), and a part that cracks in two when it
// fails (Snap). Everything is a function of the clock's time, so it scrubs, pauses and exports.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useId } from 'preact/hooks';
import type { Clock, Step } from './clock';
import { FLOW_SPEED, ease, flowDots, prog } from './show';

export type Pt = readonly [number, number];
export type TrailTone = 'flow' | 'alt' | 'ok' | 'warn' | 'bad' | 'ink';

/** Line thickness, in diagram units: about 7 px on a 1000-unit picture as wide as the stage. */
export const TRAIL_W = 8;
const CORNER = 9;
/** How long a finished line takes to fade, in sim seconds. */
export const FADE = 0.5;

/** The animation clock, so a line knows when its step ends. Show provides it. */
export const SimClock = createContext<Clock | undefined>(undefined);

/** When the step that contains time `t` ends (the loop's end for the last one). */
export function stepEnd(steps: readonly Step[] | undefined, t: number, duration = Infinity): number {
  return steps?.find((s) => s.at > t + 1e-6)?.at ?? duration;
}

/** A polyline with its corners rounded, as points. */
export function rounded(p: readonly Pt[], r = CORNER): Pt[] {
  const out: Pt[] = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (!la || !lc) continue;
    const k = Math.min(r, la / 2, lc / 2);
    const s = [b[0] + ((a[0] - b[0]) / la) * k, b[1] + ((a[1] - b[1]) / la) * k];
    const e = [b[0] + ((c[0] - b[0]) / lc) * k, b[1] + ((c[1] - b[1]) / lc) * k];
    for (let j = 0; j <= 6; j++) {
      const q = j / 6;
      const u = 1 - q;
      out.push([u * u * s[0] + 2 * u * q * b[0] + q * q * e[0], u * u * s[1] + 2 * u * q * b[1] + q * q * e[1]]);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** A route: its length, the point `d` units along it, and the SVG path between two distances. */
export function route(path: readonly Pt[], r?: number) {
  const p = rounded(path, r);
  const sum = [0];
  for (let i = 1; i < p.length; i++) sum.push(sum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const len = sum[sum.length - 1];
  const at = (d: number): Pt => {
    const x = Math.max(0, Math.min(len, d));
    let i = 1;
    while (i < p.length - 1 && sum[i] < x) i++;
    const seg = sum[i] - sum[i - 1];
    const q = seg ? (x - sum[i - 1]) / seg : 0;
    return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * q, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * q];
  };
  const cut = (from: number, to: number) => {
    const mid = p.filter((_, i) => sum[i] > from && sum[i] < to);
    return `M${[at(from), ...mid, at(to)].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
  };
  return { len, at, cut };
}

interface LineProps {
  path: readonly Pt[];
  tone?: TrailTone;
  w?: number;
  o?: number;
}

/** A line drawn `p` (0 to 1) of the way along its route, led by a small block that can carry a label. */
export function Trail({ path, p, tone = 'flow', w = TRAIL_W, o = 1, label, head = true }: LineProps & { p: number; label?: string | number; /** false when the thing that moves is drawn by the caller */ head?: boolean }) {
  if (p <= 0 || o <= 0) return null;
  const g = route(path);
  const end = g.len - w / 2; // the round caps stop at the ends of the route, not past them
  const d = Math.min(end, g.len * p);
  const [x, y] = g.at(g.len * p);
  const bw = label === undefined ? w + 6 : Math.max(20, String(label).length * 7 + 10);
  const bh = label === undefined ? w + 6 : 16;
  return (
    <g class={`tr ${tone}`} style={{ opacity: o }} aria-hidden="true">
      {p < 1 && <path class="tr-route" d={g.cut(w / 2, end)} />}
      {d > w / 2 && <path class="tr-line" stroke-width={w} d={g.cut(w / 2, d)} />}
      {head && p < 1 && <rect class="tr-head" x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={4} />}
      {head && p < 1 && label !== undefined && (
        <text class="tr-t d-fine" x={x} y={y + 4} text-anchor="middle">
          {label}
        </text>
      )}
    </g>
  );
}

const BOUNCE = 0.65; // seconds a refused line takes to spring back

/** How much of its route a refused line still covers, `age` seconds after it hit the wall at the end: it springs back, but always leaves a piece to see. */
export function bounced(path: readonly Pt[], age: number): number {
  const { len } = route(path);
  if (!len) return 1;
  const back = Math.min(90, len * 0.72, Math.max(0, len - 16));
  return 1 - (back / len) * (1 - Math.pow(1 - prog(age, 0, BOUNCE), 3));
}

/** What refuses a line: a short wall across the end of its route. */
export function Wall({ path, o = 1 }: { path: readonly Pt[]; o?: number }) {
  const { len, at } = route(path);
  const [x, y] = at(len);
  const [px, py] = at(len - 4);
  const d = Math.hypot(x - px, y - py) || 1;
  const [nx, ny] = [((y - py) / d) * 13, ((x - px) / d) * 13];
  return (
    <g class="tr ink" style={{ opacity: o }} aria-hidden="true">
      <path class="tr-line" stroke-width={5} d={`M${x - nx} ${y + ny}L${x + nx} ${y - ny}`} />
    </g>
  );
}

/** A Trail that leaves at `a`, arrives at `b` and stays until `end`: by default, the end of the step it arrives in. A `refused` one hits a wall there and bounces back. */
export function Fly({ t, a, b, end, refused, ...line }: Omit<Parameters<typeof Trail>[0], 'p'> & { t: number; a: number; b: number; end?: number; refused?: boolean }) {
  const clock = useContext(SimClock);
  if (t < a) return null;
  const until = Math.max(b, end ?? stepEnd(clock?.steps, b - 1e-3, clock?.duration));
  const o = (line.o ?? 1) * (1 - prog(t, until, until + FADE));
  const p = t >= b ? (refused ? bounced(line.path, t - b) : 1) : Math.max(1e-3, ease(prog(t, a, b)));
  return (
    <>
      <Trail {...line} p={p} o={o} head={line.head !== false && !(refused && t >= b)} />
      {refused && o > 0 && <Wall path={line.path} o={o} />}
    </>
  );
}

/** A request and its answer on one route: the answer draws back over the request's line, then both fade. */
export function Trip({ t, at, travel, work, path, w, end }: { t: number; at: number; /** seconds each way */ travel: number; /** seconds between the two */ work: number; path: readonly Pt[]; w?: number; /** when the lines fade; left out, soon after the answer is home */ end?: number }) {
  const back = at + travel + work;
  const home = back + travel;
  const until = end ?? home + 0.4;
  return (
    <>
      <Fly t={t} a={at} b={at + travel} end={Math.min(home, until)} path={path} w={w} />
      <Fly t={t} a={back} b={home} end={until} path={path.slice().reverse()} tone="ok" w={w} />
    </>
  );
}

/** Where a link is cut: a short bar across it. */
export function Stop({ x, y, flat }: { x: number; y: number; /** the line arrives from above or below */ flat?: boolean }) {
  const [dx, dy] = flat ? [11, 0] : [0, 11];
  return (
    <g class="tr bad" aria-hidden="true">
      <path class="tr-line" stroke-width={5} d={`M${x - dx} ${y - dy}L${x + dx} ${y + dy}`} />
    </g>
  );
}

const CAPSULE = 22;

/** One of many requests on a busy route: a capsule `f` (0 to 1) of the way along. Only the capsule is drawn, so each can be counted. */
export function Capsule({ path, f, tone = 'flow', w = TRAIL_W, o = 1 }: LineProps & { f: number }) {
  const g = route(path);
  const head = f * (g.len + CAPSULE);
  const [from, to] = [Math.max(w / 2, head - CAPSULE), Math.min(g.len - w / 2, head)];
  return to > from && o > 0 ? (
    <g class={`tr ${tone}`} style={{ opacity: o }} aria-hidden="true">
      <path class="tr-line" stroke-width={w} d={g.cut(from, to)} />
    </g>
  ) : null;
}

/** Traffic that keeps flowing: a pale pipe with solid capsules moving through it at the shared calm speed. */
export function Stream({ path, t, tone = 'flow', w = TRAIL_W, o = 1, n }: LineProps & { t: number; n?: number }) {
  if (o <= 0) return null;
  const g = route(path);
  const a = w / 2;
  const b = g.len - w / 2;
  return (
    <g class={`tr ${tone}`} style={{ opacity: o }} aria-hidden="true">
      <path class="tr-pipe" stroke-width={w} d={g.cut(a, b)} />
      {flowDots(t, g.len + CAPSULE, n, FLOW_SPEED).map((f, k) => {
        const head = f * (g.len + CAPSULE);
        const from = Math.max(a, head - CAPSULE);
        const to = Math.min(b, head);
        return to > from && <path key={k} class="tr-line" stroke-width={w} d={g.cut(from, to)} />;
      })}
    </g>
  );
}

/** How much larger a block is drawn `age` seconds after it lands: a small spring that settles. */
export const landed = (age: number) => (age < 0 ? 1 : 1 + 0.2 * Math.exp(-5 * age) * Math.cos(9 * age));

/** The transform that gives something centered at x, y that small spring when it appears in a new place. */
export const landing = (x: number, y: number, age: number | undefined) => (age !== undefined && age >= 0 && age < 1.5 ? `translate(${x} ${y}) scale(${landed(age).toFixed(3)}) translate(${-x} ${-y})` : undefined);

/**
 * Something that cracks in two, `age` seconds after it failed (left out: already broken). Pair it with a label that says so.
 * `whole` is for a node or a site: what is in it keeps its own colors. A node drawn in several layers gets one Snap per
 * layer with the same box, and they break as one piece.
 */
export function Snap({ x, y, w, h, age = 1, whole, children }: { x: number; y: number; w: number; h: number; age?: number; whole?: boolean; children: ComponentChildren }) {
  const id = useId();
  if (age <= 0) return <>{children}</>;
  const p = 1 - Math.pow(1 - prog(age, 0, 0.35), 3);
  const k = Math.min(1, Math.max(w, h) / 60); // smaller parts move less
  const r = p * Math.min(1, 110 / Math.max(w, h)); // and larger ones tilt less, so they stay in their place
  const open = (p * 5 * 180) / (Math.PI * h); // a whole node comes open at the top by about 5 units to each side
  // Wide parts crack from top to bottom, tall ones from side to side.
  const tall = h > w * 1.4;
  const zig = [[0.63, -3], [0.55, 0.3], [0.66, 0.62], [0.57, 3]];
  const cut = zig.map(([a, b], i) => {
    const along = i === 0 || i === 3 ? (b > 0 ? (tall ? w : h) + b : b) : b * (tall ? w : h);
    return tall ? `${x + along} ${y + h * a}` : `${x + w * a} ${y + along}`;
  });
  const side = (first: boolean) =>
    tall
      ? `M${x - 3} ${first ? y - 3 : y + h + 3}L${cut.join('L')}L${x + w + 3} ${first ? y - 3 : y + h + 3}z`
      : `M${first ? x - 3 : x + w + 3} ${y - 3}L${cut.join('L')}L${first ? x - 3 : x + w + 3} ${y + h + 3}z`;
  const halves = tall
    ? [`translate(0 ${-2 * p * k}) rotate(${-3 * r} ${x} ${y})`, `translate(0 ${3 * p * k}) rotate(${4 * r} ${x} ${y + h})`]
    : whole
      ? [`translate(${-1.5 * p} 0) rotate(${-open} ${x + w * 0.6} ${y + h})`, `translate(${1.5 * p} 0) rotate(${open} ${x + w * 0.6} ${y + h})`]
      : [`translate(${-3 * p * k} ${p}) rotate(${4 * r} ${x} ${y + h})`, `translate(${5 * p * k} ${p}) rotate(${-5 * r} ${x + w} ${y + h})`];
  return (
    <g class={whole ? undefined : 'snapped'}>
      <clipPath id={`${id}a`}>
        <path d={side(true)} />
      </clipPath>
      <clipPath id={`${id}b`}>
        <path d={side(false)} />
      </clipPath>
      <g transform={halves[0]}>
        <g clip-path={`url(#${id}a)`}>{children}</g>
      </g>
      <g transform={halves[1]}>
        <g clip-path={`url(#${id}b)`}>{children}</g>
      </g>
    </g>
  );
}
