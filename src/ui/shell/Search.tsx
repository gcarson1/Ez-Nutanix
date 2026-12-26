// The top-bar search: type a few words ("balance tcp", "metro", "erasure coding") and open the
// module, or the exact tab or choice inside it, that they describe. "/" or Ctrl/⌘ K focuses it.
// Closed it is a small round pill (an icon on narrow screens). Opening stretches it, and the magnifier
// melts off its end into a circle of its own (the #melt filter; styles in app.css).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { MODULES } from '../modules/registry';
import { MODULE_WORDS, SCENES } from '../../content/scenes';
import { buildIndex, highlight, search, type SearchHit, type SearchIndex } from '../../engine/search';
import { afterNextRoute, buildHash, getRoute } from '../../state/route';
import { useLook, type Look } from '../../looks';
import { Icon } from '../components/Icon';
import { go } from './nav';

const EXAMPLES = ['balance tcp', 'metro', 'erasure coding', 'witness'];

// Built on the first search in each look, not on page load.
const built: Partial<Record<Look, SearchIndex>> = {};
const getIndex = (look: Look) => (built[look] ??= buildIndex(MODULES, SCENES.filter((s) => !s.look || s.look === look), MODULE_WORDS));

let focusSearch = () => undefined as void;
/** Opens the search field and focuses it. */
export function openSearch() {
  focusSearch();
}

function Marked({ text, q }: { text: string; q: string }) {
  return (
    <>
      {highlight(text, q).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))}
    </>
  );
}

/** Outlines the tab or choice a result opened, so the eye lands on it. */
function flashControl(group: string, label: string) {
  const main = document.querySelector('main');
  if (!main) return;
  const els = [...main.querySelectorAll<HTMLElement>('[role="tab"][aria-selected="true"], .seg button[aria-pressed="true"]')];
  const el = els.find((b) => b.textContent?.trim() === label && (b.closest('[role="tablist"]') ?? b.closest('.seg'))?.getAttribute('aria-label') === group);
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center' });
  el.classList.remove('found');
  void el.offsetWidth;
  el.classList.add('found');
  window.setTimeout(() => el.classList.remove('found'), 2400);
}

function openHit(h: SearchHit) {
  const { kind, path, params, group, title } = h.doc;
  const flash = () => kind === 'scene' && group && flashControl(group, title);
  const here = getRoute();
  if (buildHash(here.path, here.params) === buildHash(path, params)) {
    flash();
    return;
  }
  afterNextRoute(flash);
  go(path, params);
}

export function Search() {
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = q.trim();
  const look = useLook();
  const hits = useMemo(() => (typed ? search(getIndex(look), typed) : []), [typed, look]);
  const showPop = open && focused && (hits.length > 0 || typed.length >= 2 || !typed);

  useEffect(() => {
    focusSearch = () => {
      setOpen(true);
      // The hidden field can't take focus, and waiting for the render would lose keys typed straight after /.
      wrap.current?.classList.add('open');
      input.current?.focus();
      input.current?.select();
    };
    return () => {
      focusSearch = () => undefined;
    };
  }, []);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const close = () => {
    setQ('');
    setOpen(false);
    input.current?.blur();
  };
  const pick = (h: SearchHit) => {
    close();
    openHit(h);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (hits.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
      e.preventDefault();
    } else if (e.key === 'Enter') {
      if (hits[active]) pick(hits[active]);
      e.preventDefault();
    } else if (e.key === 'Escape') {
      // Handled here, so the page doesn't also go up a level.
      if (q) {
        setQ('');
        setActive(0);
      } else close();
      e.preventDefault();
    }
  };

  return (
    <div
      class={`search${open ? ' open' : ''}`}
      ref={wrap}
      onFocusIn={() => setFocused(true)}
      onFocusOut={(e) => {
        if (wrap.current?.contains(e.relatedTarget as Node | null)) return;
        setFocused(false);
        if (!q) setOpen(false);
      }}
    >
      {/* Blurs the circle and the pill into one shape, then cuts it at two levels: the border, and the fill 1px inside it. */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="melt" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="blur" />
          <feColorMatrix in="blur" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 15 -6" result="outer" />
          <feColorMatrix in="blur" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 15 -7" result="inner" />
          <feFlood class="melt-line" />
          <feComposite in2="outer" operator="in" result="line" />
          <feFlood class="melt-fill" />
          <feComposite in2="inner" operator="in" result="fill" />
          <feMerge>
            <feMergeNode in="line" />
            <feMergeNode in="fill" />
          </feMerge>
        </filter>
      </svg>
      <span class="melt" aria-hidden="true" />
      <button
        type="button"
        class="search-btn"
        // Keeps focus in the field, so closing from here isn't undone by the blur closing it first.
        onMouseDown={(e) => e.preventDefault()}
        onClick={open ? close : openSearch}
        aria-label="Search"
        aria-expanded={open}
        title={open ? 'Close search (Esc)' : 'Search (/)'}
      >
        <Icon name="search" />
        <span class="search-word">Search</span>
      </button>
      <div class="search-field">
        <input
          ref={input}
          class="search-input"
          type="search"
          enterKeyHint="go"
          autoComplete="off"
          spellcheck={false}
          placeholder="Search, e.g. balance tcp"
          aria-label="Search modules and settings"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPop && hits.length > 0}
          aria-controls="search-list"
          aria-activedescendant={showPop && hits[active] ? `search-opt-${active}` : undefined}
          value={q}
          onInput={(e) => {
            setQ((e.target as HTMLInputElement).value);
            setActive(0);
          }}
          onKeyDown={onKey}
        />
        <button type="button" class="icon-btn search-close" onClick={close} aria-label="Close search">
          <Icon name="x" />
        </button>
      </div>
      {showPop && (
        <div class="search-pop">
          {hits.length > 0 ? (
            <ul class="search-list" id="search-list" role="listbox" aria-label="Results" ref={list}>
              {hits.map((h, i) => (
                <li
                  key={`${h.doc.path}?${buildHash('', h.doc.params)}|${h.doc.title}|${h.doc.group ?? ''}`}
                  id={`search-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  class="search-opt"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => pick(h)}
                >
                  <Icon name={h.doc.icon} />
                  <span class="t">
                    <Marked text={h.doc.title} q={typed} />
                  </span>
                  <span class="w">{h.doc.where}</span>
                  {h.snippet && (
                    <span class="s">
                      <Marked text={h.snippet} q={typed} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : typed ? (
            <p class="search-none">No matches. Try a product, feature or setting, like LACP or erasure coding.</p>
          ) : (
            <div class="search-none">
              Search every module and setting, for example
              <span class="search-ex">
                {EXAMPLES.map((x) => (
                  <button type="button" key={x} class="pill" onMouseDown={(e) => e.preventDefault()} onClick={() => {
                      setQ(x);
                      setActive(0);
                    }}>
                    {x}
                  </button>
                ))}
              </span>
            </div>
          )}
        </div>
      )}
      <span class="sr-only" role="status">
        {focused && typed ? `${hits.length} result${hits.length === 1 ? '' : 's'}` : ''}
      </span>
    </div>
  );
}
