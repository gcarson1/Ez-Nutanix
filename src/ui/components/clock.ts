// Animation clock: plays on its own and loops, with pause, scrub and a playback speed that
// every animation shares (0.25x to 2x, as on YouTube). There are no step or reset buttons;
// scrubbing pauses, Play resumes from where the scrubber is. The arrow keys scrub too: Left
// and Right move a fortieth of the loop, and with Shift they jump to the previous or next step.
// With prefers-reduced-motion the clock starts paused and moves only when scrubbed or
// played. Space toggles whichever clock registered last. The clock never stops between
// steps: a step whose caption needs longer to read than the step lasts plays slower instead,
// at least `SECS_PER_WORD` real seconds per word, easing into and out of the slower speed.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

/** What the presenter window shows of the animation on screen. */
export type ClockInfo = { playing: boolean; index?: number; count?: number; label?: string };
type Handler = { toggle: () => void; nudge: (dir: -1 | 1, toStep: boolean) => void; info: () => ClockInfo };
const stack: Handler[] = [];

/** Keyboard control of whichever clock registered last. False when no animation is on screen. */
export function simKey(action: 'toggle' | 'back' | 'forward', toStep = false): boolean {
  const h = stack[stack.length - 1];
  if (!h) return false;
  if (action === 'toggle') h.toggle();
  else h.nudge(action === 'forward' ? 1 : -1, toStep);
  return true;
}

/** The state of whichever clock registered last, for the presenter window. */
export function clockInfo(): ClockInfo | undefined {
  return stack[stack.length - 1]?.info();
}

/** Share of the loop one arrow-key press moves. */
export const NUDGE = 1 / 40;

/** Playback speeds offered next to play/pause, as on YouTube. */
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const SPEED_KEY = 'nax-speed';
let speed = (() => {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    return (SPEEDS as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
})();
const speedListeners = new Set<(s: number) => void>();

export function getSpeed(): number {
  return speed;
}

/** Set the shared playback speed; every playing clock picks it up on its next frame. */
export function setSpeed(s: number) {
  if (!(SPEEDS as readonly number[]).includes(s)) return;
  speed = s;
  try {
    localStorage.setItem(SPEED_KEY, String(s));
  } catch {
    /* storage unavailable */
  }
  speedListeners.forEach((f) => f(s));
}

/** One step slower (-1) or faster (+1) through SPEEDS. */
export function stepSpeed(dir: -1 | 1) {
  const i = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
  setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 3 : i) + dir))]);
}

export function useSpeed(): number {
  const [s, set] = useState(speed);
  useEffect(() => {
    speedListeners.add(set);
    set(speed);
    return () => {
      speedListeners.delete(set);
    };
  }, []);
  return s;
}

