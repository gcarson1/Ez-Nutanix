// Hybrid and public cloud: Nutanix Cloud Clusters (NC2) on AWS, Azure and Google Cloud (all GA
// per the research note). Pick the cloud and a use case (DR, burst, data-center exit) and watch
// VMs and cloud nodes move on a loop. Migration has its own module (Move), and the cloud-native
// path has Cloud Native AOS.
import type { ComponentChildren } from 'preact';
import { useEnum } from '../../../state/route';
import { Camera, Caption, ride, type Box, type Shot } from '../../components/camera';
import { paced, useClock, useRestartOn } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar, type Tone } from '../../components/controls';
import { Choice, Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { Snap, Stream, Trail, type Pt } from '../../components/trail';

type Prov = 'aws' | 'azure' | 'gcp';
type Use = 'dr' | 'burst' | 'exit';

const PROV: Record<Prov, { name: string; short: string; release: { v: string; sub?: string } }> = {
  aws: { name: 'Amazon Web Services', short: 'AWS', release: { v: 'NC2 on AWS is GA', sub: 'GC2 (Government Cloud Clusters) runs on AWS GovCloud (US) and the AWS European Sovereign Cloud' } },
  azure: { name: 'Microsoft Azure', short: 'Azure', release: { v: 'NC2 on Azure is GA' } },
  gcp: { name: 'Google Cloud', short: 'Google Cloud', release: { v: 'NC2 on Google Cloud is GA', sub: 'Since Dec 9, 2025, on Z3 and C4 bare metal in 17 regions at launch' } },
};
const PROV_IDS = Object.keys(PROV) as Prov[];

type Phase = { k: string; at: number; tone: Tone | 'ink'; text: (cloud: string) => string };
export const USES: Record<Use, { label: string; link: string; end: number; phases: Phase[] }> = {
  dr: {
    label: 'Disaster recovery',
    link: 'replication',
    end: 12.5,
    phases: [
      { k: 'VMs replicate to the cloud', at: 0, tone: 'flow', text: (c) => `Protection policies replicate the VMs to an NC2 cluster in ${c}, the same way they would to a second data center. While it only holds copies, the cloud cluster can stay small.` },
      { k: 'The data center goes down', at: 4.2, tone: 'bad', text: () => 'Everything running there stops. Recent copies of the VMs are already in the cloud.' },
      { k: 'An admin runs the recovery plan', at: 5.8, tone: 'warn', text: (c) => `An admin runs the recovery plan; a person starts it, it is not automatic. It powers the VMs on in ${c} in the stages it sets: the database, then the apps, then the web tier. The NC2 cluster can be expanded now, depending on cloud and configuration.` },
      { k: 'VMs run in the cloud', at: 9.2, tone: 'ok', text: (c) => `The VMs run in ${c} on the same AHV, with the same Prism Central tools and policies, until you fail back.` },
    ],
  },
  burst: {
    label: 'Burst capacity',
    link: 'extended network',
    end: 11.5,
    phases: [
      { k: 'Capacity runs short', at: 0, tone: 'warn', text: () => 'A seasonal peak, a hardware delay or a new project: the data center is nearly full.' },
      { k: 'Cloud nodes are added', at: 2.8, tone: 'flow', text: (c) => `Instead of buying hardware, add nodes to the NC2 cluster in ${c}: bare-metal instances running the same AOS and AHV.` },
      { k: 'VMs burst into the cloud', at: 4.6, tone: 'flow', text: () => 'The extra VMs run there, with the same Prism Central and the same policies as the VMs at home.' },
      { k: 'The cluster shrinks back', at: 8.2, tone: 'ok', text: () => 'When the peak is over, the extra VMs go and the cluster shrinks again, so you stop paying for those nodes.' },
    ],
  },
  exit: {
    label: 'Data-center exit',
    link: 'Move or replication',
    end: 12.5,
    phases: [
      { k: 'Workloads run on-premises', at: 0, tone: 'ink', text: () => 'Every workload runs in your own data center today.' },
      { k: 'Workloads move in waves', at: 1.6, tone: 'flow', text: (c) => `Workloads move to NC2 in ${c} in waves, as they are: the same AHV means no refactoring, and with the right network design they keep their IP addresses.` },
      { k: 'The building is retired', at: 8, tone: 'warn', text: () => 'With nothing left on-premises, the data center is retired on your timeline.' },
      { k: 'Workloads run in the cloud', at: 9.6, tone: 'ok', text: () => 'Teams keep the tools and runbooks they know. Later, apps can be modernized to native cloud services one at a time.' },
    ],
  },
};
const USE_IDS = Object.keys(USES) as Use[];

/** The marks each use case draws. */
const LEGEND: Record<Use, { color: string; label: string }[]> = {
  dr: [
    { color: 'var(--ink)', label: 'Running VM' },
    { color: 'var(--flow)', label: 'Replica waiting in the cloud' },
    { color: 'var(--flow)', label: 'Replication' },
    { color: 'var(--line-2)', label: 'Stopped VM (site down)' },
  ],
  burst: [
    { color: 'var(--ink)', label: 'Running VM' },
    { color: 'var(--warn)', label: 'Capacity nearly full' },
  ],
  exit: [
    { color: 'var(--ink)', label: 'Running VM' },
    { color: 'var(--line-2)', label: 'Space left by a moved VM' },
  ],
};

const VMS = 8;
/** The disaster-recovery story uses four named VMs, with the recovery plan's stage for each. */
const DR_VMS = [
  { name: 'db01', stage: 0 },
  { name: 'app01', stage: 1 },
  { name: 'app02', stage: 1 },
  { name: 'web01', stage: 2 },
];
const STAGES = ['Database', 'App', 'Web'];
const STAGE_GAP = 0.7;
const drOnAt = (use: Use, s: number) => USES[use].phases[2].at + 1.2 + DR_VMS[s].stage * STAGE_GAP;
const BASE_NODES = 3;
const WAVE = 1.5;

/** Everything the picture needs at time t. `nodes` is fractional while a node joins or leaves. */
function sceneAt(use: Use, t: number) {
  const P = USES[use].phases;
  const at = (i: number) => P[i].at;
  const vms: { s: number; where: 'dc' | 'cloud' | 'moving'; f: number; state: 'on' | 'off' | 'replica' | 'new' }[] = [];
  let nodes = BASE_NODES;
  let dcDown = false;
  let dcGone = 0;
  let used = 0.7;
  if (use === 'dr') {
    dcDown = t >= at(1);
    nodes += 2 * prog(t, at(2), at(2) + 1);
    for (let s = 0; s < DR_VMS.length; s++) {
      vms.push({ s, where: 'dc', f: 0, state: dcDown ? 'off' : 'on' });
      if (t >= 0.4 + s * 0.6) vms.push({ s, where: 'cloud', f: 1, state: t >= drOnAt(use, s) ? 'on' : 'replica' });
    }
  } else if (use === 'burst') {
    used = 0.7 + 0.24 * ease(prog(t, 0.3, at(1) - 0.3));
    nodes += 2 * prog(t, at(1), at(2)) - 2 * prog(t, at(3) + 1.2, at(3) + 2.4);
    for (let s = 0; s < VMS; s++) vms.push({ s, where: 'dc', f: 0, state: 'on' });
    for (let s = 0; s < 6; s++) if (t >= at(2) + 0.2 + s * 0.4 && t < at(3) + s * 0.15) vms.push({ s, where: 'cloud', f: 1, state: 'new' });
  } else {
    for (let s = 0; s < VMS; s++) {
      const go = at(1) + Math.floor(s / 2) * WAVE + (s % 2) * 0.25;
      const f = prog(t, go, go + 1);
      vms.push({ s, where: f <= 0 ? 'dc' : f >= 1 ? 'cloud' : 'moving', f, state: 'on' });
    }
    nodes += prog(t, at(1) + WAVE, at(1) + WAVE + 0.6) + prog(t, at(1) + 3 * WAVE, at(1) + 3 * WAVE + 0.6);
    dcGone = prog(t, at(2), at(2) + 1.2);
  }
  return { vms, nodes, dcDown, dcGone, used };
}

/** The paced steps of one story on one provider. */
export function stepsOf(use: Use, prov: Prov) {
  const P = PROV[prov];
  const { phases } = USES[use];
  // The provider's status line stays put, so it is read once, in the first step.
  return paced(
    phases.map((p) => p.at),
    phases.map((p, k) => [p.k, p.text(P.short), k === 0 ? [P.release.v, P.release.sub].filter(Boolean).join('. ') + '.' : '']),
  ).map((st, k) => ({ ...st, label: phases[k].k }));
}

export default function Cloud() {
  const [prov, setProv] = useEnum<Prov>('c', 'aws', PROV_IDS);
  const [use, setUse] = useEnum<Use>('u', 'dr', USE_IDS);
  const U = USES[use];
  const P = PROV[prov];
  const steps = stepsOf(use, prov);
  const clock = useClock({ rate: 1, duration: U.end, keys: true, poster: U.phases[3].at + 1.5, steps });
  useRestartOn(clock, [prov, use]);
  const t = clock.t;
  const i = phaseAt(
    U.phases.map((p) => p.at),
    t,
  );
  const ph = U.phases[i];
  const shots = shotsFor(use, P.short);
  const sc = sceneAt(use, t);
  const inDc = sc.vms.filter((v) => v.where === 'dc' && v.state === 'on').length;
  const inCloud = sc.vms.filter((v) => v.where === 'cloud' && v.state !== 'replica').length;

  return (
    <Show clock={clock}
      release={P.release}
      top={
        <>
          <Choice<Prov> label="Cloud" value={prov} onChange={setProv} options={PROV_IDS.map((p) => ({ value: p, label: PROV[p].short }))} />
          <Choice<Use> label="Use case" value={use} onChange={setUse} options={USE_IDS.map((u) => ({ value: u, label: USES[u].label }))} />
        </>
      }
      foot={
        <>
          <Follow tone={ph.tone} k={ph.k}>
            <Caption text={ph.text(P.short)} shots={shots} t={t} />
          </Follow>
          <Kpis
            items={[
              { k: 'VMs running in your data center', v: inDc, tone: sc.dcDown ? 'bad' : undefined, sub: sc.dcDown ? 'site down' : sc.dcGone >= 1 ? 'retired' : undefined },
              { k: `VMs running in ${P.short}`, v: inCloud, tone: inCloud ? 'ok' : undefined },
              { k: 'Cloud nodes', v: Math.ceil(sc.nodes - 1e-6), sub: 'bare-metal instances' },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Scene prov={prov} use={use} t={t} sc={sc} />
      </div>
      <Legend items={LEGEND[use]} />
      <PlayBar clock={clock} label="Use case animation" extra={<Illus why="A simplified picture: VM and node counts, network paths and timing are examples, not sizing, and minutes to hours are compressed into seconds. Regions, instance types and features vary by cloud and release." />} />
    </Show>
  );
}

// ── geometry ──
const W = 960;
const H = 352;
const PANEL = { y: 20, w: 400, h: 280 };
const DC_X = 10;
const CL_X = 550;
const LINK_Y = 150;
const VW = 58;
const VH = 32;

const slot = (x0: number, s: number) => ({ x: x0 + 20 + (s % 4) * 68, y: 84 + Math.floor(s / 4) * 44 });

const vmName = (use: Use, s: number) => (use === 'dr' ? DR_VMS[s].name : `VM ${s + 1}`);

function Vm({ x, y, label, cls }: { x: number; y: number; label: string; cls: string }) {
  return (
    <g>
      <rect x={x} y={y} width={VW} height={VH} rx={3} class={cls} />
      <text x={x + VW / 2} y={y + 20} text-anchor="middle" class={`cld-xs${cls === 'cld-replica' ? ' flow-fill' : cls === 'cld-on' ? ' cld-on-t' : ''}`}>
        {label}
      </text>
    </g>
  );
}

/** A row of nodes; a fractional count fades the last one in or out. */
function Nodes({ x0, n, down }: { x0: number; n: number; down: boolean }) {
  const whole = Math.ceil(n - 1e-6);
  return (
    <>
      {Array.from({ length: whole }, (_, i) => (
        <g key={i} style={{ opacity: i === whole - 1 && n < whole ? n - i : 1 }}>
          <rect x={x0 + 20 + i * 72} y={206} width={64} height={46} class={`node-box cld-node${down ? ' down' : ''}`} />
          <text x={x0 + 26 + i * 72} y={224} class="cld-xs">
            Node {i + 1}
          </text>
          <rect x={x0 + 26 + i * 72} y={230} width={52} height={14} class={`cvm${down ? ' down' : ''}`} />
        </g>
      ))}
    </>
  );
}

// out through the gap under the VM's row, across the link, and in the same way
const way = (s: number): Pt[] => {
  const a = slot(DC_X, s);
  const b = slot(CL_X, s);
  // two leave in each wave, side by side
  const off = s % 2 ? 3 : -3;
  const [out, inn] = [DC_X + PANEL.w - 12 + off, CL_X + 12 + off];
  const gap = VH + 6 + off;
  return [
    [a.x + VW / 2, a.y + VH],
    [a.x + VW / 2, a.y + gap],
    [out, a.y + gap],
    [out, LINK_Y - off],
    [inn, LINK_Y - off],
    [inn, b.y + gap],
    [b.x + VW / 2, b.y + gap],
    [b.x + VW / 2, b.y + VH],
  ];
};
/** The camera looks at the side, and the part of it, that the sentence is about. */
export function shotsFor(use: Use, cloud: string): Shot[] {
  const panel = (x: number): Box => ({ x: x - 6, y: 14, w: PANEL.w + 12, h: 292 });
  const part = (x: number, y: number, h: number): Box => ({ x: x - 6, y, w: PANEL.w + 12, h });
  const [dc, cl] = [panel(DC_X), panel(CL_X)];
  const vms = part(CL_X, 70, 66);
  const nodes = part(CL_X, 196, 94);
  const [, a, b, c] = USES[use].phases.map((p) => p.at);
  if (use === 'dr')
    return [
      { at: 0 },
      { at: 1.2, box: cl, say: `Protection policies replicate the VMs to an NC2 cluster in ${cloud},` },
      { at: 2.8, box: nodes, say: 'While it only holds copies, the cloud cluster can stay small.' },
      { at: a, box: dc, say: 'Everything running there stops.' },
      { at: a + 0.9, box: vms, say: 'Recent copies of the VMs are already in the cloud.' },
      { at: b + 0.4, box: part(CL_X, 122, 74), say: 'An admin runs the recovery plan; a person starts it, it is not automatic.' },
      { at: drOnAt(use, 0), box: part(CL_X, 74, 122), say: 'in the stages it sets: the database, then the apps, then the web tier.' },
      { at: drOnAt(use, DR_VMS.length - 1) + 0.3, box: nodes, say: 'The NC2 cluster can be expanded now,' },
      { at: c },
    ];
  if (use === 'burst')
    return [
      { at: 0 },
      { at: 1.1, box: dc, say: 'the data center is nearly full.' },
      { at: a + 0.4, box: nodes, say: `add nodes to the NC2 cluster in ${cloud}:` },
      { at: b + 0.5, box: cl, say: 'The extra VMs run there,' },
      { at: b + 2.4 },
    ];
  return [
    { at: 0 },
    // ride across with the first VM, then watch the rest follow from the whole picture
    { at: a + 0.2, box: (t) => ride(way(0), ease(prog(t, a, a + 1)), 420, 154), clear: true, say: `Workloads move to NC2 in ${cloud} in waves, as they are:` },
    { at: a + 1.8 },
  ];
}

function Scene({ prov, use, t, sc }: { prov: Prov; use: Use; t: number; sc: ReturnType<typeof sceneAt> }) {
  const P = PROV[prov];
  const U = USES[use];
  const moving = sc.vms.filter((v) => v.where === 'moving');
  /** The data center cracks as one piece when it goes down; what is written on it stays readable. */
  const broken = (part: ComponentChildren) => (
    <Snap whole x={DC_X} y={PANEL.y} w={PANEL.w} h={PANEL.h} age={sc.dcDown ? t - U.phases[1].at : 0}>
      {part}
    </Snap>
  );
  const shots = shotsFor(use, P.short);
  const running = sc.vms.filter((v) => v.where === 'cloud' && v.state !== 'replica').length;

  return (
    <svg class="diagram cld-dia" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Your data center and NC2 in ${P.name}, ${U.label.toLowerCase()}: ${running} VMs running in the cloud.`}>
     <Camera shots={shots} w={W} h={H}>
      {/* data center */}
      <g style={{ opacity: 1 - 0.65 * sc.dcGone }}>
        {broken(<rect x={DC_X} y={PANEL.y} width={PANEL.w} height={PANEL.h} class={`node-box${sc.dcDown ? ' down' : ''}`} />)}
        <text x={DC_X + 20} y={PANEL.y + 28} class="cld-t">
          Your data center
        </text>
        <text x={DC_X + 20} y={PANEL.y + 48} class="cld-xs muted">
          Nutanix cluster · AOS + AHV
        </text>

        {use === 'burst' && (
          <g>
            <rect x={DC_X + 20} y={180} width={PANEL.w - 40} height={10} class="bg3" />
            <rect x={DC_X + 20} y={180} width={(PANEL.w - 40) * sc.used} height={10} class={sc.used > 0.85 ? 'warn-fill' : 'ink-fill'} />
            <text x={DC_X + PANEL.w - 20} y={174} text-anchor="end" class={`cld-xs ${sc.used > 0.85 ? 'warn-fill' : 'muted'}`} style={{ fontWeight: 600 }}>
              {sc.used > 0.85 ? '⚠ ' : ''}
              {Math.round(sc.used * 100)}% of capacity used
            </text>
          </g>
        )}
        {broken(sc.vms.map((v) => {
          const p = slot(DC_X, v.s);
          // a VM stays here until the line it draws has landed in the cloud
          if (v.where !== 'cloud') return <Vm key={v.s} x={p.x} y={p.y} label={vmName(use, v.s)} cls={v.state === 'off' ? 'vm cld-off' : 'cld-on'} />;
          return use === 'exit' ? <rect key={v.s} x={p.x} y={p.y} width={VW} height={VH} rx={3} class="cld-gone" /> : null;
        }))}
        {broken(<Nodes x0={DC_X} n={4} down={sc.dcDown} />)}
        {sc.dcDown && (
          <g>
            <rect x={DC_X + 20} y={128} width={PANEL.w - 40} height={30} rx={3} class="cld-banner" />
            <text x={DC_X + PANEL.w / 2} y={148} text-anchor="middle" class="d-label bad-fill" style={{ fontWeight: 600 }}>
              ✕ Site down: every VM here has stopped
            </text>
          </g>
        )}
        {sc.dcGone > 0.5 && (
          <text x={DC_X + PANEL.w / 2} y={190} text-anchor="middle" class="cld-t muted">
            Data center retired
          </text>
        )}
      </g>

      {/* the link */}
      <line x1={DC_X + PANEL.w} x2={CL_X} y1={LINK_Y} y2={LINK_Y} class={`wire${use === 'dr' && sc.dcDown ? ' bad' : ''}`} />
      {use === 'dr' ? (
        <g>
          <rect x={DC_X + PANEL.w + 8} y={LINK_Y - 66} width={CL_X - DC_X - PANEL.w - 16} height={48} rx={3} class="cld-card" />
          <text x={(DC_X + PANEL.w + CL_X) / 2} y={LINK_Y - 47} text-anchor="middle" class="d-sub" style={{ fontWeight: 600 }}>
            Protection policy
          </text>
          <text x={(DC_X + PANEL.w + CL_X) / 2} y={LINK_Y - 30} text-anchor="middle" class="d-fine muted">
            schedule · retention
          </text>
        </g>
      ) : (
        <text x={(DC_X + PANEL.w + CL_X) / 2} y={LINK_Y - 12} text-anchor="middle" class="cld-xs muted">
          {U.link}
        </text>
      )}
      {use === 'dr' && !sc.dcDown && <Stream path={[[DC_X + PANEL.w, LINK_Y], [CL_X, LINK_Y]]} t={t} n={2} />}

      {/* cloud */}
      <rect x={CL_X} y={PANEL.y} width={PANEL.w} height={PANEL.h} class="cld-cloud" />
      <text x={CL_X + 20} y={PANEL.y + 28} class="cld-t">
        NC2 on {P.short}
      </text>
      <text x={CL_X + 20} y={PANEL.y + 48} class="cld-xs muted">
        the same AOS + AHV on bare-metal instances
      </text>
      {use === 'dr' && (
        <g class={t >= U.phases[2].at ? 'lit' : undefined}>
          <rect x={CL_X + 20} y={128} width={PANEL.w - 40} height={62} rx={3} class={`cld-card${t >= U.phases[2].at ? ' on' : ''}`} />
          <text x={CL_X + 32} y={146} class="d-sub" style={{ fontWeight: 600 }}>
            Recovery plan
          </text>
          <text x={CL_X + PANEL.w - 32} y={146} text-anchor="end" class="d-fine muted">
            {t >= U.phases[2].at ? 'run by an admin' : 'waiting'}
          </text>
          <text x={CL_X + 32} y={162} class="d-fine muted">
            Stages in this recovery plan:
          </text>
          {STAGES.map((st, k) => {
            const done = DR_VMS.some((v, s) => v.stage === k && t >= drOnAt(use, s));
            return (
              <text key={st} x={CL_X + 32 + k * 112} y={180} class={`d-fine${done ? ' ok-fill' : ''}`} style={{ fontWeight: done ? 600 : 400 }}>
                {done ? '✓' : `${k + 1}`} {st}
              </text>
            );
          })}
        </g>
      )}
      {sc.vms
        .filter((v) => v.where === 'cloud')
        .map((v) => {
          const p = slot(CL_X, v.s);
          return <Vm key={v.s} x={p.x} y={p.y} label={v.state === 'new' ? 'new VM' : vmName(use, v.s)} cls={v.state === 'replica' ? 'cld-replica' : 'cld-on'} />;
        })}
      <Nodes x0={CL_X} n={sc.nodes} down={false} />
      <text x={CL_X + 20} y={278} class="cld-xs muted">
        Bare-metal nodes, each with a Controller VM (CVM)
      </text>
      {moving.map((v) => (
        <Trail key={v.s} path={way(v.s)} p={Math.max(1e-3, ease(v.f))} w={5} />
      ))}

      <rect x={DC_X} y={312} width={CL_X + PANEL.w - DC_X} height={32} class="ink-fill" />
      <text x={W / 2} y={333} text-anchor="middle" class="cld-s" style={{ fill: 'var(--ink-text)', fontWeight: 600 }}>
        Prism Central: the same management on both sides
      </text>
     </Camera>
    </svg>
  );
}
