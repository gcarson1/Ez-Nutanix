// Customer build: the SE coaching in each module's content.ts (talk track and what to click next)
// is left out of the file, not hidden, so a forwarded copy cannot show it.
import ts from 'typescript';

export const COACHING = ['talk', 'next'];

/** Empties every `talk: [...]` and `next: [...]` array in the source, found by parsing, not by pattern. */
export function stripCoaching(code: string): string {
  const sf = ts.createSourceFile('content.ts', code, ts.ScriptTarget.Latest, true);
  const cuts: [number, number][] = [];
  const visit = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && COACHING.includes(n.name.text) && ts.isArrayLiteralExpression(n.initializer)) {
      cuts.push([n.initializer.getStart(sf), n.initializer.end]);
    } else ts.forEachChild(n, visit);
  };
  visit(sf);
  return cuts.reverse().reduce((s, [a, b]) => s.slice(0, a) + '[]' + s.slice(b), code);
}
