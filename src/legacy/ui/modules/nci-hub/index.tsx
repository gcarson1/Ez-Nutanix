// NCI hub (N2-021): the intro beside a "what's in a node" cutaway, then the sub-modules in four
// labeled groups.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../../../ui/components/Icon';
import { ProductFacts } from '../../components/show';
import { go } from '../../../../ui/shell/nav';
import { MODULES } from '../registry';
import { content } from '../../../../ui/modules/nci-hub/content';

// What each tile says. Its title and icon come from the registry, so a tile always matches the
// module it opens.
const TILES: Record<string, string> = {
  'nci/hci': 'Three tiers fold into one node; the cluster then grows node by node, each with its own storage controller.',
  'nci/cluster': 'One 4-node cluster: data placement, live migration, planned shutdown, VM failover and drive failure.',
  'nci/datapath': 'Follow a write or a read from the VM through the controller to its copies.',
  'nci/capacity': 'Copies, erasure coding and block or rack awareness: what protection costs and how it heals.',
  'nci/snapshots': 'A snapshot copies the map, not the data; clones share blocks until they change.',
  'nci/failures': 'Pick a failure, from one drive to two nodes at once, and watch the cluster heal.',
  'nci/lcm': 'Updates one node at a time while workloads keep running.',
  'nci/network': 'How a node’s bonded uplinks carry traffic, and what happens when a link fails.',
  'nci/flow': 'Rules that follow each VM by its labels, and private networks (VPCs) built in software.',
  'nci/security': 'Encryption at rest and its keys, against a stolen drive or node.',
  'nci/dr': 'Async, NearSync / Sync or Metro Availability between sites, and a failover.',
  'nci/move': 'VMs copied over, kept in sync, then cut over with minimal downtime.',
  'nci/edge': '1-, 2- and 3-node sites, and what each survives.',
};

const GROUPS: { label: string; paths: string[] }[] = [
  { label: 'Foundations', paths: ['nci/hci', 'nci/cluster', 'nci/datapath'] },
  { label: 'Protection', paths: ['nci/capacity', 'nci/snapshots', 'nci/failures', 'nci/dr', 'nci/security'] },
  { label: 'Operations', paths: ['nci/lcm', 'nci/move', 'nci/edge'] },
  { label: 'Networking', paths: ['nci/network', 'nci/flow'] },
];

// What each part of the node is, in a few lines. Sources: docs/facts.md (HCI-6, HCI-7, HCI-15, ESX-4).
type Part = { title: string; what: string; points: string[] };
const PARTS: Record<string, Part> = {
  vms: {
    title: 'User VMs',
    what: 'Your workloads. They run on the hypervisor and see ordinary virtual disks.',
    points: [
      'Their disks are served by the CVM on the same node, so most I/O stays local (data locality).',
      'If the node fails, the VMs restart on other nodes in the cluster.',
    ],
  },
  cvm: {
    title: 'Controller VM (CVM)',
    what: 'One per node. It runs the Nutanix storage and management services.',
    points: [
      'Stargate handles I/O, Curator runs background work such as rebalancing, and a distributed metadata store tracks where data lives.',
      'All the CVMs together form the Distributed Storage Fabric: one storage pool across the cluster.',
      'It reserves CPU and memory on every node, and the amount grows with the features you use.',
    ],
  },
  hyp: {
    title: 'AHV hypervisor',
    what: 'The hypervisor built into the platform. It runs the user VMs and the CVM.',
    points: [
      'AHV is included with the platform. ESXi is also supported on Nutanix nodes, but some features, such as Flow, need AHV.',
      'Its virtual switch (Open vSwitch) connects the VMs and the CVM to the node’s network ports.',
    ],
  },
  hw: {
    title: 'Standard x86 server',
    what: 'An ordinary server from Nutanix or a supported hardware partner.',
    points: [
      'No SAN or separate storage array: capacity comes from the drives inside each node.',
      'Adding a node adds CPU, memory and drives together, so the cluster grows one node at a time.',
    ],
  },
  nvme: {
    title: 'NVMe drives',
    what: 'Flash drives on the NVMe interface, with lower latency than SATA or SAS SSDs.',
    points: [
      'Local to this node. The drive controller is passed straight through to the CVM, so the VMs never touch the drives.',
      'Pooled with every other node’s drives into one cluster-wide storage pool.',
    ],
  },
  ssd: {
    title: 'SSD drives',
    what: 'Flash drives on the SATA or SAS interface.',
    points: [
      'Local to this node and owned by its CVM, the same as the NVMe drives.',
      'Data is copied to drives on other nodes (2 or 3 copies), so one failed drive or node loses nothing.',
    ],
  },
  nic: {
    title: 'Network ports',
    what: 'Two or more uplinks per node, joined into a bond and wired to redundant top-of-rack switches.',
    points: [
      'They carry VM traffic, management traffic and the storage traffic between CVMs, such as the copies of each write.',
      'Standard Ethernet, 10 Gbps or faster for CVM traffic. There is no Fibre Channel fabric.',
    ],
  },
};

const VB_W = 520;
const VB_H = 300;