export function fmtSpeed(s: number): string {
  return `${s}x`;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** One step of an animation: where it starts (sim seconds) and how long its caption takes to read (real seconds). */
export interface Step {
  at: number;
  read: number;
  /** Short heading shown in the step list beside the picture. */
  label?: string;
  /** The caption as plain text, for the printed leave-behind and the spoken step summary. With `head`, it is the caption after its heading. */
  text?: string;
  /** True when `label` is a heading of its own, so `text` does not repeat it. A caption given as one string has no separate heading. */
  head?: true;
}

/** What a step reads as, with its heading first and never said twice. */
export function stepSpeech(s: Step): string {
  return s.head ? [s.label, s.text].filter(Boolean).join('. ') : s.text ?? s.label ?? '';
}

/** Reading time the clock allows for every word of a step's caption. */
export const SECS_PER_WORD = 0.3;

/** The plain text of a caption: strings, numbers, arrays and elements (their children). */
export function plain(x: unknown): string {
  if (x === null || x === undefined || typeof x === 'boolean') return '';
  if (typeof x === 'string' || typeof x === 'number') return String(x);
  if (Array.isArray(x)) return x.map(plain).join(' ');
  if (typeof x === 'object' && 'props' in x) return plain((x as { props: { children?: unknown } }).props.children);
  return '';
}

/** Words in a caption. */
export function words(x: unknown): number {
  return plain(x)
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Real seconds needed to read the given text. */
export function readSecs(...text: unknown[]): number {
  return SECS_PER_WORD * words(text);
}

/** A step's heading: the first part of a [heading, text] caption, or the caption up to its first colon or period. */
function labelOf(x: unknown): string {
  if (Array.isArray(x)) return x.length > 2 ? `${plain(x[0])} · ${plain(x[1])}` : plain(x[0]);
  const p = plain(x).trim();
  const cut = p.search(/[:.]/);
  return cut > 0 && cut < 60 ? p.slice(0, cut) : p.slice(0, 60);
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** A [heading, text] (or [a, b, text]) caption split into its heading and the rest; a plain string keeps all its text. */
function splitCaption(x: unknown): { text: string; head?: true } {
  if (!Array.isArray(x)) return { text: squash(plain(x)) };
  return { text: squash(plain(x.slice(x.length > 2 ? 2 : 1))), head: true };
}

/**
 * Steps from their start times and each one's caption (a string, or several parts). A step
 * whose caption is the same as the one before it continues that step, so the reading time
 * covers them together.
 */
export function paced(at: readonly number[], text: readonly unknown[]): Step[] {
  const out: Step[] = [];
  let prev: string | null = null;
  at.forEach((a, i) => {
    const p = squash(plain(text[i]));
    if (p !== prev) out.push({ at: a, read: readSecs(p), label: labelOf(text[i]), ...splitCaption(text[i]) });
    prev = p;
  });
  return out;
}

/**
 * Steps for views whose captions come from the state rather than a list of times: sample the
 * caption over one loop and start a step wherever its heading changes.
 */
export function stepsFrom(duration: number, caption: (t: number) => { k: string; text?: unknown }, samples = 600): Step[] {
  const out: Step[] = [];
  let prev: string | null = null;
  for (let i = 0; i <= samples; i++) {
    const t = (duration * i) / samples;
    const c = caption(t);
    if (c.k === prev) continue;
    // find where the heading changes, to a small fraction of a sample
    let at = t;
    if (prev !== null) {
      let lo = (duration * (i - 1)) / samples;
      let hi = t;
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (caption(mid).k === prev) lo = mid;
        else hi = mid;
      }
      at = hi;
    }
    out.push({ at, read: readSecs(c.k, c.text), label: c.k, text: squash(plain(c.text)) || undefined, head: true });
    prev = c.k;
  }
  return out;
}

/** Real seconds the speed takes to ease between a slow step and full speed. */
export const RAMP = 0.8;

/**
 * Playback speed (sim seconds per real second) at sim time `t`. Full speed is `rate`; inside a
 * step that needs more time to read, the speed drops so the step lasts at least its reading
 * time. The speed changes gradually around a slow step, never faster inside one, so the picture
 * keeps moving and slows down or speeds up smoothly.
 */
// rateAt runs every animation frame (and 2000 times per realLength), so a step list is filtered and
// sorted once and remembered for as long as the same array and duration are used.
const SORTED = new WeakMap<readonly Step[], { duration: number; list: Step[] }>();
function sortedSteps(steps: readonly Step[], duration: number): Step[] {
  const hit = SORTED.get(steps);
  if (hit && hit.duration === duration) return hit.list;
  const list = steps.filter((s) => s.at < duration).sort((a, b) => a.at - b.at);
  SORTED.set(steps, { duration, list });
  return list;
}

export function rateAt(t: number, rate: number, steps: readonly Step[] = [], duration = Infinity): number {
  let r = rate;
  const sorted = sortedSteps(steps, duration);
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i].at;
    const b = i + 1 < sorted.length ? sorted[i + 1].at : duration;
    if (!(b > a) || !(sorted[i].read > 0) || !Number.isFinite(b)) continue;
    const slow = Math.min(rate, (b - a) / sorted[i].read);
    const dist = t < a ? a - t : t > b ? t - b : 0;
    r = Math.min(r, slow + (rate - slow) * Math.min(1, dist / (rate * RAMP)));
  }
  return r;
}

/**
 * Time into a step (`at` to `end`) as if it played at full speed, held at the step's end once
 * reached. When the clock slows a step down for its caption, motion driven by this still plays
 * at its normal pace and then rests while the caption is read, instead of crawling.
 */
export function brisk(t: number, at: number, end: number, read: number, rate = 1): number {
  const len = end - at;
  if (!(len > 0)) return 0;
  return Math.min(len, Math.max(0, t - at) * Math.max(1, (read * rate) / len));
}

/** Real seconds one pass from `from` to `to` takes at the speeds `rateAt` gives. */
export function realLength(rate: number, steps: readonly Step[], duration: number, from = 0, to = duration): number {
  let real = 0;
  const n = 2000;
  const h = (to - from) / n;
  for (let k = 0; k < n; k++) real += h / rateAt(from + (k + 0.5) * h, rate, steps, duration);
  return real;
}

export interface ClockOptions {
  /** Sim seconds that pass per real second at full speed. */
  rate: number;
  /** Length of one loop in sim seconds. Without it the clock runs on forever. */
  duration?: number;
  /** Start playing on mount (default true, except with reduced motion). */
  autoplay?: boolean;
  /** Start over after the end (default true). False holds the last frame. */
  loop?: boolean;
  /** Real seconds to hold the last frame before looping (default 0.6). */
  hold?: number;
  /** Register for the Space shortcut (one clock per view). */
  keys?: boolean;
  /** Frame to show when the clock starts paused (reduced motion), in sim seconds. */
  poster?: number;
  /** The animation's steps; each plays slower if its caption needs longer to read. */
  steps?: readonly Step[];
}

export interface Clock {
  t: number;
  playing: boolean;
  duration?: number;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (t: number) => void;
  /** Back to the start; keeps playing if it was playing. */
  restart: () => void;
  /** Start over as on mount: from 0 and playing, or paused on the poster under reduced motion. */
  reset: () => void;
  /** Which step the clock is in (1-based) and how many there are, when it has steps. */
  step?: { index: number; count: number };
  /** The steps inside one loop, with their headings, for the step list. */
  steps?: readonly Step[];
  /** The frame that tells the story's outcome (reduced motion starts here; printing seeks to it). */
  poster?: number;
  /** Pause and move a fortieth of the loop, or to the previous or next step's start. */
  nudge: (dir: -1 | 1, toStep?: boolean) => void;
}

