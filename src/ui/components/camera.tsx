// A camera for busy pictures: it eases from one framing to the next so a viewer looks at the part the
// caption is about. Like everything drawn here it is a function of the clock's time alone, so it scrubs,
// pauses and exports with the picture.
import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { prefersReducedMotion, rateAt, type Step } from './clock';
import { prog } from './show';
import { SimClock, route, type Pt } from './trail';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** From time `at` the picture is about `box` (all of it when left out), which may move with the clock. */
export interface Shot {
  at: number;
  box?: Box | ((t: number) => Box);
  /** Leave what is around the box as it is: for a shot that rides along, whose edges pass over other parts. */
  clear?: boolean;
  /** The part of the step's caption this shot goes with, word for word. */
  say?: string;
}

// The look the owner tuned by eye on the Cluster Lab's node failure.
/** How close it goes: 0 stays on the whole picture, 1 fills the picture with the shot's box. */
const ZOOM = 0.5;
/** Real seconds a move takes. It ends as its shot starts, so the camera is in place when the caption changes. */
const SECS = 1;
/** How far everything outside the box fades, 0 to 1. */
const DIM = 0.7;

/** Starts and stops gently, with no jolt at either end. */
const glide = (x: number) => x * x * x * (x * (6 * x - 15) + 10);
const mix = (a: Box, b: Box, k: number): Box => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k });

/** The part of a `w` by `h` picture that shows `box`: same shape as the picture, never past its edges. */
export function frameOf(box: Box, w: number, h: number, zoom: number): Box {
  const s = Math.max(1, 1 + (Math.min(w / box.w, h / box.h) - 1) * zoom);
  const [vw, vh] = [w / s, h / s];
  const at = (c: number, size: number, max: number) => Math.max(0, Math.min(max - size, c - size / 2));
  return { x: at(box.x + box.w / 2, vw, w), y: at(box.y + box.h / 2, vh, h), w: vw, h: vh };
}

/** What the camera sees at time `t`, the box it is about, and how much the rest fades. */
export function cameraAt(shots: readonly Shot[], t: number, w: number, h: number, zoom: number, rate: (t: number) => number = () => 1): { view: Box; focus: Box; dim: number } {
  const whole: Box = { x: 0, y: 0, w, h };
  let out = { view: whole, focus: whole, dim: 0 };
  shots.forEach((s, i) => {
    const k = i ? glide(prog(t, s.at - SECS * rate(s.at), s.at)) : 1;
    if (!k) return;
    const box = typeof s.box === 'function' ? s.box(t) : s.box;
    const to = box ?? whole;
    out = { view: mix(out.view, frameOf(to, w, h, zoom), k), focus: mix(out.focus, to, k), dim: out.dim + ((box && !s.clear ? DIM : 0) - out.dim) * k };
  });
  return out;
}

/** A box of this size that rides with the front of a line, `p` of the way along it. */
export function ride(path: readonly Pt[], p: number, w: number, h: number): Box {
  const r = route(path);
  const [x, y] = r.at(r.len * p);
  return { x: x - w / 2, y: y - h / 2, w, h };
}

/** A step's caption, in which the part the camera is showing at time `t` stands out. */
export function Caption({ text, shots, t }: { text: string; shots?: readonly Shot[]; t: number }) {
  const say = shots?.filter((s) => s.at <= t + 1e-9).pop()?.say;
  const at = say ? text.indexOf(say) : -1;
  if (!say || at < 0) return <p>{text}</p>;
  return (
    <p>
      <span class="muted">{text.slice(0, at)}</span>
      {say}
      <span class="muted">{text.slice(at + say.length)}</span>
    </p>
  );
}

/** The picture seen through the camera. Goes straight inside the svg; `w` and `h` are its viewBox. Reduced motion keeps the fade and drops the zoom. */
export function Camera({ shots, w, h, children }: { shots: readonly Shot[]; w: number; h: number; children: ComponentChildren }) {
  const clock = useContext(SimClock);
  const rate = (t: number) => rateAt(t, clock?.rate ?? 1, clock?.steps as Step[] | undefined, clock?.duration);
  const { view, focus: f, dim } = cameraAt(shots, clock?.t ?? 0, w, h, prefersReducedMotion() ? 0 : ZOOM, rate);
  const s = w / view.w;
  const far = 2000; // past any edge the stage shows
  return (
    <g transform={`translate(${-view.x * s} ${-view.y * s}) scale(${s})`}>
      {children}
      {dim > 0.001 && <path class="cam-veil" pointer-events="none" fill-rule="evenodd" opacity={dim} d={`M${-far} ${-far}H${w + far}V${h + far}H${-far}Z M${f.x + 10} ${f.y}h${f.w - 20}a10 10 0 0 1 10 10v${f.h - 20}a10 10 0 0 1 -10 10h${20 - f.w}a10 10 0 0 1 -10 -10v${20 - f.h}a10 10 0 0 1 10 -10z`} />}
    </g>
  );
}
