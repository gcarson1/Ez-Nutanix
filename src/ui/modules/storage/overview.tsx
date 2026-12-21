// Unified Storage overview: "from three storage silos to one platform", one loop in six scenes, told
// like Kubernetes Platform's overview. A NAS filer, a SAN array and an object store each run their own
// way; Nutanix Unified Storage arrives and serves files, blocks and objects from the Distributed Storage
// Fabric (DSF); the fabric grows by a node and LCM upgrades it node by node; a team, a database host and
// a backup app each get the protocol they already use. Facts: REV-1 to REV-3, TIER-4, EC-5, research E.
import { Camera, Caption, type Box, type Shot } from '../../components/camera';
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar } from '../../components/controls';
import { Kpis, Show, ease, phaseAt, prog, type Point } from '../../components/show';
import { Stream } from '../../components/trail';

export const S = [0, 8, 16, 24, 33, 42];
export const END = 50;

export const SCENES: { tone: Point['tone']; k: string; label: string; text: string }[] = [
  { tone: 'ink', k: 'Silos', label: 'Files, blocks and objects often live in separate silos.', text: 'A NAS filer holds the file shares, a SAN array the block volumes, and an object store the backups and app data. Each comes with its own console, capacity plan, upgrades and support contract.' },
  { tone: 'warn', k: 'Hidden work', label: 'Every silo is its own project.', text: 'Behind every silo the same work repeats: capacity planning, upgrades, data protection, ransomware defense, monitoring and support. Three silos, six jobs each: 18 separate processes.' },
  { tone: 'flow', k: 'NUS arrives', label: 'One platform for files, blocks and objects.', text: 'Nutanix Unified Storage (NUS) serves Files (SMB and NFS), Volumes (iSCSI) and Objects (S3) from the Distributed Storage Fabric (DSF), on the same clusters as your VMs or on dedicated storage clusters.' },
  { tone: 'flow', k: 'One way to run it', label: 'Sized, healed and upgraded the same way.', text: 'All three inherit the DSF’s copies, self-healing and data efficiency. Capacity grows by adding nodes, and upgrades run through Life Cycle Manager (LCM) like the rest of the cluster.' },
  { tone: 'ok', k: 'Everyone served', label: 'Teams get shares, hosts get volumes, apps get buckets.', text: 'A team’s SMB share, a database host’s iSCSI volume and a backup app’s S3 bucket with Object Lock all come from the same platform, each over the protocol it already uses.' },
  { tone: 'ok', k: 'The outcome', label: 'One storage platform, run like the rest of your cloud.', text: 'One platform to manage, size and upgrade instead of three. Data Lens watches Files and Objects for ransomware, and WORM buckets keep backups from being changed or deleted until their retention ends.' },
];
export const STEPS = paced(S, SCENES.map((s) => [s.k, s.text]));
/** When the silos have faded out after NUS arrives; the legend switches then. */
const SILOS_GONE = S[2] + 2;

const W = 960;
const H = 424;
const SW = 296;
const siloX = (i: number) => i * (SW + 36);
const BOT = { y: 262, h: 156 };
const LAYER = { y: 104, h: 128 };
const SILOS = [
  { name: 'NAS filer', sub: 'file shares', tools: ['filer console', 'its own capacity plan', 'filer support contract'] },
  { name: 'SAN array', sub: 'block volumes', tools: ['array console', 'LUN and zoning tickets', 'array support contract'] },
  { name: 'Object store', sub: 'backups and app data', tools: ['object store console', 'its own capacity plan', 'a third support contract'] },
];
const JOBS = ['Capacity planning', 'Upgrades', 'Data protection', 'Ransomware defense', 'Monitoring', 'Support'];
const SVCS = [
  { name: 'Files', sub: 'SMB and NFS shares', who: 'A team', what: 'an SMB file share' },
  { name: 'Volumes', sub: 'iSCSI block volumes', who: 'A database host', what: 'an iSCSI block volume' },
  { name: 'Objects', sub: 'S3 buckets', who: 'A backup app', what: 'an S3 bucket with Object Lock' },
];
/** Three service tiles across the layer, 12 units apart and from the edges. */
const TW = (W - 4 * 12) / 3;
const tileX = (i: number) => 12 + i * (TW + 12);
const mid = (i: number) => tileX(i) + TW / 2;
const TILE = { y: LAYER.y + 12, h: 74 };
/** The users' cards end here; their data runs from here into each tile. */
const CARD_END = 84;
const NW = 150;
const nodeX = (k: number) => 24 + k * 166;
const CHIPS = ['copies on other nodes', 'self-healing', 'data efficiency'];
/** Scene 4: a fifth node joins, then LCM upgrades the nodes one at a time. */
const ADD_AT = S[3] + 1.5;
const LCM_AT = S[3] + 4;