/**
 * The same step list while its contents are the same. Most views build theirs with `paced()` in render, so a
 * new array arrives every frame; keeping the first one lets the sorted-steps cache and the memos below hold.
 */
function useStableSteps(steps: readonly Step[] | undefined): readonly Step[] | undefined {
  const prev = useRef(steps);
  const p = prev.current;
  const same = p === steps || (!!p && !!steps && p.length === steps.length && steps.every((s, i) => s.at === p[i].at && s.read === p[i].read && s.label === p[i].label && s.text === p[i].text && s.head === p[i].head));
  if (!same) prev.current = steps;
  return prev.current;
}

export function useClock(opts: ClockOptions): Clock {
  const stable = useStableSteps(opts.steps);
  if (stable !== opts.steps) opts = { ...opts, steps: stable };
  const auto = opts.autoplay !== false && !prefersReducedMotion();
  const t0 = auto ? 0 : opts.poster ?? 0;
  const [t, setT] = useState(t0);
  const [playing, setPlaying] = useState(auto);
  const ref = useRef({ t: t0, playing: auto, held: 0, opts });
  ref.current.opts = opts;

  const clamp = (v: number) => {
    const d = ref.current.opts.duration;
    return Math.max(0, d !== undefined ? Math.min(d, v) : v);
  };
  const set = (v: number) => {
    ref.current.t = clamp(v);
    setT(ref.current.t);
  };

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const o = ref.current.opts;
      const d = o.duration;
      if (d !== undefined && ref.current.t >= d) {
        if (o.loop === false) {
          ref.current.playing = false;
          setPlaying(false);
          return;
        }
        ref.current.held += dt;
        if (ref.current.held >= (o.hold ?? 0.6)) {
          ref.current.held = 0;
          set(0);
        }
      } else set(ref.current.t + dt * speed * rateAt(ref.current.t, o.rate, o.steps, d));
      if (ref.current.playing) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // The step list inside one loop; the clock re-renders every frame, the list only when its inputs change.
  const inLoop = useMemo(() => (opts.steps ?? []).filter((x) => opts.duration === undefined || x.at < opts.duration), [opts.steps, opts.duration]);
  const ats = inLoop.map((x) => x.at);
  const api: Clock = {
    t,
    playing,
    duration: opts.duration,
    step: ats.length ? { index: Math.max(1, ats.filter((a) => a <= t + 1e-9).length), count: ats.length } : undefined,
    steps: inLoop,
    poster: opts.poster,
    play: () => {
      const d = ref.current.opts.duration;
      if (d !== undefined && ref.current.t >= d) set(0);
      ref.current.held = 0;
      ref.current.playing = true;
      setPlaying(true);
    },
    pause: () => {
      ref.current.playing = false;
      setPlaying(false);
    },
    toggle: () => (ref.current.playing ? api.pause() : api.play()),
    seek: (v) => {
      ref.current.held = 0;
      set(v);
    },
    restart: () => {
      ref.current.held = 0;
      set(0);
    },
    reset: () => {
      ref.current.held = 0;
      const o = ref.current.opts;
      if (o.autoplay !== false && !prefersReducedMotion()) {
        set(0);
        api.play();
      } else {
        api.pause();
        set(o.poster ?? 0);
      }
    },
    nudge: (dir, toStep = false) => {
      const o = ref.current.opts;
      const now = ref.current.t;
      // Without a loop length, a press moves what two seconds of playback would.
      const len = o.duration ?? o.rate * 2 / NUDGE;
      let to = now + dir * len * NUDGE;
      if (toStep && o.steps?.length) {
        const ats = o.steps.map((x) => x.at).sort((a, b) => a - b);
        const eps = len / 400;
        to = dir > 0 ? (ats.find((a) => a > now + eps) ?? o.duration ?? to) : ([...ats].reverse().find((a) => a < now - eps) ?? 0);
      }
      api.pause();
      ref.current.held = 0;
      set(to);
    },
  };

  const apiRef = useRef(api);
  apiRef.current = api;
  useEffect(() => {
    if (!opts.keys) return;
    const info = (): ClockInfo => {
      const a = apiRef.current;
      return { playing: a.playing, index: a.step?.index, count: a.step?.count, label: a.step ? a.steps?.[a.step.index - 1]?.label : undefined };
    };
    const h: Handler = { toggle: () => apiRef.current.toggle(), nudge: (dir, toStep) => apiRef.current.nudge(dir, toStep), info };
    stack.push(h);
    return () => {
      const i = stack.indexOf(h);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [opts.keys]);

  return api;
}

/** Start the clock over whenever one of `deps` changes: a new preset plays from the top, as a new tab does. */
export function useRestartOn(clock: Clock, deps: unknown[]) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    clock.reset();
  }, deps);
}

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}
