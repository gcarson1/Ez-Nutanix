// GIF export of the animation on screen (the download menu in the module header). Every animation is
// drawn from its clock, so a frame is the picture at one moment: seek, let Preact render, copy the SVG
// with its computed styles into an image, and draw it with the legend on a canvas. Frames follow the
// clock's own pacing (slower steps for long captions, the hold before the loop) at the current
// playback speed. A pixel that did not change since the frame before is transparent, so a frame costs
// only what moved, and a frame where nothing changed only makes the one before it last longer.
import { GIFEncoder, applyPalette, quantize, type Palette } from 'gifenc';
import { getSpeed, rateAt, type Clock, type Step } from './clock';

/** Frames per second (GIF delays count hundredths of a second, so 20 is exact). */
export const GIF_FPS = 20;
/** Most frames one GIF may have: three minutes at GIF_FPS. */
export const MAX_FRAMES = 3600;
/** Widest GIF made, in pixels: sharp on a slide, small enough to share. */
const MAX_W = 1280;

export interface Frame {
  /** Sim time shown. */
  t: number;
  /** How long it shows, in ms. */
  ms: number;
}

/** One loop as the clock plays it at `speed`. Stops after MAX_FRAMES + 1 frames, so the caller can refuse a loop that long. */
export function gifFrames(c: { duration: number; rate: number; hold: number; steps?: readonly Step[] }, speed: number, fps = GIF_FPS): Frame[] {
  const dt = 1 / fps;
  const out: Frame[] = [];
  for (let t = 0; t < c.duration && out.length <= MAX_FRAMES; t += dt * speed * rateAt(t, c.rate, c.steps, c.duration)) out.push({ t, ms: 1000 * dt });
  out.push({ t: c.duration, ms: 1000 * (dt + c.hold) });
  return out;
}

/** A file name from the page's title (and tab): lower case, dashes, no punctuation. */
export function gifName(...parts: (string | null | undefined)[]): string {
  const base = parts
    .filter(Boolean)
    .join(' ')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return `${base || 'animation'}.gif`;
}

/**
 * Pixels as palette indexes, at most `max` colors. The most common colors are kept exactly: rounding
 * them frame by frame would leave a flat fill in several shades where a zoom uncovered it bit by bit.
 */
function indexed(px: Uint32Array, max: number): { index: Uint8Array; palette: Palette } {
  const count = new Map<number, number>();
  for (const c of px) count.set(c, (count.get(c) ?? 0) + 1);
  const exact = [...count].sort((a, b) => b[1] - a[1]).slice(0, count.size <= max ? max : max >> 1).map(([c]) => c);
  const at = new Map(exact.map((c, i) => [c, i]));
  const palette: Palette = exact.map((c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255]);
  const index = new Uint8Array(px.length);
  const rest: number[] = [];
  px.forEach((c, i) => {
    const k = at.get(c);
    if (k === undefined) rest.push(i);
    else index[i] = k;
  });
  if (rest.length) {
    const bytes = new Uint8Array(Uint32Array.from(rest, (i) => px[i]).buffer);
    const more = quantize(bytes, max - exact.length);
    applyPalette(bytes, more).forEach((k, j) => (index[rest[j]] = exact.length + k));
    palette.push(...more);
  }
  return { index, palette };
}

/**
 * GIF frames from RGBA pixels. The first frame is whole; after it, unchanged pixels are transparent
 * over the frame before (dispose 1 keeps it), and a frame with no change lengthens the one before.
 */
export function gifWriter(w: number, h: number) {
  const gif = GIFEncoder();
  let prev: Uint32Array | null = null;
  let held: { index: Uint8Array; palette: Palette; transparent?: number; ms: number } | null = null;
  const flush = () => {
    if (!held) return;
    gif.writeFrame(held.index, w, h, { palette: held.palette, delay: held.ms, transparent: held.transparent !== undefined, transparentIndex: held.transparent ?? 0, dispose: 1 });
    held = null;
  };
  return {
    add(rgba: Uint8Array | Uint8ClampedArray, ms: number) {
      if (rgba.length !== w * h * 4) throw new Error(`Frame is ${rgba.length} bytes, expected ${w * h * 4}`);
      const px = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
      if (prev && held) {
        const changed: number[] = [];
        for (let i = 0; i < px.length; i++) if (px[i] !== prev[i]) changed.push(i);
        if (!changed.length) {
          held.ms += ms;
          return;
        }
        flush();
        const part = new Uint32Array(changed.length);
        changed.forEach((p, j) => (part[j] = px[p]));
        const { index: idx, palette } = indexed(part, 255);
        const index = new Uint8Array(px.length).fill(palette.length);
        changed.forEach((p, j) => (index[p] = idx[j]));
        held = { index, palette: [...palette, [0, 0, 0]], transparent: palette.length, ms };
      } else {
        held = { ...indexed(px, 256), ms };
      }
      prev = px;
    },
    finish(): Uint8Array {
      flush();
      gif.finish();
      return gif.bytes();
    },
  };
}

