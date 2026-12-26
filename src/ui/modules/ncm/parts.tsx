// What the Cloud Manager stories share: the picture's size, text and panels, and a story written once
// as steps, each a list of phrases with the time and the part of the picture it is about.
import type { ComponentChildren } from 'preact';
import type { Box, Shot } from '../../components/camera';
import type { Tone } from '../../components/controls';
import { ease, prog } from '../../components/show';

export const W = 960;
export const H = 400;

export const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
export const BOLD = { fontWeight: 600 };
/** 0 to 1 as something fades in at `at`. */
export const inAt = (t: number, at: number, d = 0.4) => ease(prog(t, at, at + d));
export const appear = (t: number, at: number) => ({ opacity: inAt(t, at) });

export const TIER_TIP = {
  Pro: 'Needs NCM Pro or higher. Pro adds Cost Governance, the Self-Service marketplace, single-VM blueprints and runbooks.',
  Ultimate: 'Needs NCM Ultimate: multi-VM app blueprints, approvals and scheduling, and Security Compliance.',
} as const;

export const REPLATFORM = ' NCM is being re-platformed, and its services are not all deployed the same way, so check what your release runs and where.';

type Phrase = readonly [at: number, box: Box | null, say: string];
export interface Told {
  tone: Tone | 'ink';
  k: string;
  say: readonly Phrase[];
}
/** The captions, start times and camera shots of a story. */
export const tell = (told: readonly Told[]) => ({
  steps: told.map((s) => ({ tone: s.tone, k: s.k, text: s.say.map((p) => p[2]).join(' ') })),
  starts: told.map((s) => s.say[0][0]),
  shots: told.flatMap((s) => s.say.map(([at, box, say]): Shot => ({ at, box: box ?? undefined, say }))),
});

export const at = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

type Ink = 'ok' | 'warn' | 'bad' | 'muted';
/** A line of text: `s` is its size, `c` its color, `b` bold, `a` where x is. */
export function T({ x, y, s = 'label', c, b, a, children }: { x: number; y: number; s?: 'sub' | 'label' | 'title'; c?: Ink; b?: boolean; a?: 'middle' | 'end'; children: ComponentChildren }) {
  return (
    <text x={x} y={y} class={`d-${s}${c ? (c === 'muted' ? ' muted' : ` ${c}-fill`) : ''}`} text-anchor={a} style={b ? BOLD : undefined}>
      {children}
    </text>
  );
}

/** Something shown from `on` until `off`, fading at both ends; not drawn at all outside that. */
export function In({ t, on, off, children }: { t: number; on: number; off?: number; children: ComponentChildren }) {
  const o = inAt(t, on) * (off === undefined ? 1 : 1 - inAt(t, off));
  return o > 0 ? <g style={{ opacity: o }}>{children}</g> : null;
}

/** One of the picture's main boxes. `o` fades it while its part has not started. */
export function Panel({ x, y = 12, w, h = H - 24, title, sub, o = 1 }: { x: number; y?: number; w: number; h?: number; title: string; sub?: string; o?: number }) {
  return (
    <>
      <rect class="node-box" x={x} y={y} width={w} height={h} style={{ opacity: o }} />
      <T x={x + 14} y={y + 24} s="title" c={o < 0.8 ? 'muted' : undefined}>
        {title}
      </T>
      {sub && (
        <T x={x + 14} y={y + 41} s="sub" c="muted">
          {sub}
        </T>
      )}
    </>
  );
}

/** A small card inside a panel. */
export const Card = ({ x, y, w, h, cls = '' }: { x: number; y: number; w: number; h: number; cls?: string }) => <rect class={`bg3 ${cls}`} x={x} y={y} width={w} height={h} rx={6} />;
