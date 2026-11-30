// Route + scenario state, serialized in the URL hash so a presenter can send a link
// to an exact configuration:  #/nci/capacity?nodes=8&rf=3
//
// Navigation between modules pushes history (so the browser Back button works);
// tweaking a control replaces the current entry (so history isn't spammed).
import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';

export interface Route {
  path: string; // e.g. "nci/cluster" ("" = landing)
  params: Record<string, string>;
}

type Listener = () => void;
const listeners = new Set<Listener>();

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  const [p, q = ''] = raw.split('?');
  const params: Record<string, string> = {};
  for (const part of q.split('&')) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    try {
      params[decodeURIComponent(k)] = decodeURIComponent(v);
    } catch {
      /* ignore malformed pair */
    }
  }
  return { path: p.replace(/\/+$/, ''), params };
}

export function buildHash(path: string, params: Record<string, string> = {}): string {
  const q = Object.keys(params)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');
  return `#/${path}${q ? `?${q}` : ''}`;
}

let current: Route = typeof location !== 'undefined' ? parseHash(location.hash) : { path: '', params: {} };

// Hashes this tab has pushed, oldest first, so going up a level can step back through history
// instead of piling on entries. It never grows where the host refuses URL updates.
const trail: string[] = typeof location !== 'undefined' ? [location.hash] : [];

function emit() {
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    current = parseHash(location.hash);
    // Our own push is already on the trail; Back pops it; anything else (Forward, an edited URL) starts over.
    if (location.hash === trail[trail.length - 2]) trail.pop();
    else if (location.hash !== trail[trail.length - 1]) trail.splice(0, trail.length, location.hash);
    emit();
  });
}

export function getRoute(): Route {
  return current;
}

// Some hosts (for example an embedded preview that loads the page as about:srcdoc)
// refuse URL updates. The in-memory route is the source of truth, so the app keeps
// working there; only the address bar stops following along.

/** The current document URL with its hash replaced (absolute, so it never resolves against a <base>). */
function urlWithHash(hash: string): string {
  return location.href.split('#')[0] + hash;
}

function writeHash(hash: string, push: boolean) {
  try {
    if (push) location.hash = hash;
    else history.replaceState(history.state, '', urlWithHash(hash));
  } catch {
    /* host does not allow URL updates; keep the in-memory route */
  }
}

/** Go to a module. Pushes a history entry. */
export function navigate(path: string, params: Record<string, string> = {}) {
  // A deck (see shell/deck.tsx) rides along on every route until it is ended.
  if (current.params.deck && !('deck' in params)) params = { ...params, deck: current.params.deck };
  const next = buildHash(path, params);
  if (buildHash(current.path, current.params) === next && location.hash === next) return;
  current = { path, params };
  writeHash(next, true); // triggers hashchange -> emit (idempotent)
  if (location.hash === next) trail.push(next);
  emit();
}

/** Step back through history if the previous entry is `path`; false when there is none to step back to. */
export function backTo(path: string): boolean {
  const prev = trail[trail.length - 2];
  // Not when the deck changed since (Add to deck, End deck): stepping back would undo that.
  if (prev === undefined || parseHash(prev).path !== path || parseHash(prev).params.deck !== current.params.deck) return false;
  history.back();
  return true;
}

/** Run `fn` once, after the next route change has rendered. */
export function afterNextRoute(fn: () => void) {
  const l = () => {
    listeners.delete(l);
    requestAnimationFrame(() => requestAnimationFrame(fn));
  };
  listeners.add(l);
}

/** Patch scenario params on the current route without adding history. null/undefined removes a key. */
export function setParams(patch: Record<string, string | number | boolean | null | undefined>) {
  const params = { ...current.params };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === '') delete params[k];
    else params[k] = typeof v === 'boolean' ? (v ? '1' : '0') : String(v);
  }
  current = { path: current.path, params };
  writeHash(buildHash(current.path, params), false);
  if (trail.length) trail[trail.length - 1] = location.hash;
  emit();
}

/** Swap the current route for another path without adding history (an old link opening its new module). */
export function replacePath(path: string) {
  current = { path, params: current.params };
  writeHash(buildHash(path, current.params), false);
  if (trail.length) trail[trail.length - 1] = location.hash;
  emit();
}

export function replaceParams(params: Record<string, string>) {
  current = { path: current.path, params: { ...params } };
  writeHash(buildHash(current.path, current.params), false);
  if (trail.length) trail[trail.length - 1] = location.hash;
  emit();
}

/** A fixed route for the modules below it (a printed deck renders several modules at once, each with its own). */
export const RouteOverride = createContext<Route | null>(null);

export function useRoute(): Route {
  const fixed = useContext(RouteOverride);
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return fixed ?? current;
}

// ── typed param hooks: the default value is never written to the URL ──

export function useNum(key: string, def: number, min = -Infinity, max = Infinity): [number, (v: number) => void] {
  const r = useRoute();
  const raw = r.params[key];
  let v = raw === undefined ? def : Number(raw);
  if (!Number.isFinite(v)) v = def;
  v = Math.min(max, Math.max(min, v));
  return [v, (n: number) => setParams({ [key]: n === def ? null : n })];
}

export function useBool(key: string, def: boolean): [boolean, (v: boolean) => void] {
  const r = useRoute();
  const raw = r.params[key];
  const v = raw === undefined ? def : raw === '1' || raw === 'true';
  return [v, (b: boolean) => setParams({ [key]: b === def ? null : b })];
}

export function useEnum<T extends string>(key: string, def: T, allowed: readonly T[]): [T, (v: T) => void] {
  const r = useRoute();
  const raw = r.params[key] as T | undefined;
  const v = raw !== undefined && allowed.includes(raw) ? raw : def;
  return [v, (s: T) => setParams({ [key]: s === def ? null : s })];
}

export function useStr(key: string, def: string): [string, (v: string) => void] {
  const r = useRoute();
  const v = r.params[key] ?? def;
  return [v, (s: string) => setParams({ [key]: s === def ? null : s })];
}
