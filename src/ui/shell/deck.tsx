// Decks: an ordered list of modules in the URL (#/nci/move?deck=nci/hci,partial,nci/move), so a
// presenter steps through a talk with Previous and Next (or a clicker's PageUp and PageDown), and the
// link doubles as the follow-up. The deck rides along on every route until it is ended.
import { findModule } from '../modules/registry';
import { getRoute, setParams, useRoute } from '../../state/route';
import { Icon } from '../components/Icon';
import { go } from './nav';

/** Preset tracks on the home page: drafts for the owner to edit. */
export const TRACKS: { name: string; paths: string[] }[] = [
  { name: 'VMware exit', paths: ['nci/hci', 'partial', 'nci/move', 'nci/dr', 'nci/lcm'] },
  { name: 'Ransomware resilience', paths: ['nci/snapshots', 'nci/dr', 'nci/security', 'datalens', 'storage'] },
  { name: 'Kubernetes and AI', paths: ['cnaos', 'nkp', 'ai', 'storage'] },
  { name: 'Day-2 operations', paths: ['nci/lcm', 'nci/failures', 'nci/capacity', 'ncm', 'central'] },
];

const MAX = 20;

/** The deck in the URL: known modules only (old aliases become their current path), no repeats, at most 20. */
export function parseDeck(raw: string | undefined): string[] {
  const paths = (raw ?? '').split(',').map((p) => findModule(p)?.content.path).filter((p): p is string => !!p);
  return [...new Set(paths)].slice(0, MAX);
}

export function deckName(deck: string[]): string {
  return TRACKS.find((t) => t.paths.join(',') === deck.join(','))?.name ?? 'Deck';
}

export function startDeck(paths: string[]) {
  go(paths[0], { deck: paths.join(',') });
}

/** Go to the next (1) or previous (-1) module of the deck; false when there is no deck or nowhere to go. */
export function stepDeck(dir: 1 | -1): boolean {
  const { path, params } = getRoute();
  const deck = parseDeck(params.deck);
  const i = deck.indexOf(path);
  const to = i === -1 ? (dir > 0 ? deck[0] : undefined) : deck[i + dir];
  if (!to) return false;
  go(to);
  return true;
}

/** Prints every module of the deck in order (App renders them while the print dialog is open). */
export function printDeck(paths: string[]) {
  window.dispatchEvent(new CustomEvent('nax-print-deck', { detail: paths }));
}

/** In a module's header: Add to deck, and while a deck is on, Previous · n of N · Next and End. */
export function DeckNav() {
  const { path, params } = useRoute();
  const deck = parseDeck(params.deck);
  const i = deck.indexOf(path);
  const add = i === -1 && deck.length < MAX && (
    <button type="button" class="btn deck-add" onClick={() => setParams({ deck: [...deck, path].join(',') })}>
      <Icon name="plus" />
      Add to deck
    </button>
  );
  if (!deck.length) return <div class="deck">{add}</div>;
  return (
    <div class="deck" role="group" aria-label={`${deckName(deck)} deck`}>
      {add}
      <button type="button" class="icon-btn" onClick={() => stepDeck(-1)} disabled={i <= 0} aria-label="Previous in deck" title="Previous in deck (Page Up)">
        <Icon name="back" />
      </button>
      <span class="deck-pos">
        {deckName(deck)} · {i === -1 ? '–' : i + 1} of {deck.length}
      </span>
      <button type="button" class="icon-btn" onClick={() => stepDeck(1)} disabled={i === deck.length - 1} aria-label="Next in deck" title="Next in deck (Page Down)">
        <Icon name="next" />
      </button>
      <button type="button" class="icon-btn" onClick={() => printDeck(deck)} aria-label="Print deck" title="Print every module of the deck, in order">
        <Icon name="printer" />
      </button>
      <button type="button" class="icon-btn" onClick={() => setParams({ deck: null })} aria-label="End deck" title="End deck">
        <Icon name="x" />
      </button>
    </div>
  );
}

/** On the home page: the preset tracks behind one disclosure, so the page keeps its height. */
export function Tracks() {
  return (
    <details class="tracks">
      <summary class="btn">
        <Icon name="list" />
        Tracks
      </summary>
      <div class="tracks-pop">
        {TRACKS.map((t) => (
          <button type="button" key={t.name} onClick={() => startDeck(t.paths)}>
            <b>{t.name}</b>
            <span>{t.paths.map((p) => findModule(p)?.content.title).join(' → ')}</span>
          </button>
        ))}
      </div>
    </details>
  );
}
