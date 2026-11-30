import { describe, expect, it } from 'vitest';
import storage from '../../src/ui/modules/storage/content.ts?raw';
import { stripCoaching } from '../../scripts/strip-coaching';

describe('customer build strips the SE coaching', () => {
  it('empties talk and next, keeps everything else, and ignores look-alikes in strings', () => {
    const src = `export const content = {\n  title: 'next: [x]',\n  talk: ['a ] b', "c [ d", \`e\`],\n  numbers: [{ k: 'n', v: '1' }],\n  next: [\n    'one', // a ] comment\n  ],\n};`;
    const out = stripCoaching(src);
    expect(out).toContain("title: 'next: [x]'");
    expect(out).toContain('talk: [],');
    expect(out).toContain('next: [],');
    expect(out).toContain("numbers: [{ k: 'n', v: '1' }]");
    expect(out).not.toMatch(/a \] b|one/);
  });
  it('leaves a real content file valid with both arrays empty', () => {
    const out = stripCoaching(storage);
    expect(out).toMatch(/talk: \[\],/);
    expect(out).toMatch(/next: \[\],/);
    expect(out).toContain('qa: [');
  });
});
