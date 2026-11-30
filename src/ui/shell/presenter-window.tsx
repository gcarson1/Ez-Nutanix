// The presenter window: the notes in a second window (Pop out in the notes panel, or Shift+P) with play,
// step and deck controls, kept in step with the explorer by postMessage. A copy opened from disk has an
// opaque origin, so messages go to '*' and each side takes only known shapes from the one window it
// pairs with. Nothing goes over the network, so the file's Content-Security-Policy stays as it is.
import { useEffect, useState } from 'preact/hooks';
import { clockInfo, simKey, type ClockInfo } from '../components/clock';
import { Icon } from '../components/Icon';
import { findModule } from '../modules/registry';
import { getRoute } from '../../state/route';
import { deckName, parseDeck, stepDeck } from './deck';
import { go } from './nav';
import { LANDING_NOTES, NOTES, NotesBody } from './notes';

export const PRESENTER_PATH = 'presenter';

type State = { nax: 'state'; path: string; params: Record<string, string>; clock?: ClockInfo };
type Cmd = { nax: 'cmd'; cmd: 'toggle' | 'back' | 'forward' | 'prev' | 'next' } | { nax: 'cmd'; cmd: 'go'; path: string };
const CMDS = ['toggle', 'back', 'forward', 'prev', 'next', 'go'];

// ── in the explorer ──

let popup: Window | null = null;

/** Opens (or brings forward) the presenter window; false when the browser blocked it. */
export function popOutNotes(): boolean {
  const w = window.open(`${location.href.split('#')[0]}#/${PRESENTER_PATH}`, 'nax-presenter', 'popup,width=560,height=820');
  if (!w) return false;
  popup = w;
  w.focus();
  return true;
}

/** Valid commands only: a known name, and for `go` a module that exists. */
export function isCmd(d: unknown): d is Cmd {
  const c = d as Cmd | null;
  return !!c && c.nax === 'cmd' && CMDS.includes(c.cmd) && (c.cmd !== 'go' || (typeof c.path === 'string' && !!findModule(c.path)));
}

/** In the explorer: answers the presenter window's hello, sends what is on screen when it changes, and runs its commands. */
export function usePresenterLink() {
  useEffect(() => {
    let last = '';
    const send = (force = false) => {
      if (!popup || popup.closed) return;
      const r = getRoute();
      const msg: State = { nax: 'state', path: r.path, params: r.params, clock: clockInfo() };
      const json = JSON.stringify(msg);
      if (!force && json === last) return;
      last = json;
      popup.postMessage(msg, '*');
    };
    const onMsg = (e: MessageEvent) => {
      const src = e.source as Window | null;
      if (!src || src === window) return;
      // A hello from a window this one opened: ours, or ours again after this window reloaded.
      if ((e.data as { nax?: string } | null)?.nax === 'hello') {
        if (src.opener !== window) return;
        popup = src;
        send(true);
        return;
      }
      if (src !== popup || !isCmd(e.data)) return;
      const c = e.data;
      if (c.cmd === 'toggle') simKey('toggle');
      else if (c.cmd === 'back' || c.cmd === 'forward') simKey(c.cmd, true);
      else if (c.cmd === 'go') go(c.path);
      else stepDeck(c.cmd === 'next' ? 1 : -1);
      send();
    };
    window.addEventListener('message', onMsg);
    // The clock moves every frame; a quarter-second check sends only when the step, play state or page changed.
    const timer = window.setInterval(send, 250);
    return () => {
      window.removeEventListener('message', onMsg);
      clearInterval(timer);
    };
  }, []);
}

// ── in the presenter window ──

function isState(d: unknown): d is State {
  const s = d as State | null;
  return !!s && s.nax === 'state' && typeof s.path === 'string' && !!s.params && typeof s.params === 'object';
}

export function PresenterWindow() {
  const [state, setState] = useState<State | null>(null);
  const opener = window.opener as Window | null;
  const send = (cmd: Cmd) => opener?.postMessage(cmd, '*');
  useEffect(() => {
    if (!opener) return;
    let heard = 0;
    const onMsg = (e: MessageEvent) => {
      if (e.source !== opener || !isState(e.data)) return;
      heard = Date.now();
      setState(e.data);
    };
    window.addEventListener('message', onMsg);
    // Say hello now, and again whenever the explorer has been quiet a while (it may have reloaded).
    const hello = () => Date.now() - heard > 1500 && opener.postMessage({ nax: 'hello' }, '*');
    hello();
    const timer = window.setInterval(hello, 1000);
    // A clicker or the keyboard works here too: Space plays or pauses, arrows step, Page Up and Down move through a deck.
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Cmd['cmd']> = { ' ': 'toggle', ArrowLeft: 'back', ArrowRight: 'forward', PageUp: 'prev', PageDown: 'next' };
      const cmd = map[e.key];
      // Space on a focused button presses that button instead.
      if (!cmd || (e.key === ' ' && (e.target as HTMLElement).tagName === 'BUTTON')) return;
      opener.postMessage({ nax: 'cmd', cmd }, '*');
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onMsg);
      window.removeEventListener('keydown', onKey);
      clearInterval(timer);
    };
  }, []);

  const def = state ? findModule(state.path) : undefined;
  useEffect(() => {
    document.title = `${NOTES.title} · ${def?.content.title ?? LANDING_NOTES.title}`;
  }, [def]);
  if (!opener) return <p class="pw-wait">Open this window from the explorer: press P, then Pop out to a second window.</p>;
  if (!state) return <p class="pw-wait">Waiting for the explorer window…</p>;
  const c = state.clock;
  const deck = parseDeck(state.params.deck);
  const at = deck.indexOf(state.path);
  return (
    <div class="pw">
      <header class="pw-head">
        <div class="eyebrow">{NOTES.title}</div>
        <h1>{def?.content.title ?? LANDING_NOTES.title}</h1>
        {c && (
          <div class="pw-ctrl" role="group" aria-label="Animation">
            <button type="button" class="icon-btn" onClick={() => send({ nax: 'cmd', cmd: 'back' })} aria-label="Previous step">
              <Icon name="back" />
            </button>
            <button type="button" class="btn" onClick={() => send({ nax: 'cmd', cmd: 'toggle' })}>
              <Icon name={c.playing ? 'pause' : 'play'} />
              {c.playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" class="icon-btn" onClick={() => send({ nax: 'cmd', cmd: 'forward' })} aria-label="Next step">
              <Icon name="next" />
            </button>
            {c.index !== undefined && (
              <span class="pw-step" aria-live="polite">
                Step {c.index} of {c.count}
                {c.label && `: ${c.label}`}
              </span>
            )}
          </div>
        )}
        {deck.length > 0 && (
          <div class="pw-ctrl" role="group" aria-label={`${deckName(deck)} deck`}>
            <button type="button" class="icon-btn" onClick={() => send({ nax: 'cmd', cmd: 'prev' })} disabled={at <= 0} aria-label="Previous in deck">
              <Icon name="back" />
            </button>
            <span class="pw-step">
              {deckName(deck)} · {at === -1 ? '–' : at + 1} of {deck.length}
            </span>
            <button type="button" class="icon-btn" onClick={() => send({ nax: 'cmd', cmd: 'next' })} disabled={at === deck.length - 1} aria-label="Next in deck">
              <Icon name="next" />
            </button>
          </div>
        )}
      </header>
      <div class="pw-body drawer-body">
        <NotesBody def={def} open={(path) => send({ nax: 'cmd', cmd: 'go', path })} />
      </div>
    </div>
  );
}