// ── what to record ──
/** An animation the export can record: its clock and the element holding its picture. Show registers one. */
export interface GifSource {
  clock: () => Clock | undefined;
  stage: () => HTMLElement | null;
}
const sources: GifSource[] = [];

/** Register an animation; returns the function that removes it. */
export function addGifSource(s: GifSource): () => void {
  sources.push(s);
  return () => {
    const i = sources.indexOf(s);
    if (i >= 0) sources.splice(i, 1);
  };
}

/** The animation on screen that can be recorded (the latest one registered), if any. */
export function gifSource(): GifSource | undefined {
  const s = sources[sources.length - 1];
  return s && s.clock()?.duration !== undefined && s.stage()?.querySelector('svg.diagram') ? s : undefined;
}

// ── drawing a frame ──
// The computed styles that change how SVG draws. The copy is drawn as an image, apart from the page's
// stylesheets, so each element carries its own; nested SVGs also keep their CSS size.
const PROPS = 'fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit opacity visibility display color font-family font-size font-weight font-style font-variant-numeric font-feature-settings letter-spacing word-spacing text-transform text-decoration text-anchor dominant-baseline paint-order transform transform-origin transform-box filter clip-path mask mix-blend-mode stop-color stop-opacity rx ry marker-start marker-mid marker-end vector-effect shape-rendering white-space'.split(' ');
const SVG_NS = 'http://www.w3.org/2000/svg';

interface FontFace {
  family: string;
  css: string;
}
let fontFaces: Promise<FontFace[]> | undefined;

/** The page's @font-face rules with each font as a data: URL: an SVG drawn as an image loads nothing. */
function pageFonts(): Promise<FontFace[]> {
  const read = (blob: Blob) =>
    new Promise<string>((ok, no) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result));
      fr.onerror = () => no(fr.error);
      fr.readAsDataURL(blob);
    });
  const rules = [...document.styleSheets]
    .filter((s) => s.media.mediaText !== 'not all') // the look that is off has the same fonts
    .flatMap((s) => {
      try {
        return [...s.cssRules];
      } catch {
        return [];
      }
    })
    .filter((r): r is CSSFontFaceRule => r instanceof CSSFontFaceRule);
  return (fontFaces ??= Promise.all(
    rules.map(async (r) => {
      const family = r.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
      const url = /url\(["']?([^"')]+)["']?\)/.exec(r.cssText);
      // The built file has its fonts inline already; the dev server links them.
      if (!url || url[1].startsWith('data:')) return { family, css: r.cssText };
      try {
        return { family, css: r.cssText.replace(url[0], `url("${await read(await (await fetch(url[1])).blob())}")`) };
      } catch {
        return { family, css: '' };
      }
    }),
  ));
}

/** The SVG as a data: URL that draws as it looks on the page, `w` by `h` pixels. */
function snapshot(svg: SVGSVGElement, w: number, h: number, fonts: FontFace[]): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const from = [svg, ...svg.querySelectorAll('*')];
  const to = [copy, ...copy.querySelectorAll('*')];
  const families = new Set<string>();
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const props = i > 0 && el instanceof SVGSVGElement ? [...PROPS, 'width', 'height'] : PROPS;
    to[i].setAttribute('style', props.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(';'));
    families.add(cs.fontFamily);
  });
  copy.setAttribute('width', String(w));
  copy.setAttribute('height', String(h));
  const used = fonts.filter((f) => f.css && [...families].some((x) => x.includes(f.family)));
  if (used.length) {
    const style = document.createElementNS(SVG_NS, 'style');
    style.textContent = used.map((f) => f.css).join('\n');
    copy.prepend(style);
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
}

