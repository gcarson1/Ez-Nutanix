// Cloud Manager, Overview tab: the whole product as one story. Four jobs in four tools become one place, and
// one app, the online store, is ordered, watched, paid for and protected. Claims: docs/facts.md NCM-OV-1, NCM-SEC-1.
import { orderCost, orderVcpu, runwayDays } from '../../../engine/ncm';
import { Camera, Caption } from '../../components/camera';
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar } from '../../components/controls';
import { Kpis, Show, phaseAt } from '../../components/show';
import { Fly, type Pt } from '../../components/trail';
import { Card, H, In, Panel, REPLATFORM, T, W, at, inAt, tell, usd } from './parts';

const CX = [20, 252, 484, 732];
const CW = 220;
const CY = 56;
const CH = 156;
const card = (i: number) => at(CX[i] - 8, 12, CW + 16, 212);
const STORE = at(308, 268, 344, 124);

export const { steps: STEPS, starts: S, shots: SHOTS } = tell([
  { tone: 'warn', k: 'Four jobs, four tools', say: [
    [0, null, 'Every app needs the same four things. Someone has to get it running, keep it healthy, know what it costs and keep it safe.'],
    [6.6, null, 'In many companies each job has its own tool and its own team, and nobody sees the whole picture.'],
  ] },
  { tone: 'ink', k: 'One place', say: [
    [10, null, 'Nutanix Cloud Manager brings building, operating and governing into one place, for your Nutanix and VMware sites.'],
    [15.4, card(3), 'Security Central adds the safety checks. It comes with the top license and runs as its own cloud service.'],
  ] },
  { tone: 'flow', k: 'Build', say: [
    [19, null, 'Follow one app, the online store.'],
    [21, card(0), 'A team orders it from the Store, inside the limits you set,'],
    [23.4, STORE, 'and it builds itself the same way every time.'],
  ] },
  { tone: 'flow', k: 'Operate', say: [
    [29, null, 'Now it has to stay healthy.'],
    [31, card(1), 'Intelligent Operations notices an odd spike at 3 a.m., and a ticket is opened before the day starts.'],
    [35.6, card(1), 'It also shows when you will run out of room, so you can plan the next purchase.'],
  ] },
  { tone: 'flow', k: 'Govern', say: [
    [40, null, 'The app also has to be paid for and protected.'],
    [41.8, card(2), 'Cost Governance shows what the store costs its team, and warns them before they pass their budget.'],
    [45.6, card(3), 'Security Central finds the gaps and helps fence the app off from everything it does not need.'],
  ] },
  { tone: 'ok', k: 'The whole story', say: [
    [51, null, 'One app, from the first order to the monthly bill, with nothing falling between teams.'],
    [56, null, 'Each tool has its own tab above that shows how it works.'],
  ] },
]);
export const END = 61;

const JOBS: { job: string; tool: string; how: string; ncm: string; part: string; got: [number, string, 'ok' | 'warn'][] }[] = [
  { job: 'Get it running', tool: 'Ticket queue', how: 'Waits for a free admin', ncm: 'Self-Service', part: 'Build', got: [[21.4, '✓ Ordered from the Store', 'ok'], [22.6, '✓ Inside its limits', 'ok']] },
  { job: 'Keep it healthy', tool: 'Monitoring screen', how: 'Shows one site', ncm: 'Intelligent Operations', part: 'Operate', got: [[31.6, '! Odd spike at 3 a.m.', 'warn'], [33.4, '✓ Ticket opened', 'ok'], [36, `✓ ${Math.round(runwayDays('Memory'))} days of room left`, 'ok']] },
  { job: 'Know what it costs', tool: 'Spreadsheet', how: 'Filled in by hand', ncm: 'Cost Governance', part: 'Govern', got: [[42.2, `✓ ${usd(orderCost(orderVcpu('Medium')))} a month`, 'ok'], [43.4, '✓ Under budget', 'ok']] },
  { job: 'Keep it safe', tool: 'Audit checklist', how: 'Checked now and then', ncm: 'Security Central', part: 'Govern', got: [[46, '✓ Problems found, fixed', 'ok'], [47.2, '✓ Fenced off', 'ok']] },
];
/** When each tool is at work on the store: its line is drawn then. */
const ACT = [[20, 28], [30, 39], [41, 50], [45, 50]];
const DOWN = [256, 242, 242, 256];
const WIRE: Pt[][] = CX.map((x, i) => [[x + CW / 2, i < 3 ? 224 : CY + CH], [x + CW / 2, DOWN[i]], [[380, 450, 510, 580][i], DOWN[i]], [[380, 450, 510, 580][i], 276]]);

const statusAt = (t: number): [string, 'ok' | 'warn' | 'muted'] =>
  t < 10 ? ['Four people involved', 'muted'] : t < 18 ? ['', 'muted'] : t < 22.8 ? ['Not built yet', 'muted'] : t < 25 ? ['Being built', 'muted'] : t >= 31.6 && t < 33.6 ? ['! Something is off', 'warn'] : t < 51 ? ['✓ Running', 'ok'] : ['✓ Running, paid for, protected', 'ok'];

