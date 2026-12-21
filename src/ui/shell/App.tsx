// App shell: top bar with breadcrumbs, the landing slide or the active module, presenter
// panel, glossary, shortcuts and about dialogs, toasts and global keyboard shortcuts.
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRoute, getRoute, replacePath, buildHash } from '../../state/route';
import { MODULES, findModule, type ModuleDef } from '../modules/registry';
import { GLOSSARY } from '../../content/glossary';
import { Icon } from '../components/Icon';
import { ModuleInfo } from '../components/show';
import lucideLicense from '../../assets/licenses/lucide.txt?raw';
import montserratLicense from '../../assets/licenses/montserrat.txt?raw';
import gifencLicense from '../../assets/licenses/gifenc.txt?raw';
import { gifName, gifSource, recordGif } from '../components/gif';
import { simKey, stepSpeed } from '../components/clock';
import { Landing, type HomeDesign } from './Landing';
import { CONFIG, VERSION } from './config';
import { go, goUp } from './nav';
import { Search, openSearch } from './Search';
import { DeckNav, Tracks, stepDeck } from './deck';
import { componentFor, getLook, setLook, useLook } from '../../looks';

// ── toast ──
let pushToast: (msg: string) => void = () => undefined;
export function toast(msg: string) {
  pushToast(msg);
}

function Toasts() {
  const [msg, setMsg] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    let timer = 0;
    pushToast = (text) => {
      setMsg({ text, id: Date.now() });
      clearTimeout(timer);
      timer = window.setTimeout(() => setMsg(null), 2600);
    };
  }, []);
  return msg ? (
    <div class="toast" role="status" key={msg.id}>
      {msg.text}
    </div>
  ) : null;
}

