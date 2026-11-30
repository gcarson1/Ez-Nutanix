// Build time: link-preview tags (OpenGraph, Twitter) and a <noscript> list of every module, both made
// from the source (config.json, the registry and each content.ts) so they cannot drift from the app.
import { readFileSync } from 'node:fs';

const esc = (t: string) => t.replace(/\\'/g, "'").replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const DESCRIPTION = 'Looping, captioned animations that show how the Nutanix platform works: infrastructure, storage, Kubernetes, AI, databases and management.';

/** Every module in registry order, with its title and summary; throws when one cannot be read. */
export function moduleList(root = '.') {
  const reg = readFileSync(`${root}/src/ui/modules/registry.ts`, 'utf8');
  const dir = Object.fromEntries([...reg.matchAll(/import \{ content as (\w+) \} from '\.\/([\w-]+)\/content'/g)].map((m) => [m[1], m[2]]));
  const mods = [...reg.matchAll(/\{ content: (\w+), Component: \w+, icon: '[\w-]+', parent: '([\w/]*)' \}/g)].map(([, v, parent]) => {
    if (!dir[v]) throw new Error(`page-meta: no import for ${v} in registry.ts`);
    const src = readFileSync(`${root}/src/ui/modules/${dir[v]}/content.ts`, 'utf8');
    const get = (k: string) => src.match(new RegExp(`^  ${k}:\\s*'((?:[^'\\\\]|\\\\.)*)'`, 'm'))?.[1];
    const [path, title, summary] = [get('path'), get('title'), get('summary')];
    if (path === undefined || !title || !summary) throw new Error(`page-meta: cannot read path, title or summary in ${dir[v]}/content.ts`);
    return { path, parent, title: esc(title), summary: esc(summary) };
  });
  if (mods.length !== (reg.match(/\{ content: /g) ?? []).length) throw new Error('page-meta: a registry entry did not match');
  return mods;
}

export function pageMeta(config: { title: string; url: string }) {
  const tags: [string, string, string][] = [
    ['name', 'description', DESCRIPTION],
    ['property', 'og:type', 'website'],
    ['property', 'og:title', config.title],
    ['property', 'og:description', DESCRIPTION],
    ['property', 'og:url', config.url],
    ['property', 'og:image', `${config.url}og.png`],
    ['name', 'twitter:card', 'summary_large_image'],
  ];
  const mods = moduleList();
  const nci = mods.filter((m) => m.path === 'nci' || m.parent === 'nci');
  const rest = mods.filter((m) => !nci.includes(m));
  const list = (ms: typeof mods) => `<ul>${ms.map((m) => `<li><b>${m.title}</b>: ${m.summary}</li>`).join('')}</ul>`;
  return {
    head: tags.map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}" />`).join('\n    '),
    noscript: `<noscript><div style="max-width:48rem;margin:2rem auto;padding:0 1rem;font:16px/1.5 system-ui,sans-serif"><h1>${esc(config.title)}</h1><p>This explorer needs JavaScript to play its animations. This is what it covers.</p><h2>Nutanix Cloud Infrastructure</h2>${list(nci)}<h2>Services, management and where it runs</h2>${list(rest)}</div></noscript>`,
  };
}
