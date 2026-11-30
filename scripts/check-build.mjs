// Post-build gate: the deliverable is one HTML file under 2 MB that makes no network calls.
import { readFileSync, readdirSync, statSync } from 'node:fs';

const customer = process.argv[2] === 'customer';
const file = customer ? 'dist-customer/index.html' : 'dist/index.html';
const html = readFileSync(file, 'utf8');
const size = statSync(file).size;
const allowed = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml', 'http://www.w3.org/XML/1998/namespace'];
const urls = [...new Set(html.match(/https?:\/\/[^\s"'`)<>]+/g) || [])].filter((u) => !allowed.some((a) => u.startsWith(a)));
const externalRefs = html.match(/<(script|link)[^>]+(src|href)=["']https?:/gi) || [];

console.log(`${file}: ${(size / 1024).toFixed(0)} KB`);
let failed = false;
if (size > 2 * 1024 * 1024) { console.error('FAIL: build exceeds 2 MB'); failed = true; }
if (externalRefs.length) { console.error('FAIL: external script/link references:', externalRefs); failed = true; }
if (urls.length) console.log('Note: URL strings present (not loaded at runtime):', urls.slice(0, 20));
// The SE coaching: the longest plain ASCII stretch (no quotes, which the minifier may escape) of every module's first talk bullet and first next step, plus the headings.
// The customer file must hold none of it; the SE file must hold all of it, so this check can never pass by matching nothing.
const coaching = ['Talk track', 'What to click next'];
for (const dir of readdirSync('src/ui/modules', { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const src = readFileSync(`src/ui/modules/${dir.name}/content.ts`, 'utf8');
  for (const key of ['talk', 'next']) {
    const first = src.match(new RegExp(`\\b${key}: \\[\\s*(['"\`])((?:(?!\\1)[^\\\\])+)`))?.[2].match(/[A-Za-z0-9 ,.:;()-]{24,}/g)?.sort((a, b) => b.length - a.length)[0];
    if (first) coaching.push(first.slice(0, 40));
    else if (!src.match(new RegExp(`\\b${key}: \\[\\s*\\]`))) { console.error(`FAIL: no ASCII sample of ${key} in ${dir.name}/content.ts`); failed = true; }
  }
}
const wrong = coaching.filter((t) => html.includes(t) === customer);
if (wrong.length) { console.error(customer ? 'FAIL: SE coaching in the customer file:' : 'FAIL: coaching missing from the SE file:', wrong.slice(0, 5)); failed = true; }
else console.log(`${coaching.length} coaching samples ${customer ? 'absent' : 'present'}`);
if (failed) process.exit(1);