function NodeCutaway() {
  // One node: hypervisor hosting user VMs and the CVM; CVM owns the local drives (passthrough).
  // Each part has a transparent hit rect on top: hover or focus shows its card, click pins it.
  // While a card is pinned, hover and focus no longer change it; a click outside the diagram
  // (or Escape) releases the pin. The card sits below the diagram so it never covers a part.
  const [hover, setHover] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pin) return;
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setPin(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPin(null);
        setHover(null);
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [pin]);
  const shown = pin ?? hover;
  const part = shown ? PARTS[shown] : null;
  const hit = (id: string, x: number, y: number, w: number, h: number) => (
    <rect
      class={`hit node-hit${shown === id ? ' on' : ''}`}
      x={x}
      y={y}
      width={w}
      height={h}
      tabIndex={0}
      role="button"
      aria-label={`${PARTS[id].title}: ${PARTS[id].what}`}
      aria-expanded={shown === id}
      aria-describedby={shown === id ? 'node-pop' : undefined}
      onMouseEnter={() => !pin && setHover(id)}
      onMouseLeave={() => setHover(null)}
      onFocus={() => !pin && setHover(id)}
      onBlur={() => setHover(null)}
      onClick={() => setPin(pin === id ? null : id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setPin(pin === id ? null : id);
        }
      }}
    />
  );
  return (
    <div class="node-cut" ref={wrap}>
      <div class="node-svg">
      <svg class="diagram" viewBox={`0 0 ${VB_W} ${VB_H}`} role="group" aria-label="What is in a node: user VMs and a Controller VM on the hypervisor, local drives passed to the CVM, and network ports. Hover or focus a part for details.">
        <rect class="frame" x={1} y={1} width={518} height={298} />
        <text x={14} y={22} class="muted d-sub">
          One node
        </text>
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect class="vm" x={20 + i * 92} y={40} width={80} height={56} />
            <text class="d-label" x={60 + i * 92} y={73} text-anchor="middle">
              VM {i + 1}
            </text>
          </g>
        ))}
        <rect class="ink-fill" x={300} y={40} width={200} height={56} />
        <text class="d-title" x={400} y={64} text-anchor="middle" style={{ fill: '#fff', fontWeight: 600 }}>
          Controller VM (CVM)
        </text>
        <text class="d-sub" x={400} y={83} text-anchor="middle" style={{ fill: 'rgba(255,255,255,.8)' }}>
          Stargate, Curator and more
        </text>
        <rect class="bg3" x={20} y={112} width={480} height={36} stroke="var(--line-2)" />
        <text class="d-label" x={260} y={135} text-anchor="middle" style={{ fontWeight: 600 }}>
          AHV hypervisor
        </text>
        <rect class="bg2" x={20} y={164} width={480} height={118} stroke="var(--line-2)" />
        <text x={34} y={184} class="muted d-sub">
          Hardware: CPU · memory · local drives · NICs
        </text>
        {['NVMe', 'NVMe', 'SSD', 'SSD', 'SSD', 'SSD'].map((d, i) => (
          <g key={i}>
            <rect class="disk" x={34 + i * 56} y={198} width={48} height={34} />
            <text x={58 + i * 56} y={219} text-anchor="middle" class="d-fine">
              {d}
            </text>
          </g>
        ))}
        <path d="M400 96 V 112 M400 148 V 190 H 190 V 198" class="flow-stroke" fill="none" stroke-width={1.5} stroke-dasharray="4 3" />
        <text x={410} y={178} class="flow-fill d-fine">
          <tspan>drives passed</tspan>
          <tspan x={410} dy={14}>
            to the CVM
          </tspan>
        </text>
        {[0, 1].map((i) => (
          <g key={i}>
            <rect x={380 + i * 56} y={244} width={44} height={26} fill="none" stroke="var(--line-2)" />
            <text x={402 + i * 56} y={261} text-anchor="middle" class="d-fine">
              NIC
            </text>
          </g>
        ))}
        {hit('vms', 20, 40, 264, 56)}
        {hit('cvm', 300, 40, 200, 56)}
        {hit('hyp', 20, 112, 480, 36)}
        {hit('hw', 20, 164, 480, 28)}
        {hit('nvme', 34, 198, 104, 34)}
        {hit('ssd', 146, 198, 216, 34)}
        {hit('nic', 380, 244, 100, 26)}
      </svg>
      {part && (
        <div id="node-pop" class="node-pop" role="tooltip" key={shown}>
          <strong>{part.title}</strong>
          <span class="what">{part.what}</span>
          <ul>
            {part.points.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {pin && <span class="pinned">Pinned. Click outside the diagram or press Esc to release.</span>}
        </div>
      )}
      </div>
      <p class="node-hint">Hover, tap or tab to a part for what it does.</p>
    </div>
  );
}

export default function NciHub() {
  const byPath = new Map(MODULES.map((m) => [m.content.path, m]));
  return (
    <>
      <div class="hub-top">
        <div class="hub-intro">
          <p class="hub-lede">{content.summary}</p>
          <p class="field-note">Every node runs the hypervisor, the user VMs and one Controller VM (CVM). The CVM talks to the node’s drives directly, and all CVMs together form the cluster’s storage controller.</p>
          <ProductFacts release={content.facts.release} license={content.facts.license} />
        </div>
        <figure class="hub-node" aria-labelledby="hub-node-h">
          <figcaption class="side-sec-h" id="hub-node-h">
            What’s in a node
          </figcaption>
          <NodeCutaway />
        </figure>
      </div>
      {GROUPS.map((g) => (
        <section class="hub-group" key={g.label} aria-labelledby={`hub-${g.label}`}>
          <h2 class="sec-h" id={`hub-${g.label}`}>
            {g.label}
          </h2>
          <div class="subgrid">
            {g.paths.map((p) => {
              const m = byPath.get(p);
              if (!m) return null;
              return (
                <button type="button" class="subtile" key={p} data-path={p} onClick={(e) => go(p, undefined, e.currentTarget as HTMLElement)}>
                  <span class="t">
                    <Icon name={m.icon} />
                    {m.content.title}
                  </span>
                  <span class="s">{TILES[p] ?? m.content.summary}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
