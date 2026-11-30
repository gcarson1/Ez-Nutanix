// The notes for each page: talk track, key numbers, questions, what to click next and links. The P panel
// and the presenter window (presenter-window.tsx) both show them. The customer build has no coaching.
import { findModule, type ModuleDef } from '../modules/registry';
import { Icon } from '../components/Icon';

export const LANDING_NOTES = {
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
export const NOTES = __CUSTOMER__ ? { label: 'Notes', title: 'Notes', icon: 'info' } : { label: 'Presenter notes', title: 'Presenter', icon: 'podium' };

/** The notes for a page (or the home page): the side panel and the presenter window both show them. `open` follows a link. */
export function NotesBody({ def, open }: { def: ModuleDef | undefined; open: (path: string) => void }) {
  const c = def?.content;
  const talk = c?.talk.length ? c.talk : LANDING_NOTES.talk;
  const qa = c?.qa.length ? c.qa : LANDING_NOTES.qa;
  const next = c?.next.length ? c.next : LANDING_NOTES.next;
  const then = (c ? c.then ?? [] : LANDING_NOTES.then).map(findModule).filter((m): m is ModuleDef => !!m);
  return (
    <>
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
            <button type="button" class="btn" key={m.content.path} onClick={() => open(m.content.path)}>
              <Icon name={m.icon} />
              Open {m.content.title}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
