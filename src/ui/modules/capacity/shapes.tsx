// Pieces of data in the Protection & Capacity views (N2-009): each piece is a lettered block, and
// its copies share the letter and tint, so a viewer can say "C has copies on N1 and N3".
import { DataBlock, blockLetter } from '../../components/parts';
import { Fly, route, type Pt } from '../../components/trail';

/** One piece of data, drawn as a lettered block about `r` * 2 wide. */
export function Shape({ kind, x, y, r, cls, style }: { kind: number; x: number; y: number; r: number; cls: string; style?: Record<string, string | number> }) {
  return <DataBlock x={x} y={y} letter={blockLetter(kind)} size={Math.max(14, r * 1.6)} cls={cls} style={style} />;
}

/** From one spot to another through the lane at height `y`, so the line never runs slantwise over other pieces. */
export const overTop = (a: { x: number; y: number }, b: { x: number; y: number }, y: number): Pt[] => [[a.x, a.y], [a.x, y], [b.x, y], [b.x, b.y]];

/** The spot a fraction `k` of the way along a route. */
export const along = (path: readonly Pt[], k: number): Pt => {
  const g = route(path);
  return g.at(g.len * k);
};
export const xy = ([x, y]: Pt) => ({ x, y });

/** The line a piece leaves behind; the piece itself is drawn on top. It fades soon after it lands, as many pieces move at once. */
export function PieceLine({ t, a, b, path }: { t: number; a: number; b: number; path: readonly Pt[] }) {
  return <Fly t={t} a={a} b={b} end={b + 0.2} path={path} w={5} head={false} />;
}

/** The line of a copy being re-created: thin, as many run at once, and it stays until the step ends. */
export function RebuildLine(line: { t: number; a: number; b: number; path: readonly Pt[] }) {
  return <Fly {...line} w={3} head={false} />;
}

/** The height of line `i` of `n`, each in a lane of its own between `y0` and `y1`. */
export const laneOf = (i: number, n: number, y0: number, y1: number) => y0 + (n > 1 ? (i * (y1 - y0)) / (n - 1) : 0);
