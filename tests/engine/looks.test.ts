// The two animation looks (decision 81): every stylesheet is in the list of the look it belongs to, and
// every module has a legacy twin, so switching the look never leaves a page unstyled or missing.
import { describe, it, expect } from 'vitest';
import { MODULES } from '../../src/ui/modules/registry';
import { MODULES as LEGACY } from '../../src/legacy/ui/modules/registry';
import list from '../../src/looks/css.ts?raw';

// every .css file under src (the keys are all that is needed, so none is loaded)
// (fonts.css is not a look's: both share it, and the build inlines its font files)
const FILES = Object.keys(import.meta.glob('../../src/**/*.css'))
  .map((f) => f.replace('../../src/', ''))
  .filter((f) => f !== 'styles/fonts.css');
const listed = [...list.matchAll(/from '\.\.\/([^']+\.css)\?inline'/g)].map((m) => m[1]);

// every source file, as text, to find a stylesheet imported outside the looks' lists
const SOURCES = import.meta.glob('../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('looks', () => {
  it('imports no stylesheet that stays on in both looks (only fonts.css, and the ?inline lists)', () => {
    const loose = Object.entries(SOURCES).flatMap(([f, text]) => [...text.matchAll(/^\s*import\s+(?:[^'"]*?from\s+)?['"]([^'"]+\.css)['"]/gm)].map((m) => `${f.replace('../../src/', '')}: ${m[1]}`));
    expect(loose.filter((l) => !l.endsWith('styles/fonts.css'))).toEqual([]);
  });

  it('lists every stylesheet of the new look', () => {
    expect(listed.filter((f) => !f.startsWith('legacy/')).sort()).toEqual(FILES.filter((f) => !f.startsWith('legacy/')).sort());
  });

  it('lists every stylesheet of the legacy look', () => {
    expect(listed.filter((f) => f.startsWith('legacy/')).sort()).toEqual(FILES.filter((f) => f.startsWith('legacy/')).sort());
  });

  it('has a legacy twin for every module, in the same order', () => {
    expect(LEGACY.map((m) => m.content.path)).toEqual(MODULES.map((m) => m.content.path));
  });
});