function Picture({ t }: { t: number }) {
  const ncm = inAt(t, 11, 1.2);
  const [status, tone] = statusAt(t);
  return (
    <svg class="diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Four jobs, each with its own tool, become one place: Nutanix Cloud Manager with Self-Service, Intelligent Operations and Cost Governance, and Security Central beside it as a cloud service. Below, one app on Site B, the online store, is ordered, watched, paid for and protected; Site A on Nutanix and Site C on VMware are managed from the same place.">
      <Camera shots={SHOTS} w={W} h={H}>
        {WIRE.map((path, i) => (
          <g key={i}>
            <Fly t={t} a={2 + i * 1.3} b={3.2 + i * 1.3} path={path} tone="ink" o={0.55} />
            <Fly t={t} a={ACT[i][0]} b={ACT[i][0] + 1.3} end={ACT[i][1]} path={path} />
            <Fly t={t} a={52 + i * 0.3} b={53.2 + i * 0.3} end={END} path={path} tone="ok" />
          </g>
        ))}
        {ncm > 0 && (
          <g style={{ opacity: ncm }}>
            <rect class="ncm-frame" x={8} y={12} width={708} height={212} rx={10} />
            <T x={20} y={41} s="title" b>
              Nutanix Cloud Manager
            </T>
            <T x={704} y={41} s="sub" c="muted" a="end">
              One place for all your sites
            </T>
            <T x={CX[3]} y={41} s="sub" c="muted">
              Works with it, from the cloud
            </T>
          </g>
        )}
        {JOBS.map((j, i) => {
          const x = CX[i] + 14;
          const swap = 12 + i * 0.7; // the old tool leaves, then the new one appears
          const busy = t >= ACT[i][0] && t < ACT[i][1];
          return (
            <g key={j.job}>
              <rect class={`node-box${busy ? ' ncm-busy' : ''}`} x={CX[i]} y={CY} width={CW} height={CH} />
              <T x={x} y={CY + 25} s="title">
                {j.job}
              </T>
              <g style={{ opacity: inAt(t, 1.6 + i * 1.3) * (1 - inAt(t, swap, 0.3)) }}>
                <T x={x} y={CY + 48} b>
                  {j.tool}
                </T>
                <T x={x} y={CY + 68} s="sub" c="muted">
                  {j.how}
                </T>
              </g>
              <g style={{ opacity: inAt(t, swap + 0.3) }}>
                <T x={x} y={CY + 48} b>
                  {j.ncm}
                </T>
                <T x={x} y={CY + 66} s="sub" c="muted">
                  {j.part}
                </T>
              </g>
              {j.got.map(([when, text, c], k) => (
                <In key={text} t={t} on={when}>
                  <T x={x} y={CY + 95 + k * 20} c={c} b>
                    {text}
                  </T>
                </In>
              ))}
            </g>
          );
        })}
        {([[8, 'Site A', 'Nutanix'], [668, 'Site C', 'VMware vCenter']] as const).map(([x, name, sub]) => (
          <g key={name}>
            <Panel x={x} y={276} w={284} h={112} title={name} sub={sub} />
            {Array.from({ length: 8 }, (_, k) => (
              <rect key={k} class="vm" x={x + 14 + k * 32} y={330} width={26} height={16} rx={4} />
            ))}
            <In t={t} on={30.6}>
              <T x={x + 14} y={373} c="ok" b>
                ✓ Watched too
              </T>
            </In>
          </g>
        ))}
        <Panel x={316} y={276} w={328} h={112} title="Site B" sub="Online store" />
        {['Web', 'App', 'Database'].map((name, i) => {
          const hot = i === 2 && t >= 31.6 && t < 33.6;
          const o = t < 19 ? 1 - inAt(t, 18, 0.8) : inAt(t, 22.8 + i * 0.4);
          return (
            <g key={name} style={{ opacity: o }}>
              <Card x={330 + i * 102} y={326} w={94} h={26} cls={hot ? 'ncm-hot' : t >= 47.2 ? 'ncm-safe' : ''} />
              <T x={377 + i * 102} y={343} a="middle">
                {name}
              </T>
            </g>
          );
        })}
        <T x={330} y={374} c={tone} b>
          {status}
        </T>
      </Camera>
    </svg>
  );
}

export function Overview() {
  const clock = useClock({ rate: 1, duration: END, keys: true, poster: END - 0.5, steps: paced(S, STEPS.map((s) => [s.k, s.text])) });
  const { t } = clock;
  const step = STEPS[phaseAt(S, t)];
  const [status, tone] = statusAt(t);
  return (
    <Show
      clock={clock}
      foot={
        <>
          <Follow tone={step.tone} k={step.k}>
            <Caption text={step.text} shots={SHOTS} t={t} />
          </Follow>
          <Kpis
            items={[
              { k: 'Online store', v: status.replace(/^[✓!] /, '') || '—', tone: tone === 'muted' ? 'neutral' : tone },
              { k: 'Sites in one place', v: t < 11 ? '—' : '3', sub: '2 Nutanix, 1 VMware vCenter' },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture t={t} />
      </div>
      <Legend
        items={[
          { color: 'var(--ink)', label: 'Separate tools' },
          { color: 'var(--flow)', label: 'At work on the store' },
          { color: 'var(--warn)', label: 'Needs a look' },
          { color: 'var(--ok)', label: 'Done' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Cloud Manager overview animation"
        extra={<Illus why={'The store, the sites and every number are examples; the tabs use the same ones. Features differ between Nutanix and VMware sites and by NCM edition.' + REPLATFORM} />}
      />
    </Show>
  );
}