const silo = (i: number): Box => ({ x: siloX(i) - 4, y: BOT.y - 8, w: SW + 8, h: BOT.h + 8 });
/** One user's card with the service tile under it. */
const user = (i: number): Box => ({ x: tileX(i) - 6, y: 0, w: TW + 12, h: TILE.y + TILE.h + 8 });
const band = (y: number, h: number): Box => ({ x: 0, y, w: W, h });

/** The camera takes the silos, the parts of the platform and its users one at a time, as they are named. */
export const SHOTS: Shot[] = [
  { at: 0 },
  { at: 1.9, box: silo(0), say: 'A NAS filer holds the file shares,' },
  { at: 3.4, box: silo(1), say: 'a SAN array the block volumes,' },
  { at: 4.9, box: silo(2), say: 'and an object store the backups and app data.' },
  { at: 6.4 },
  { at: 9.4, box: { x: siloX(0) - 4, y: 34, w: SW + 8, h: H - 34 }, say: 'Behind every silo the same work repeats:' },
  { at: 12.8, say: 'Three silos, six jobs each: 18 separate processes.' },
  { at: 18.4, box: band(LAYER.y, LAYER.h), say: 'Nutanix Unified Storage (NUS) serves Files (SMB and NFS), Volumes (iSCSI) and Objects (S3)' },
  { at: 20.4, box: band(BOT.y, BOT.h), say: 'from the Distributed Storage Fabric (DSF),' },
  { at: 22.4 },
  { at: 24.6, box: { x: 4, y: BOT.y + 106, w: 610, h: 44 }, say: 'All three inherit the DSF’s copies, self-healing and data efficiency.' },
  { at: 26.4, box: { x: nodeX(3) - 10, y: BOT.y + 26, w: 2 * NW + 36, h: 80 }, say: 'Capacity grows by adding nodes,' },
  { at: 28.2, box: band(BOT.y + 26, 80), say: 'and upgrades run through Life Cycle Manager (LCM) like the rest of the cluster.' },
  { at: 31.2 },
  { at: 34.6, box: user(0), say: 'A team’s SMB share,' },
  { at: 36.2, box: user(1), say: 'a database host’s iSCSI volume' },
  { at: 37.8, box: user(2), say: 'and a backup app’s S3 bucket with Object Lock' },
  { at: 39.6 },
  { at: 44, box: band(LAYER.y, LAYER.h), say: 'Data Lens watches Files and Objects for ransomware,' },
  { at: 46.5 },
];

