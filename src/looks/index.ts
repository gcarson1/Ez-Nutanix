// Two looks for every animation (decision 81): "new", the restyle with the camera, and "legacy", the code
// as it was before it, frozen in src/legacy. The viewer picks in the menu; the choice is remembered. When
// the new look has settled, delete src/legacy, this folder and the switch.
import { useEffect, useState } from 'preact/hooks';
import type { ModuleDef } from '../ui/modules/registry';
import { MODULES as LEGACY_MODULES } from '../legacy/ui/modules/registry';
import { LEGACY_CSS, NEW_CSS } from './css';

export type Look = 'new' | 'legacy';
const KEY = 'nax-look';

function stored(): Look {
  try {
    return localStorage.getItem(KEY) === 'new' ? 'new' : 'legacy';
  } catch {
    return 'legacy';
  }
}

let look: Look = stored();
const listeners = new Set<(l: Look) => void>();
const sheets: Partial<Record<Look, HTMLStyleElement>> = {};

/** Turn one look's stylesheet on and the other off; the root's data-look says which (for tests and print). */
function apply() {
  document.documentElement.dataset.look = look;
  for (const l of ['new', 'legacy'] as const) {
    if (sheets[l]) sheets[l]!.media = l === look ? 'all' : 'not all';
  }
}

/** Put both stylesheets in the page, before anything draws. */
export function installLooks() {
  for (const [l, css] of [['new', NEW_CSS], ['legacy', LEGACY_CSS]] as const) {
    const el = document.createElement('style');
    el.dataset.look = l;
    el.textContent = css;
    document.head.appendChild(el);
    sheets[l] = el;
  }
  apply();
}

export function setLook(next: Look) {
  if (next === look) return;
  look = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage unavailable */
  }
  apply();
  listeners.forEach((f) => f(next));
}

export const getLook = () => look;

export function useLook(): Look {
  const [l, set] = useState(look);
  useEffect(() => {
    listeners.add(set);
    set(look);
    return () => void listeners.delete(set);
  }, []);
  return l;
}

/** The module's component in the chosen look (the new one when it has no legacy twin). */
export function componentFor(def: ModuleDef, l: Look): ModuleDef['Component'] {
  return l === 'legacy' ? (LEGACY_MODULES.find((m) => m.content.path === def.content.path)?.Component ?? def.Component) : def.Component;
}