// ── dialogs and drawers ──
function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  // Captured on first render, before a child (the jump dialog's filter box) takes focus.
  const prev = useRef(document.activeElement as HTMLElement | null);
  useEffect(() => {
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const body = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = body;
      prev.current?.focus?.();
    };
  }, []);
  return (
    <div class="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div class={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onKeyDown={(e) => trapFocus(e, ref.current)}>
        <div class="modal-head">
          <h2>{title}</h2>
          <button type="button" class="tbtn" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function trapFocus(e: KeyboardEvent, root: HTMLElement | null) {
  if (e.key !== 'Tab' || !root) return;
  const els = Array.from(root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((x) => !x.hasAttribute('disabled'));
  if (!els.length) return;
  const first = els[0];
  const last = els[els.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    last.focus();
    e.preventDefault();
  } else if (!e.shiftKey && document.activeElement === last) {
    first.focus();
    e.preventDefault();
  }
}

function Drawer({ title, onClose, children, icon }: { title: string; onClose: () => void; children: ComponentChildren; icon: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <aside class="drawer" aria-label={title} tabIndex={-1} ref={ref}>
      <div class="drawer-head">
        <Icon name={icon} />
        <h2>{title}</h2>
        <span class="spacer" />
        <button type="button" class="icon-btn" onClick={onClose} aria-label={`Close ${title}`}>
          <Icon name="x" />
        </button>
      </div>
      <div class="drawer-body">{children}</div>
    </aside>
  );
}

const LANDING_NOTES = {
  title: 'Platform overview',
  // The customer build leaves the coaching out of the file (the modules' own is stripped at build time).
  talk: __CUSTOMER__ ? [] : [
    'One platform for every workload: VMs, containers, databases, files and objects, and AI, on premises, at the edge and in public cloud.',
    'Talk bottom-up: the infrastructure (NCI) first, then the services that run on it, then the management layer above many clusters.',
    'Every pane opens a module that shows how that part works, with one or two choices and a short looping animation.',
  ],
  qa: [
    { q: 'Is this all one product?', a: 'It is one platform with separately licensed products. The infrastructure layer (NCI) is the foundation; the services and management products build on it and on each other.' },
    { q: 'Do we have to run AHV?', a: 'No. Nutanix clusters also support VMware ESXi, but some features covered here (for example Flow and some DR options) are AHV-only or work differently on ESXi.' },
    { q: 'Can we start small?', a: 'Yes. Clusters start at one to three nodes for edge sites and grow a node at a time.' },
  ],
  next: __CUSTOMER__ ? [] : ['Open Nutanix Cloud Infrastructure and start with Legacy vs Nutanix HCI.', 'Open Cluster & DSF Lab and pick VM failover.', 'Then open Disaster Recovery.'],
  then: ['nci', 'nci/hci', 'nci/cluster', 'nci/dr'],
};

/** The P panel: presenter notes for SEs, plain notes (key numbers, questions, links) in the customer build. */
const NOTES = __CUSTOMER__ ? { label: 'Notes', title: 'Notes', icon: 'info' } : { label: 'Presenter notes', title: 'Presenter', icon: 'podium' };

function Presenter({ def, onClose }: { def: ModuleDef | undefined; onClose: () => void }) {
  const c = def?.content;
  const talk = c?.talk.length ? c.talk : LANDING_NOTES.talk;
  const qa = c?.qa.length ? c.qa : LANDING_NOTES.qa;
  const next = c?.next.length ? c.next : LANDING_NOTES.next;
  const then = (c ? c.then ?? [] : LANDING_NOTES.then).map(findModule).filter((m): m is ModuleDef => !!m);
  return (
    <Drawer title={`${NOTES.title} · ${c?.title ?? LANDING_NOTES.title}`} onClose={onClose} icon={NOTES.icon}>
      {!__CUSTOMER__ && talk.length > 0 && (
        <>
          <h3>Talk track</h3>
          <ul>
            {talk.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </>
      )}
      {!!c?.numbers.length && (
        <>
          <h3>Key numbers</h3>
          {c.numbers.map((n) => (
            <div class="stat" key={n.k}>
              <span class="k">{n.k}</span>
              <span class="v">{n.v}</span>
            </div>
          ))}
        </>
      )}
      <h3>{__CUSTOMER__ ? 'Questions' : 'Likely questions'}</h3>
      {qa.map((x) => (
        <div class="qa" key={x.q}>
          <div class="q">{x.q}</div>
          <div class="a">{x.a}</div>
        </div>
      ))}
      {!__CUSTOMER__ && next.length > 0 && (
        <>
          <h3>What to click next</h3>
          <ol>
            {next.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </>
      )}
      {then.length > 0 && (
        <div class="drawer-links">
          {then.map((m) => (
            <button type="button" class="btn" key={m.content.path} onClick={(e) => go(m.content.path, undefined, e.currentTarget as HTMLElement)}>
              <Icon name={m.icon} />
              Open {m.content.title}
            </button>
          ))}
        </div>
      )}
      <h3>Tracks</h3>
      <Tracks onPick={onClose} />
    </Drawer>
  );
}

type Bubble = { label: string; icon: string; keys: string; pressed?: boolean; run: () => void };
type Setting = { label: string; keys: string; on: boolean; run: () => void; /** Shows a "New" tag until this switch is first flipped. */ cue?: string };

// Cues that point at what is new in the menu: a green dot on the menu button until it is opened, a blue one on
// UI settings until it is opened, and a "New" tag on a switch until it is flipped. Remembered in this browser.
const SEEN = 'nax-seen';
function readSeen(): string[] {
  try {
    return (localStorage.getItem(SEEN) ?? '').split(',').filter(Boolean);
  } catch {
    return [];
  }
}

// The menu is opened often: after the first few opens in a session its bubbles appear at once, not one by one.
let menuOpens = 0;

/**
 * The top bar's actions behind one round menu button: they drop down as separate bubbles. The last,
 * UI settings, opens a card of on/off switches under it that stays open while they are flipped.
 */
function BarMenu({ items, settings }: { items: Bubble[]; settings: Setting[] }) {
  const [open, setOpen] = useState(false);
  const [sets, setSets] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  // From the latest state, not this render's: two clicks before a re-render must not overwrite each other.
  const see = (id: string) =>
    setSeen((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(SEEN, next.join(','));
      } catch {
        /* storage unavailable: the cue shows again next time */
      }
      return next;
    });
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  // A layout effect, so the listeners are there before the next key: an Esc pressed at once must not reach the page's Esc (up a level).
  useLayoutEffect(() => {
    if (!open) return;
    // A click or focus anywhere else closes it (focusin, not focusout: Safari gives a clicked button no focus).
    const out = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        // A shortcut typed on a bubble (? or J) opens a dialog: hand focus to the menu button first, so closing the dialog returns there, not to a bubble that is gone.
        if (e.key.length === 1 && e.key !== ' ' && document.activeElement !== btn.current && ref.current?.contains(document.activeElement)) btn.current?.focus();
        return;
      }
      setOpen(false);
      btn.current?.focus();
      e.stopPropagation();
    };
    document.addEventListener('pointerdown', out);
    document.addEventListener('focusin', out);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', out);
      document.removeEventListener('focusin', out);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);
  return (
    <div class="bar-menu" ref={ref}>
      <button
        type="button"
        class="menu-btn"
        ref={btn}
        onClick={() => {
          if (!open) {
            menuOpens++;
            setSets(false);
            see('menu');
          }
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-label="Menu"
        title="Menu"
      >
        <span class={`swap${open ? ' on' : ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 9h14M5 15h9" />
          </svg>
          <Icon name="x" />
        </span>
      </button>
      {!seen.includes('menu') && <span class="cue cue-ok" aria-hidden="true" />}
      {open && (
        <div class={`bubbles${menuOpens > 3 ? ' quick' : ''}`} role="group" aria-label="Menu">
          {items.map((b, i) => (
            <button
              key={b.label}
              type="button"
              class="bubble"
              style={{ '--i': i }}
              aria-label={b.label}
              aria-pressed={b.pressed}
              onClick={() => {
                // Focus the menu button first, so a dialog the action opens hands focus back to it.
                btn.current?.focus();
                setOpen(false);
                b.run();
              }}
            >
              <Icon name={b.icon} />
              <span class="bubble-tip" aria-hidden="true">
                {b.label} <kbd>{b.keys}</kbd>
              </span>
            </button>
          ))}
          <button type="button" class="bubble" style={{ '--i': items.length }} aria-label="UI settings" aria-expanded={sets}
            onClick={() => {
              setSets(!sets);
              see('settings');
            }}
          >
            <Icon name="settings" />
            {!seen.includes('settings') && <span class="cue cue-flow" aria-hidden="true" />}
            <span class="bubble-tip" aria-hidden="true">
              UI settings
            </span>
          </button>
          {sets && (
            <div class="settings" role="group" aria-label="UI settings">
              {settings.map((s) => (
                // The whole row is the switch: one big target, and screen readers hear its name and on/off.
                <button
                  key={s.label}
                  type="button"
                  class="set-row"
                  role="switch"
                  aria-checked={s.on}
                  onClick={() => {
                    if (s.cue) see(s.cue);
                    s.run();
                  }}
                >
                  <span class="set-l">{s.label}</span>
                  {s.cue && !seen.includes(s.cue) && (
                    <span class="new-tag" aria-hidden="true">
                      New
                    </span>
                  )}
                  <kbd>{s.keys}</kbd>
                  <span class="knob" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Glossary({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return GLOSSARY.filter((g) => !s || `${g.term} ${g.full ?? ''} ${g.def}`.toLowerCase().includes(s)).sort((a, b) => a.term.localeCompare(b.term));
  }, [q]);
  return (
    <Drawer title="Glossary" onClose={onClose} icon="book">
      <input class="input" type="search" placeholder="Search terms" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search glossary" />
      <dl style={{ marginTop: 'var(--sp-4)' }}>
        {list.map((g) => (
          <div class="gloss-item" key={g.term}>
            <dt>
              <span class="mono">{g.term}</span>
              {g.full}
            </dt>
            <dd>{g.def}</dd>
          </div>
        ))}
        {!list.length && <p class="muted">No matching terms.</p>}
      </dl>
    </Drawer>
  );
}

const SHORTCUTS: [string, string][] = [
  ['/', 'Search modules and settings'],
  ['P', NOTES.label],
  ['G', 'Glossary'],
  ['?', 'This list'],
  ['Space', 'Pause / play the animation'],
  ['← →', 'Scrub the animation back / forward'],
  ['Shift ← →', 'Jump to the previous / next step'],
  ['< >', 'Slower / faster animation'],
  ['J', 'Jump to a module'],
  ['T', 'Light / dark theme'],
  ['F', 'Full screen'],
  ['N', 'New / legacy animations'],
  ['H', 'Home page only: slide / stack design'],
  ['PgUp PgDn', 'Previous / next module in a deck'],
  ['Esc', 'Close panel, or go up a level'],
];

function About({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="About this explorer" onClose={onClose} wide>
      <div class="modal-sec">
        <p>
          This explorer is an educational visualization of how the Nutanix platform behaves. It runs entirely in this one file, works offline and sends nothing anywhere.
        </p>
      </div>
      <div class="modal-sec">
        <h3 class="eyebrow">Modeled</h3>
        <ul>
          <li>Replica and erasure-coding placement across nodes, blocks and racks, with the platform’s minimum-size rules.</li>
          <li>Failure detection, HA restarts, many-to-many re-protection and the cases where data becomes unavailable or cannot self-heal.</li>
          <li>Metadata and configuration quorum (3 copies at redundancy factor 2, 5 at redundancy factor 3).</li>
          <li>Capacity math from raw to usable, including the rebuild reserve and EC-X on write-cold data only.</li>
          <li>One-node-at-a-time rolling upgrades with resiliency gating, replication RPO tiers and category-based security policy.</li>
        </ul>
      </div>
      <div class="modal-sec">
        <h3 class="eyebrow">Simplified</h3>
        <ul>
          <li>Data is drawn as a small sample of pieces, a few dozen at most, not real extents.</li>
          <li>Timings (detection, restart, rebuild, upgrade) are compressed and illustrative, not measurements; the speed button changes playback speed only.</li>
          <li>Performance and latency figures are relative and labeled “Illustrative.”</li>
          <li>Behavior, limits and requirements vary by software version, hypervisor, hardware and license.</li>
        </ul>
      </div>
      <div class="modal-sec">
        <p class="muted small">
          Version {VERSION.slice(1)}. Facts checked on {CONFIG.factsCheckedOn}. Product names are used descriptively. Vendor names and logos are trademarks of their owners, used only to name supported platforms. {CONFIG.disclaimer}
        </p>
        <details class="credits">
          <summary class="muted small">Icons: Lucide, ISC license</summary>
          <pre>{lucideLicense}</pre>
        </details>
        <details class="credits">
          <summary class="muted small">Typeface: Montserrat, SIL Open Font License 1.1</summary>
          <pre>{montserratLicense}</pre>
        </details>
        <details class="credits">
          <summary class="muted small">GIF encoder: gifenc, MIT license</summary>
          <pre>{gifencLicense}</pre>
        </details>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

// ── module frame ──
/** The link to this exact view on the hosted copy, for a printout (without the deck, which is the presenter's). */
function hostedLink(path: string, params: Record<string, string>): string {
  const { deck: _deck, ...rest } = params;
  return CONFIG.url + buildHash(path, rest);
}

/** The header's download button: print the page as a report, or save its animation as a GIF. */
function DownloadMenu({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const [canGif, setCanGif] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  // Leaving the page stops a GIF in the making.
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    setCanGif(!!gifSource());
    const close = () => {
      setOpen(false);
      ref.current?.querySelector<HTMLElement>('.dl-btn')?.focus();
    };
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      e.stopPropagation();
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey, true);
    ref.current?.querySelector<HTMLElement>('.dl-opt')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);
  const gif = async () => {
    if (stop.current) return stop.current.abort();
    const src = gifSource();
    if (!src) return;
    const ac = new AbortController();
    stop.current = ac;
    setProgress(0);
    try {
      const blob = await recordGif(src, { signal: ac.signal, onProgress: setProgress, menu: ref.current });
      // The file is named for the page and the choices on it (its tab and presets), so variants don't overwrite each other.
      const choices = [...document.querySelectorAll('.mod [role="tab"][aria-selected="true"], .mod .seg [aria-pressed="true"]')].map((el) => el.textContent);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = gifName(title, ...choices);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      toast(`Saved ${a.download}`);
    } catch (e) {
      if (!ac.signal.aborted) toast(`Could not make the GIF: ${e instanceof Error ? e.message : String(e)}.`);
    } finally {
      stop.current = null;
      setProgress(null);
    }
  };
  const pct = Math.round((progress ?? 0) * 100);
  const busy = progress !== null;
  return (
    <div class="dl" ref={ref}>
      <button type="button" class={`btn dl-btn${busy ? ' busy' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} aria-label={busy ? `Download: making the GIF, ${pct}%` : 'Download'} title="Print a report, or download the animation as a GIF">
        <Icon name="download" />
        {busy && <span class="dl-pct" aria-hidden="true">{pct}%</span>}
      </button>
      {open && (
        <div class="dl-menu" id={id}>
          <button
            type="button"
            class="dl-opt"
            onClick={() => {
              setOpen(false);
              window.print();
            }}
          >
            <Icon name="printer" />
            Print report
          </button>
          <button type="button" class="dl-opt" onClick={gif} disabled={!canGif && !busy}>
            <Icon name={busy ? 'x' : 'film'} />
            {busy ? `Stop making the GIF (${pct}%)` : 'Download animation GIF'}
          </button>
          <p class="dl-note">{canGif || busy ? 'Export the animation to use in slide decks and presentations, or to share. It records one loop at the current playback speed.' : 'This page has no animation to export.'}</p>
        </div>
      )}
    </div>
  );
}

function ModuleView({ def }: { def: ModuleDef }) {
  const c = def.content;
  const look = useLook();
  const Component = componentFor(def, look);
  const route = useRoute();
  const h1 = useRef<HTMLHeadingElement>(null);
  // Screen readers announce the new page; preventScroll keeps the view where navigation put it.
  useEffect(() => {
    h1.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div class="mod">
      <header class="mod-head" style={{ viewTransitionName: 'hero' }}>
        <div>
          <h1 tabIndex={-1} ref={h1}>
            {c.title}
          </h1>
        </div>
        <DeckNav />
        <DownloadMenu title={c.title} />
      </header>
      <ModuleInfo.Provider value={{ summary: c.summary, facts: c.facts }}>
        <Component />
      </ModuleInfo.Provider>
      <p class="print-foot">
        Open this view at <span class="print-link">{hostedLink(c.path, route.params)}</span>. Nutanix Architecture Explorer, version {VERSION.slice(1)}. Facts checked on {CONFIG.factsCheckedOn}. {CONFIG.disclaimer}
      </p>
    </div>
  );
}

function crumbsFor(def: ModuleDef | undefined): { label: string; path: string }[] {
  const out: { label: string; path: string }[] = [];
  let d = def;
  while (d) {
    out.unshift({ label: d.content.title, path: d.content.path });
    d = d.parent ? findModule(d.parent) : undefined;
  }
  return out;
}

const authors = CONFIG.authors ?? [];

type Panel = 'presenter' | 'glossary' | null;

/** Inside another page's frame the browser may refuse full screen, so F explains instead of failing quietly. */
const EMBEDDED = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();
// When the browser leaves full screen on Esc, that Esc must not also go up a level.
let fullscreenLeftAt = -Infinity;
type Dialog = 'keys' | 'about' | 'jump' | null;

export function App() {
  const route = useRoute();
  const def = route.path ? findModule(route.path) : undefined;
  const [panel, setPanel] = useState<Panel>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  // Stage (F): the browser's full screen when it allows it, and in any case the top bar folds into a pill and the footer goes.
  const [stage, setStage] = useState(false);
  const toggleStage = () => {
    if (EMBEDDED) return toast('Full screen works when the explorer opens on its own, not inside another page.');
    // Asked for inside the key or click handler: browsers grant full screen only to a user's action.
    if (!stage) document.documentElement.requestFullscreen?.().catch(() => undefined);
    setStage(!stage);
  };
  useEffect(() => {
    document.body.classList.toggle('stage', stage);
    if (!stage && document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    const onChange = () => {
      if (document.fullscreenElement) return;
      fullscreenLeftAt = performance.now();
      setStage(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [stage]);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('nax-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('nax-theme', theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  // Paper is white: print in the light theme, then put the chosen theme back.
  useEffect(() => {
    const before = () => {
      document.documentElement.dataset.theme = 'light';
    };
    const after = () => {
      document.documentElement.dataset.theme = theme;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [theme]);

  // The home page comes in two designs: the stack, and the original slide (menu or H). Remembered like the theme.
  const look = useLook();
  const [home, setHome] = useState<HomeDesign>(() => {
    try {
      return localStorage.getItem('nax-home') === 'slide' ? 'slide' : 'stack';
    } catch {
      return 'stack';
    }
  });
  const toggleHome = () =>
    setHome((h) => {
      const next = h === 'slide' ? 'stack' : 'slide';
      try {
        localStorage.setItem('nax-home', next);
      } catch {
        /* storage unavailable */
      }
      return next;
    });

  useEffect(() => {
    document.title = def ? `${def.content.title} · ${CONFIG.title}` : CONFIG.title;
  }, [def]);

  // An old link (an alias in the registry) is rewritten to its module's own path, so copied links
  // and going back up use the current route.
  useEffect(() => {
    if (def && def.content.path !== route.path) replacePath(def.content.path);
  }, [def, route.path]);

  const state = useRef({ panel, dialog, def, stage, toggleStage, toggleHome });
  state.current = { panel, dialog, def, stage, toggleStage, toggleHome };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'k' || e.key === 'K') && !state.current.dialog) {
        openSearch();
        e.preventDefault();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range' && (t as HTMLInputElement).type !== 'checkbox'));
      const s = state.current;
      if (e.key === 'Escape') {
        if (performance.now() - fullscreenLeftAt < 500) return;
        if (s.dialog) setDialog(null);
        else if (s.panel) setPanel(null);
        else if (s.stage) setStage(false);
        else if (s.def) goUp(s.def.parent);
        else if (getRoute().path) go('');
        else return;
        e.preventDefault();
        return;
      }
      if (typing) return;
      const k = e.key;
      if (k === 'p' || k === 'P') setPanel((p) => (p === 'presenter' ? null : 'presenter'));
      else if (k === 'g' || k === 'G') setPanel((p) => (p === 'glossary' ? null : 'glossary'));
      else if (k === '?') setDialog((d) => (d === 'keys' ? null : 'keys'));
      else if (k === 't' || k === 'T') setTheme((x) => (x === 'dark' ? 'light' : 'dark'));
      else if (k === 'j' || k === 'J') setDialog((d) => (d === 'jump' ? null : 'jump'));
      else if (k === 'f' || k === 'F') s.toggleStage();
      else if (k === 'n' || k === 'N') setLook(getLook() === 'new' ? 'legacy' : 'new');
      else if (s.dialog) return;
      else if ((k === 'h' || k === 'H') && !getRoute().path) s.toggleHome();
      else if (k === '/') openSearch();
      // Presenter clickers send Page Up and Page Down; while a deck is on they step through it.
      else if ((k === 'PageDown' || k === 'PageUp') && stepDeck(k === 'PageDown' ? 1 : -1)) e.preventDefault();
      // Space pauses unless it would press a button, but a choice, tab, Edge table cell or step that is already selected
      // (or a done button such as "Added" to deck) has nothing left to press, so presenters can click one and hold or resume a frame with Space.
      else if (k === ' ' && (t.tagName !== 'BUTTON' || t.closest('.seg [aria-pressed="true"], .edge-cell[aria-pressed="true"], [role="tab"][aria-selected="true"], [aria-current="step"], [aria-disabled="true"]')) && simKey('toggle')) e.preventDefault();
      else if (k === '<' || k === '>') stepSpeed(k === '>' ? 1 : -1);
      // On the scrub bar itself the arrows keep their own finer steps.
      else if ((k === 'ArrowLeft' || k === 'ArrowRight') && !(t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'range') && simKey(k === 'ArrowRight' ? 'forward' : 'back', e.shiftKey)) e.preventDefault();
      else return;
      if (k !== ' ') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const crumbs = crumbsFor(def);

  return (
    <>
      <header class="bar">
        <div class="bar-in wide">
          <button type="button" class="brandmark" onClick={() => go('')} title="Back to platform">
            Architecture Explorer
          </button>
          {def && (
            <nav class="crumbs" aria-label="Breadcrumb">
              <span class="sep plat">/</span>
              <button type="button" class="plat" onClick={() => goUp('')}>
                Platform
              </button>
              {crumbs.map((c, i) => (
                <span key={c.path} class={i < crumbs.length - 1 ? 'mid' : ''} style={{ display: 'contents' }}>
                  <span class={`sep${i < crumbs.length - 1 ? ' mid' : ''}`}>/</span>
                  {i < crumbs.length - 1 ? (
                    <button type="button" class="mid" onClick={() => goUp(c.path)}>
                      {c.label}
                    </button>
                  ) : (
                    <span class="cur" aria-current="page">
                      {c.label}
                    </span>
                  )}
                </span>
              ))}
            </nav>
          )}
          <span class="spacer" />
          <Search />
          {stage && (
            <button type="button" class="menu-btn" onClick={() => setStage(false)} aria-label="Exit full screen" title="Exit full screen (Esc)">
              <Icon name="exit-fullscreen" />
            </button>
          )}
          {def && (
            // Out of the menu, so going up a level is one click (it is also here in full screen, where the breadcrumbs are gone).
            <button type="button" class="menu-btn" onClick={() => goUp(def.parent)} aria-label={`Back to ${def.parent ? findModule(def.parent)?.content.title : 'platform'}`} title={`Back to ${def.parent ? findModule(def.parent)?.content.title : 'platform'} (Esc)`}>
              <Icon name="back" />
            </button>
          )}
          <BarMenu
            items={[
              { label: NOTES.label, icon: NOTES.icon, keys: 'P', pressed: panel === 'presenter', run: () => setPanel(panel === 'presenter' ? null : 'presenter') },
              { label: 'Glossary', icon: 'book', keys: 'G', pressed: panel === 'glossary', run: () => setPanel(panel === 'glossary' ? null : 'glossary') },
              // Touch screens have no keyboard, so the shortcuts list stays out of their menu: one choice fewer.
              ...(matchMedia('(hover: none)').matches ? [] : [{ label: 'Keyboard shortcuts', icon: 'keyboard', keys: '?', run: () => setDialog('keys') }]),
            ]}
            settings={[
              { label: 'Original slide home page', keys: 'H', on: home === 'slide', run: toggleHome, cue: 'home' },
              { label: 'Full screen', keys: 'F', on: stage, run: toggleStage },
              { label: 'Dark theme', keys: 'T', on: theme === 'dark', run: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
              // Off is the legacy animations, the way they were before the restyle and the camera.
              { label: 'New animations', keys: 'N', on: look === 'new', run: () => setLook(look === 'new' ? 'legacy' : 'new'), cue: 'animations' },
            ]}
          />
        </div>
      </header>

      <main class={`page${route.path ? '' : ' home'}`} id="main">
        {def ? <ModuleView def={def} key={def.content.path} /> : route.path ? <NotFound /> : <Landing design={home} />}
      </main>

      <footer class="foot-bar">
        <div class="in foot-line">
          <span class="ver">{VERSION}</span>
          <button type="button" class="tbtn" onClick={() => setDialog('about')} title={CONFIG.disclaimer}>
            About this explorer
          </button>
          {authors.length > 0 && (
            <span class="credit">
              {CONFIG.credit ?? 'Built by'}{' '}
              {authors.map((a, i) => (
                <span class="author" key={a.name}>
                  {i > 0 && (i === authors.length - 1 ? ' and ' : ', ')}
                  {a.name}
                  {a.handle && (
                    <>
                      {' '}
                      <span class="handle">
                        {a.handle}
                        {i === authors.length - 1 && <span class="on"> on Slack</span>}
                      </span>
                    </>
                  )}
                </span>
              ))}
            </span>
          )}
        </div>
      </footer>

      {panel === 'presenter' && <Presenter def={def} onClose={() => setPanel(null)} />}
      {panel === 'glossary' && <Glossary onClose={() => setPanel(null)} />}
      {dialog === 'keys' && (
        <Modal title="Keyboard shortcuts" onClose={() => setDialog(null)}>
          <div class="modal-sec kbd-list">
            {SHORTCUTS.map(([k, v]) => (
              <Fragment key={k}>
                <kbd>{k}</kbd>
                <span>{v}</span>
              </Fragment>
            ))}
          </div>
        </Modal>
      )}
      {dialog === 'about' && <About onClose={() => setDialog(null)} />}
      {dialog === 'jump' && <Jump onClose={() => setDialog(null)} />}
      <Toasts />
    </>
  );
}

/**
 * Every module, grouped by where it sits, with type-to-filter. Enter in the filter box opens the first
 * match; the arrows move focus through the box and the rows in the order they are shown.
 */
function Jump({ onClose }: { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Focus the filter once, when the dialog opens; a re-render must not pull focus back from a result row.
  useEffect(() => input.current?.focus(), []);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const s = q.trim().toLowerCase();
  // Titles first: a word inside a summary ("acknowledged" holds "edge") only counts when no title matches.
  const byTitle = MODULES.filter((m) => m.content.title.toLowerCase().includes(s));
  const list = !s ? MODULES : byTitle.length ? byTitle : MODULES.filter((m) => `${m.content.tag} ${m.content.summary}`.toLowerCase().includes(s));
  const open = (m: ModuleDef) => {
    onClose();
    go(m.content.path);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const els = [...(box.current?.querySelectorAll<HTMLElement>('input, .rowbtn') ?? [])];
      const i = els.indexOf(document.activeElement as HTMLElement);
      els[(i + (e.key === 'ArrowDown' ? 1 : els.length - 1)) % els.length]?.focus();
      e.preventDefault();
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      box.current?.querySelector<HTMLElement>('.rowbtn')?.click();
      e.preventDefault();
    }
  };
  const groups = [...new Set(list.map((m) => m.parent))];
  return (
    <Modal title="Jump to a module" onClose={onClose}>
      <div class="modal-sec jump" ref={box} onKeyDown={onKey}>
        <input class="input" type="search" placeholder="Type to filter" aria-label="Filter modules" value={q} ref={input} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        {groups.map((g) => (
          <div key={g} class="jump-group">
            <h3 class="eyebrow">{g ? findModule(g)?.content.title : 'Platform'}</h3>
            {list
              .filter((m) => m.parent === g)
              .map((m) => (
                <button type="button" key={m.content.path} class="rowbtn" onClick={() => open(m)}>
                  <Icon name={m.icon} />
                  <span class="t">{m.content.title}</span>
                </button>
              ))}
          </div>
        ))}
        {!list.length && <p class="muted">No module matches.</p>}
      </div>
    </Modal>
  );
}

function NotFound() {
  return (
    <div class="mod">
      <h1>That view doesn’t exist</h1>
      <p class="muted" style={{ marginTop: 'var(--sp-3)' }}>
        The link may come from a newer version of this explorer.
      </p>
      <div class="hstack" style={{ marginTop: 'var(--sp-5)' }}>
        <button type="button" class="btn primary" onClick={() => go('')}>
          Back to platform
        </button>
      </div>
      <ul style={{ marginTop: 'var(--sp-6)' }}>
        {MODULES.map((m) => (
          <li key={m.content.path}>
            <button type="button" class="tbtn" onClick={() => go(m.content.path)}>
              {m.content.title}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