function StorageDiagram({ t }: { t: number }) {
  const sc = phaseAt(S, t);
  const siloIn = (i: number) => ease(prog(t, 0.2 + i * 0.35, 0.9 + i * 0.35));
  const silosOut = 1 - ease(prog(t, S[2] + 0.6, SILOS_GONE));
  const jobIn = (row: number) => ease(prog(t, S[1] + 0.6 + row * 0.6, S[1] + 1.1 + row * 0.6));
  const layerIn = ease(prog(t, S[2] + 0.8, S[2] + 2.2));
  const fabricIn = ease(prog(t, S[2] + 1.8, S[2] + 3));
  const linkIn = (i: number) => ease(prog(t, S[2] + 3 + i * 0.3, S[2] + 3.6 + i * 0.3));
  const fifthIn = ease(prog(t, ADD_AT, ADD_AT + 1));
  const upgraded = (k: number) => sc === 3 && t >= LCM_AT + k * 0.7;
  const peopleIn = ease(prog(t, S[4], S[4] + 1));
  const tileOn = (i: number) => sc === 5 || (sc === 4 && t >= S[4] + 1 + i * 0.4);
  const lensIn = ease(prog(t, S[5] + 0.6, S[5] + 1.4));
  const ready = sc >= 3;

  return (
    <svg class="diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="A NAS filer, a SAN array and an object store each start out managed separately, with the same six jobs repeated for each. Nutanix Unified Storage arrives with Files, Volumes and Objects on one distributed storage fabric, which grows by a node and is upgraded node by node through LCM. A team gets an SMB share, a database host an iSCSI volume and a backup app an S3 bucket with Object Lock, and Data Lens watches Files and Objects for ransomware.">
     <Camera shots={SHOTS} w={W} h={H}>
      {/* the on-screen label for the first two scenes */}
      {sc < 2 && (
        <text x={W / 2} y={sc === 0 ? 150 : 24} text-anchor="middle" class="halo d-title" style={{ fontWeight: 600, opacity: sc === 0 ? ease(prog(t, 1.4, 2.4)) : 1 }}>
          {SCENES[sc].label}
        </text>
      )}

      {/* scene 2: the same jobs, repeated behind every silo */}
      {sc === 1 &&
        SILOS.map((s, i) =>
          JOBS.map((j, row) => (
            <g key={`${s.name}${j}`} style={{ opacity: jobIn(row) }}>
              <rect x={siloX(i) + 8} y={40 + row * 34} width={SW - 16} height={28} rx={3} class="sto-job" />
              <text class="d-sub" x={siloX(i) + 18} y={58 + row * 34}>
                {j}
              </text>
            </g>
          )),
        )}

      {/* scene 5 on: who uses the platform, each over its own protocol */}
      {sc >= 4 &&
        SVCS.map((s, i) => (
          <g key={s.who} style={{ opacity: peopleIn }}>
            <rect x={tileX(i)} y={8} width={TW} height={CARD_END - 8} class="sto-card" />
            <text class="d-title" x={tileX(i) + 14} y={36} style={{ fontWeight: 600 }}>
              {s.who}
            </text>
            <text x={tileX(i) + 14} y={60} class="muted d-label">
              gets {s.what}
            </text>
          </g>
        ))}

      {/* scene 3 on: the NUS layer, three services on one platform; its name sits under the tiles so the users' data has a clear path in */}
      {layerIn > 0 && (
        <g style={{ opacity: layerIn, transform: `translateY(${(1 - layerIn) * -20}px)` }}>
          <rect x={0} y={LAYER.y} width={W} height={LAYER.h} class="sto-layer" />
          {SVCS.map((s, i) => {
            const on = tileOn(i) ? ' on' : '';
            return (
              <g key={s.name}>
                <rect x={tileX(i)} y={TILE.y} width={TW} height={TILE.h} rx={4} class={`sto-tile${on}`} />
                <text x={tileX(i) + 14} y={TILE.y + 28} class={`d-title sto-tile-t${on}`}>
                  {s.name}
                </text>
                <text x={tileX(i) + 14} y={TILE.y + 50} class={`d-sub sto-tile-s${on}`}>
                  {i === 2 && sc === 5 ? 'S3 buckets · WORM' : s.sub}
                </text>
              </g>
            );
          })}
          <text class="d-title" x={12} y={LAYER.y + LAYER.h - 14} style={{ fontWeight: 650 }}>
            Nutanix Unified Storage
          </text>
          {lensIn > 0 && (
            <text x={W - 12} y={LAYER.y + LAYER.h - 14} text-anchor="end" class="ok-fill d-sub" style={{ fontWeight: 600, opacity: lensIn }}>
              ✓ Data Lens watches Files and Objects for ransomware
            </text>
          )}
        </g>
      )}
      {/* each user's data flowing into its service, drawn over the layer */}
      {SVCS.flatMap((s, i) => (tileOn(i) ? [<Stream key={s.name} path={[[mid(i), CARD_END], [mid(i), TILE.y]]} t={t} n={1} />] : []))}
      {SVCS.map((s, i) => linkIn(i) > 0 && <line key={s.name} x1={mid(i)} x2={mid(i)} y1={LAYER.y + LAYER.h} y2={LAYER.y + LAYER.h + (BOT.y - LAYER.y - LAYER.h) * linkIn(i)} class="wire" />)}

      {/* scenes 1–3: the silos, each with its own tools; they fade as NUS arrives */}
      {silosOut > 0 &&
        SILOS.map((s, i) => {
          const x = siloX(i);
          return (
            <g key={s.name} style={{ opacity: siloIn(i) * silosOut, transform: `translateY(${(1 - siloIn(i)) * 14}px)` }}>
              <rect x={x} y={BOT.y} width={SW} height={BOT.h} rx={6} class="sto-silo" />
              <text class="d-label" x={x + 14} y={BOT.y + 22} style={{ fontWeight: 600 }}>
                {s.name}
              </text>
              <text x={x + 14} y={BOT.y + 38} class="muted d-fine">
                {s.sub}
              </text>
              {s.tools.map((tool, n) => (
                <g key={tool} style={{ opacity: ease(prog(t, 1 + i * 0.3 + n * 0.15, 1.5 + i * 0.3 + n * 0.15)) }}>
                  {t >= 3 + i * 0.4 + n * 0.3 ? <circle cx={x + 22} cy={BOT.y + 66 + n * 22} r={4} class="sto-warn" /> : <circle cx={x + 22} cy={BOT.y + 66 + n * 22} r={2} class="sto-tick" />}
                  <text x={x + 36} y={BOT.y + 70 + n * 22} class="muted d-sub">
                    {tool}
                  </text>
                </g>
              ))}
            </g>
          );
        })}

      {/* scene 3 on: the distributed storage fabric under all three services */}
      {fabricIn > 0 && (
        <g style={{ opacity: fabricIn }}>
          <rect x={0} y={BOT.y} width={W} height={BOT.h} class="sto-dsf" />
          <text class="d-label" x={12} y={BOT.y + 20} style={{ fontWeight: 600 }}>
            Distributed Storage Fabric
          </text>
          {sc === 3 && t >= ADD_AT && (
            <text x={W - 12} y={BOT.y + 20} text-anchor="end" class="sto-ink d-sub" style={{ fontWeight: 600 }}>
              {t >= LCM_AT ? 'LCM upgrades one node at a time' : '+ a node: more capacity'}
            </text>
          )}
          {Array.from({ length: t >= ADD_AT ? 5 : 4 }, (_, k) => (
            <g key={k} style={k === 4 ? { opacity: fifthIn, transform: `translateX(${(1 - fifthIn) * 30}px)` } : undefined}>
              <rect x={nodeX(k)} y={BOT.y + 34} width={NW} height={62} rx={4} class={`sto-node${upgraded(k) ? ' up' : ''}`} />
              <text x={nodeX(k) + 10} y={BOT.y + 54} class="d-sub" style={{ fontWeight: 600 }}>
                Node {k + 1}
              </text>
              {upgraded(k) && (
                <text x={nodeX(k) + NW - 10} y={BOT.y + 54} text-anchor="end" class="ok-fill d-fine" style={{ fontWeight: 600 }}>
                  ✓ upgraded
                </text>
              )}
              {[0, 1, 2].map((d) => (
                <rect key={d} x={nodeX(k) + 10 + d * 42} y={BOT.y + 64} width={34} height={22} rx={3} class="sto-drive" />
              ))}
            </g>
          ))}
          {CHIPS.map((c, k) => (
            <g key={c}>
              <rect x={12 + k * 200} y={BOT.y + 112} width={188} height={30} rx={3} class={`sto-pill${ready ? ' on' : ''}`} />
              <text x={24 + k * 200} y={BOT.y + 132} class={`${ready ? 'ok-fill' : 'muted'} d-sub`} style={{ fontWeight: 600 }}>
                {ready ? `✓ ${c}` : c}
              </text>
            </g>
          ))}
        </g>
      )}
     </Camera>
    </svg>
  );
}