/** A legend entry: its label and swatch (a color square, or a small SVG drawn as an image), in CSS pixels. */
interface LegendItem {
  label: string;
  w: number;
  h: number;
  gap: number;
  color: string;
  // only the legacy look's legend has dashed swatches
  dashed: boolean;
  img?: HTMLImageElement;
}
interface LegendStyle {
  font: string;
  color: string;
  k: number;
  gap: number;
  row: number;
}

const swatches = new Map<string, Promise<HTMLImageElement>>();
function image(src: string): Promise<HTMLImageElement> {
  let p = swatches.get(src);
  if (!p) {
    const img = new Image();
    img.src = src;
    p = img.decode().then(() => img);
    swatches.set(src, p);
  }
  return p;
}

/** The legend under the picture as it is now. Its swatch is the first element in each entry. */
async function legendItems(stage: HTMLElement, k: number, fonts: FontFace[]): Promise<LegendItem[]> {
  return Promise.all(
    [...stage.querySelectorAll<HTMLElement>(':scope > .legend > span')].map(async (s) => {
      const sw = s.firstElementChild;
      const label = s.textContent?.trim() ?? '';
      if (!sw) return { label, w: 0, h: 0, gap: 0, color: '', dashed: false };
      const cs = getComputedStyle(sw);
      const box = sw.getBoundingClientRect();
      const gap = parseFloat(cs.marginRight) || parseFloat(getComputedStyle(s).columnGap) || 0;
      const dashed = cs.borderTopStyle === 'dashed';
      const item = { label, w: box.width, h: box.height, gap, color: dashed ? cs.borderTopColor : cs.backgroundColor, dashed };
      return sw instanceof SVGSVGElement ? { ...item, img: await image(snapshot(sw, Math.round(box.width * k), Math.round(box.height * k), fonts)) } : item;
    }),
  );
}

/** The legend's type and spacing as on screen, scaled by `k` to the GIF. */
function legendStyle(stage: HTMLElement, k: number): LegendStyle | null {
  const el = stage.querySelector<HTMLElement>(':scope > .legend');
  if (!el) return null;
  const cs = getComputedStyle(el);
  const px = (v: string) => (parseFloat(v) || 0) * k;
  return { font: `${cs.fontWeight} ${px(cs.fontSize)}px ${cs.fontFamily}`, color: cs.color, k, gap: px(cs.columnGap), row: Math.max(px(cs.lineHeight), px(cs.fontSize) * 1.5) + px(cs.rowGap) };
}

/** Legend items laid out left to right, wrapping at `width`: each one's x and row. */
function placeLegend(ctx: CanvasRenderingContext2D, items: LegendItem[], st: LegendStyle, width: number) {
  ctx.font = st.font;
  let x = 0;
  let row = 0;
  return items.map((item) => {
    const w = (item.w + item.gap) * st.k + ctx.measureText(item.label).width;
    if (x > 0 && x + w > width) {
      x = 0;
      row++;
    }
    const at = { item, x, row };
    x += w + st.gap;
    return at;
  });
}

function drawLegend(ctx: CanvasRenderingContext2D, items: LegendItem[], st: LegendStyle, left: number, top: number, width: number) {
  const { k } = st;
  ctx.textBaseline = 'middle';
  for (const { item, x, row } of placeLegend(ctx, items, st, width)) {
    const mid = top + row * st.row + st.row / 2;
    const [sx, sy, sw, sh] = [left + x, mid - (item.h * k) / 2, item.w * k, item.h * k];
    if (item.img) ctx.drawImage(item.img, sx, sy, sw, sh);
    else if (item.dashed) {
      const lw = 1.5 * k;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = lw;
      ctx.setLineDash([3 * k, 2 * k]);
      ctx.strokeRect(sx + lw / 2, sy + lw / 2, sw - lw, sh - lw);
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = item.color;
      ctx.fillRect(sx, sy, sw, sh);
    }
    ctx.fillStyle = st.color;
    ctx.fillText(item.label, sx + sw + item.gap * k, mid);
  }
}

/** The first background color behind an element: the GIF has no transparency of its own. */
function backgroundOf(el: Element): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (c && c !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(c)) return c;
  }
  return '#fff';
}