// What NUS also brings that has no scene of its own (facts REV-1, TIER-4).
const ALSO = [
  { k: 'Encrypted NFS', text: 'Files 5.4 adds encrypted NFS shares.' },
  { k: 'No load balancer VMs', text: 'Objects 5.4 removes them from supported AHV deployments.' },
  { k: 'Tiering', text: 'Lifecycle rules tier old objects to a public cloud or another S3-compatible store. Validate your release and the endpoint first.' },
];

function Also() {
  return (
    <section class="sto-also">
      <h2 class="side-sec-h">Also in NUS</h2>
      <ul>
        {ALSO.map((a) => (
          <li key={a.k}>
            <b>{a.k}</b>
            <p>{a.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OverviewView() {
  // The still frame (print, reduced motion): late in scene 4, once LCM has upgraded all five nodes.
  const clock = useClock({ rate: 1, duration: END, keys: true, poster: S[3] + 7.5, steps: STEPS });
  const t = clock.t;
  const sc = phaseAt(S, t);
  const scene = SCENES[sc];
  const systems = sc < 2 ? 3 : 1;
  return (
    <Show
      clock={clock}
      side={<Also />}
      foot={
        <>
          <Follow tone={scene.tone} k={scene.k}>
            <Caption text={scene.text} shots={SHOTS} t={t} />
          </Follow>
          <Kpis
            items={[
              { k: 'Storage systems', v: systems, tone: systems > 1 ? 'warn' : 'ok', sub: sc === 1 ? '18 separate processes' : systems > 1 ? 'filer, SAN array, object store' : 'Nutanix Unified Storage' },
              { k: 'Protocols', v: 4, sub: 'SMB, NFS, iSCSI, S3' },
              { k: 'Upgrades', v: sc >= 3 ? 'Through LCM' : 'Per system', tone: sc >= 3 ? 'ok' : 'warn', sub: sc >= 3 ? 'like the rest of the cluster' : 'each silo its own way' },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <StorageDiagram t={t} />
      </div>
      <Legend
        items={
          t < SILOS_GONE
            ? [
                { color: 'var(--muted)', label: 'Each silo’s own tools' },
                { color: 'var(--warn)', label: 'An issue in one of them' },
              ]
            : [
                { color: 'var(--ink)', label: 'Nutanix Unified Storage' },
                { color: 'var(--flow)', label: 'Data from teams, hosts and apps' },
              ]
        }
      />
      <PlayBar
        clock={clock}
        label="Unified Storage overview animation"
        extra={<Illus why="A simplified story. The three silos stand for separate storage systems in general, not particular products. NUS runs on the same clusters as your VMs or on dedicated storage clusters. Volumes for hosts outside the cluster need NCI Pro or higher, or NUS Pro. Data Lens has its own license; Data Lens On-Prem covers Objects 5.4 or later." />}
      />
    </Show>
  );
}