/**
 * Resolve once Preact has rendered the last seek: it renders in a microtask, and no animated view draws
 * from an effect. A message is a new task like a timeout, but browsers don't slow it down in a hidden tab.
 */
function settle(): Promise<void> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => resolve();
    ch.port2.postMessage(0);
  });
}

/**
 * Record one loop of the animation as a GIF. The clock is paused and moved frame by frame, and the
 * picture can't be clicked meanwhile; afterwards it is back where it was, playing if it was.
 */
export async function recordGif(src: GifSource, opts: { signal?: AbortSignal; onProgress?: (share: number) => void; menu?: Element | null } = {}): Promise<Blob> {
  const stage = src.stage();
  const clock = src.clock();
  const first = stage?.querySelector<SVGSVGElement>('svg.diagram');
  if (!stage || !clock || clock.duration === undefined || !first) throw new Error('this page has no animation');
  const frames = gifFrames({ duration: clock.duration, rate: clock.rate, hold: clock.hold, steps: clock.steps }, getSpeed());
  if (frames.length > MAX_FRAMES) throw new Error('the animation is too long for a GIF at this speed; try a faster speed');
  const box = first.getBoundingClientRect();
  if (!(box.width > 0 && box.height > 0)) throw new Error('the picture is not on screen');
  const was = { t: clock.t, playing: clock.playing };
  const show = async (t: number) => {
    clock.pause();
    clock.seek(t);
    await settle();
    if (opts.signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    if (!stage.isConnected) throw new Error('the page changed');
  };
  const block = stage.closest<HTMLElement>('.show');
  if (block) block.inert = true;
  stage.classList.add('gif-rec');
  // Shortcut keys would change the page mid-recording (T the theme, F full screen, which hides the menu,
  // Space and the arrows the clock). Only Tab, and Esc, Enter and Space in the menu that can stop it, get through.
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return;
    if (opts.menu && e.target instanceof Node && opts.menu.contains(e.target) && ['Escape', 'Enter', ' '].includes(e.key)) return;
    e.stopImmediatePropagation();
  };
  window.addEventListener('keydown', keys, true);
  try {
    const k = Math.min(2, MAX_W / box.width);
    const pw = Math.round(box.width * k);
    const ph = Math.round(box.height * k);
    const pad = Math.round(16 * k);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('this browser cannot draw the frames');
    // The legend changes with the steps: reserve the most rows any step needs, so every frame is the same size.
    const fonts = await pageFonts();
    swatches.clear();
    let legend: LegendStyle | null = null;
    let rows = 0;
    for (const t of [0, ...(clock.steps ?? []).map((s) => s.at + 0.01), clock.duration]) {
      await show(t);
      legend ??= legendStyle(stage, k);
      const items = await legendItems(stage, k, fonts);
      if (legend && items.length) rows = Math.max(rows, ...placeLegend(ctx, items, legend, pw).map((p) => p.row + 1));
    }
    const legendTop = pad + ph + (legend ? legend.row / 2 : 0);
    canvas.width = pw + 2 * pad;
    canvas.height = Math.round(legendTop + (legend ? rows * legend.row : 0) + pad);
    const bg = backgroundOf(stage);
    const out = gifWriter(canvas.width, canvas.height);
    for (let i = 0; i < frames.length; i++) {
      await show(frames[i].t);
      const svg = stage.querySelector<SVGSVGElement>('svg.diagram');
      if (!svg) throw new Error('the picture went away');
      const img = new Image();
      img.src = snapshot(svg, pw, ph, fonts);
      await img.decode();
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, pad, pad, pw, ph);
      if (legend) drawLegend(ctx, await legendItems(stage, k, fonts), legend, pad, legendTop, pw);
      out.add(ctx.getImageData(0, 0, canvas.width, canvas.height).data, frames[i].ms);
      opts.onProgress?.((i + 1) / frames.length);
    }
    return new Blob([out.finish().slice()], { type: 'image/gif' });
  } finally {
    window.removeEventListener('keydown', keys, true);
    stage.classList.remove('gif-rec');
    if (block) block.inert = false;
    if (stage.isConnected) {
      clock.seek(was.t);
      if (was.playing) clock.play();
    }
  }
}
