// Cloud Manager, AIOps tab: the whole of Intelligent Operations as one story, See → Predict → Act.
// Three sites in one list; a spike that leaves the learned range; the cluster's runway; a what-if plan;
// the plan closed with less waste and the node it recommends; a Playbook that answers the spike.
// The numbers come from src/engine/ncm.ts. Claims: docs/facts.md NCM-AI-1 to NCM-AI-6.
import { DAY_BAND, GOAL_DAYS, NODE_SHARE, RESOURCES, dayCpu, dayNormal, nodesFor, runwayDays, type Plan } from '../../../engine/ncm';
import { useNum } from '../../../state/route';
import { Camera, Caption, type Box, type Shot } from '../../components/camera';
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar, Slider, type Tone } from '../../components/controls';
import { Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { Fly, type Pt, type TrailTone } from '../../components/trail';

export const W = 960;
export const H = 400;
export const S = [0, 9, 18, 27, 35, 47];
export const END = 57;
const PLAN_SHOWN = 31.6; // the moment the what-if answer is on screen
const FIXED = 70;

const days = (vms: number, trimmed = 0, nodes = 0) => Math.round(runwayDays('Memory', { vms, trimmed, nodes }));
const nodeText = (n: number) => `${n} node${n === 1 ? '' : 's'}`;

export function stepsFor(vms: number): { tone: Tone | 'ink'; k: string; text: string }[] {
  return [
    { tone: 'ink', k: 'One view', text: 'Two sites here run Nutanix and one runs VMware. Intelligent Operations pulls their alerts, events and audits into one list, so nobody checks three consoles.' },
    { tone: 'bad', k: 'Spot the unusual', text: `It studies the past 21 days to learn the normal range for each VM. At 3 a.m. this database jumps far above it. That is recorded as an anomaly, and a policy you set turns it into an alert. A fixed ${FIXED}% alarm would have stayed silent.` },
    { tone: 'ink', k: 'See the runway', text: `It also looks ahead. The resource that runs out first sets the cluster’s runway. Here that is memory: full in ${days(0)} days. You can plan a purchase instead of rushing one.` },
    { tone: 'flow', k: 'Ask what if', text: `Now test a project before you say yes. The goal is 3 months of room, and the project needs ${vms} more VMs. The runway would drop from ${days(0)} days to ${days(vms)}. This is only a plan: nothing has been built.` },
    { tone: 'ok', k: 'Close the gap', text: `First it points out waste: idle VMs, and VMs given more than they use. Without that waste, the runway is ${days(vms, 1)} days. That still misses the goal, so it recommends what to add: ${nodeText(nodesFor(vms))}. You buy only what the plan needs.` },
    { tone: 'ok', k: 'Act on it', text: 'Now back to that 3 a.m. alert. A Playbook is a rule you build with little or no code: when this happens, check that, then do this. It opens a ticket and posts in Slack, even though nobody was watching.' },
  ];
}

const PX = 268;
const PW = 440;
const inPanel = (y: number, h: number): Box => ({ x: PX + 8, y, w: PW - 16, h });
const CHART = inPanel(136, 232);

export function shotsFor(vms: number): Shot[] {
  return [
    { at: 0, say: 'Two sites here run Nutanix and one runs VMware.' },
    { at: 3, say: 'Intelligent Operations pulls their alerts, events and audits into one list,' },
    { at: 7.6, say: 'so nobody checks three consoles.' },
    { at: S[1], say: 'It studies the past 21 days to learn the normal range for each VM.' },
    { at: 12.2, box: inPanel(64, 296), say: 'At 3 a.m. this database jumps far above it. That is recorded as an anomaly, and a policy you set turns it into an alert.' },
    { at: 15.6, say: `A fixed ${FIXED}% alarm would have stayed silent.` },
    { at: S[2], say: 'It also looks ahead.' },
    { at: 19.6, box: inPanel(62, 76), say: 'The resource that runs out first sets the cluster’s runway. Here that is memory:' },
    { at: 22.6, box: CHART, say: `full in ${days(0)} days.` },
    { at: 24.6, say: 'You can plan a purchase instead of rushing one.' },
    { at: S[3], say: `Now test a project before you say yes. The goal is 3 months of room, and the project needs ${vms} more VMs.` },
    { at: 30.2, box: CHART, say: `The runway would drop from ${days(0)} days to ${days(vms)}.` },
    { at: 32.6, say: 'This is only a plan: nothing has been built.' },
    { at: S[4], say: 'First it points out waste: idle VMs, and VMs given more than they use.' },
    { at: 38.8, box: CHART, say: `Without that waste, the runway is ${days(vms, 1)} days.` },
    { at: 41.2, box: CHART, say: `That still misses the goal, so it recommends what to add: ${nodeText(nodesFor(vms))}.` },
    { at: 44.4, say: 'You buy only what the plan needs.' },
    { at: S[5], say: 'Now back to that 3 a.m. alert. A Playbook is a rule you build with little or no code:' },
    { at: 49, box: inPanel(62, 306), say: 'when this happens, check that, then do this.' },
    { at: 52.6, say: 'It opens a ticket and posts in Slack, even though nobody was watching.' },
  ];
}

// ── the frame: sites on the left, what you get on the right ──
const SY = [12, 140, 268];
const SH = 116;
const SX = 12;
const SW = 184;
const CX = 780;
const mid = (i: number) => SY[i] + SH / 2;
const FROM: Pt[][] = SY.map((_, i) => [[SX + SW, mid(i)], [PX, mid(i)]]);
const TO: Pt[][] = SY.map((_, i) => [[PX + PW, mid(i)], [CX, mid(i)]]);

const SIGNALS = [
  { site: 1, kind: 'Alert', text: 'Disk latency is high', at: 1 },
  { site: 3, kind: 'Event', text: 'VM web-02 moved hosts', at: 1.7 },
  { site: 2, kind: 'Audit', text: 'An admin edited a policy', at: 2.4 },
  { site: 2, kind: 'Event: anomaly', text: 'Unusual CPU on db-07', at: 4.2, bad: true },
];

const FLOWS: { path: Pt[]; at: number; tone: TrailTone }[] = [
  ...SIGNALS.map((s) => ({ path: FROM[s.site - 1], at: s.at + 2, tone: (s.bad ? 'bad' : 'flow') as TrailTone })),
  { path: TO[0], at: 7, tone: 'ok' },
  { path: FROM[1], at: 11.4, tone: 'bad' },
  { path: TO[0], at: 13, tone: 'ok' },
  { path: FROM[1], at: 18.2, tone: 'flow' },
  { path: TO[1], at: 23.8, tone: 'ok' },
  { path: FROM[1], at: 28.4, tone: 'flow' },
  { path: TO[1], at: 30.8, tone: 'ok' },
  { path: TO[1], at: 44.4, tone: 'ok' },
  { path: TO[2], at: 53, tone: 'ok' },
];

const BOLD = { fontWeight: 600 };
const appear = (t: number, at: number) => ({ opacity: ease(prog(t, at, at + 0.4)) });

function Sites({ t, vms }: { t: number; vms: number }) {
  const planning = t >= S[3] && t < S[5];
  const trim = planning ? ease(prog(t, 36.5, 38.5)) : 0;
  const waste = planning && t >= S[4] + 0.4;
  const hot = t >= 12.4 && (t < S[2] || t >= S[5]);
  const note = hot ? { text: '✕ db-07', cls: 'bad-fill' } : planning && t >= 42 ? { text: `+${nodeText(nodesFor(vms))}`, cls: 'ok-fill' } : waste ? { text: '2 idle, 2 oversized', cls: 'warn-fill' } : null;
  return (
    <>
      {['Site A', 'Site B', 'Site C'].map((name, i) => (
        <g key={name}>
          <rect class="node-box" x={SX} y={SY[i]} width={SW} height={SH} />
          <text x={SX + 14} y={SY[i] + 23} class="d-title">
            {name}
          </text>
          <text x={SX + 14} y={SY[i] + 40} class="muted d-sub">
            {i === 2 ? 'VMware vCenter' : 'Prism Central'}
          </text>
          {i === 1 && note && (
            <text x={SX + SW - 14} y={SY[i] + 23} text-anchor="end" class={`${note.cls} d-sub`} style={BOLD}>
              {note.text}
            </text>
          )}
          {Array.from({ length: 8 }, (_, k) => {
            const idle = i === 1 && (k === 2 || k === 5);
            const big = i === 1 && (k === 3 || k === 6);
            const cls = i === 1 && k === 0 && hot ? 'bad-fill' : (idle || big) && waste ? 'warn-fill' : 'vm';
            return <rect key={k} class={cls} rx={4} x={SX + 14 + (k % 4) * 40} y={SY[i] + 52 + Math.floor(k / 4) * 21} width={big ? 34 - 15 * trim : 34} height={15} style={{ opacity: idle ? 1 - trim : 1 }} />;
          })}
          {i === 1 && planning && Array.from({ length: vms / 10 }, (_, k) => <rect key={k} class="ncm-plan" x={SX + 14 + k * 17.5} y={SY[1] + 95} width={13} height={12} rx={3} style={{ opacity: prog(t, 28 + k * 0.12, 28.3 + k * 0.12) }} />)}
        </g>
      ))}
    </>
  );
}

function Signals({ t }: { t: number }) {
  return (
    <>
      {SIGNALS.map((s, i) => (
        <g key={s.text} style={appear(t, s.at + 3.2)}>
          <rect class="bg3" x={PX + 16} y={68 + i * 76} width={PW - 32} height={66} rx={6} />
          <text x={PX + 30} y={95 + i * 76} class={`d-label${s.bad ? ' bad-fill' : ''}`} style={BOLD}>
            {s.kind}
          </text>
          <text x={PX + PW - 30} y={95 + i * 76} text-anchor="end" class="muted d-sub">
            Site {'ABC'[s.site - 1]}
          </text>
          <text x={PX + 30} y={116 + i * 76} class="muted d-sub">
            {s.text}
          </text>
        </g>
      ))}
    </>
  );
}

const DX = PX + 56;
const DW = PW - 80;
const hx = (h: number) => DX + (h / 24) * DW;
const cy = (v: number) => 80 + (1 - v / 100) * 226;
const line = (p: (readonly [number, number])[]) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
const HOURS = Array.from({ length: 49 }, (_, i) => i / 2);
const BAND = `${line([...HOURS.map((h) => [hx(h), cy(dayNormal(h) + DAY_BAND)] as const), ...[...HOURS].reverse().map((h) => [hx(h), cy(Math.max(0, dayNormal(h) - DAY_BAND))] as const)])}Z`;

function Spike({ t }: { t: number }) {
  const at = 4.2 * prog(t, 11, 12.8) + 19.8 * prog(t, 15, 17);
  const drawn = Array.from({ length: Math.floor(at * 10) + 1 }, (_, i) => [hx(i / 10), cy(dayCpu(i / 10))] as const);
  return (
    <>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={DX} x2={DX + DW} y1={cy(v)} y2={cy(v)} class="ncm-grid" />
          <text x={DX - 8} y={cy(v) + 4} text-anchor="end" class="muted d-sub">
            {v}%
          </text>
        </g>
      ))}
      {([[0, '12 a.m.', 'start'], [12, 'Noon', 'middle'], [24, '12 a.m.', 'end']] as const).map(([h, text, a]) => (
        <text key={h} x={hx(h)} y={cy(0) + 19} text-anchor={a} class="muted d-sub">
          {text}
        </text>
      ))}
      <text x={DX} y={cy(0) + 41} class="muted d-sub">
        CPU on database VM db-07, one day
      </text>
      <g style={appear(t, 9.4)}>
        <path d={BAND} class="ncm-band" />
        <text x={hx(13.5)} y={cy(10)} text-anchor="middle" class="d-sub">
          Normal for this VM
        </text>
      </g>
      <line x1={DX} x2={DX + DW} y1={cy(FIXED)} y2={cy(FIXED)} class="ncm-fixed" />
      <text x={DX + DW} y={cy(FIXED) - 7} text-anchor="end" class="muted d-sub">
        Fixed {FIXED}% alarm
      </text>
      {at > 0 && <path d={line(drawn)} class="ncm-cpu" />}
      <g style={appear(t, 12.4)}>
        <circle cx={hx(3)} cy={cy(dayCpu(3))} r={7} class="bad-fill ncm-dot" />
        <text x={hx(3) - 8} y={cy(92)} class="bad-fill d-label" style={BOLD}>
          ✕ Unusual at 3 a.m.
        </text>
      </g>
      <text x={hx(3) - 8} y={cy(84)} class="d-label" style={{ ...BOLD, ...appear(t, 14) }}>
        Your policy raises an alert
      </text>
    </>
  );
}

const RX = PX + 20;
const RW = PW - 40;
const dx = (d: number) => RX + ((d + 50) / 150) * RW; // 50 days back to 100 ahead
const uy = (u: number) => 170 + (1 - (u - 30) / 120) * 160; // 30% to 150% of today's capacity

/** The plan as it stands at time `t`: how much of it has been drawn in. */
const planAt = (t: number, vms: number): Plan =>
  t >= S[5] ? {} : { vms: vms * ease(prog(t, 28.2, 30)), trimmed: ease(prog(t, 36.5, 39)), nodes: nodesFor(vms) * ease(prog(t, 42, 43.6)) };

function Runway({ t, vms }: { t: number; vms: number }) {
  const plan = planAt(t, vms);
  const { used, perDay, perVm, waste } = RESOURCES.Memory;
  const now = used + plan.vms! * perVm - plan.trimmed! * waste;
  const cap = 100 + plan.nodes! * NODE_SHARE;
  const d = runwayDays('Memory', plan);
  const past = -50 + 50 * ease(prog(t, 18.8, 20.2));
  const ahead = ease(prog(t, 20.6, 22.4));
  const stop = Math.min(d, 100) * ahead;
  const tone = t < S[3] ? 'ink' : plan.trimmed ? 'ok' : 'flow';
  return (
    <>
      {(Object.keys(RESOURCES) as (keyof typeof RESOURCES)[]).map((r, i) => {
        const rd = runwayDays(r, plan);
        const first = r === 'Memory';
        const y = 72 + i * 22;
        return (
          <g key={r} class="d-label">
            <text x={RX} y={y + 11} class={first ? '' : 'muted'} style={first ? BOLD : undefined}>
              {r}
            </text>
            <rect class="bg3" x={RX + 70} y={y + 2} width={240} height={10} rx={3} />
            <rect class={first ? 'ink-fill' : 'ss-used'} x={RX + 70} y={y + 2} width={240 * Math.min(1, rd / 200) * ease(prog(t, 18.4, 19.4))} height={10} rx={3} />
            <text x={RX + RW} y={y + 11} text-anchor="end" class={first ? '' : 'muted'} style={first ? BOLD : undefined}>
              {Math.round(rd)} days
            </text>
          </g>
        );
      })}
      {plan.nodes! > 0 && <line x1={RX} x2={RX + RW} y1={uy(100)} y2={uy(100)} class="ncm-grid" />}
      <line x1={RX} x2={RX + RW} y1={uy(30)} y2={uy(30)} class="ncm-grid" />
      <line x1={dx(0)} x2={dx(0)} y1={uy(100)} y2={uy(30)} class="ncm-grid" />
      <text x={RX} y={uy(30) + 18} class="muted d-sub">
        Past
      </text>
      <text x={dx(0)} y={uy(30) + 18} text-anchor="middle" class="muted d-sub">
        Today
      </text>
      <text x={RX + RW} y={uy(30) + 18} text-anchor="end" class="muted d-sub">
        100 days
      </text>
      <g style={appear(t, 27.3)}>
        <line x1={dx(GOAL_DAYS)} x2={dx(GOAL_DAYS)} y1={uy(cap)} y2={uy(30)} class="ncm-goal" />
        <text x={dx(GOAL_DAYS) - 7} y={uy(30) - 9} text-anchor="end" class="ok-fill d-label" style={BOLD}>
          Goal: 3 months
        </text>
      </g>
      <line x1={RX} x2={RX + RW} y1={uy(cap)} y2={uy(cap)} class="ss-limit" />
      <text x={RX} y={uy(cap) - 8} class="d-label" style={BOLD}>
        Memory full
      </text>
      {past > -50 && <path d={line([[dx(-50), uy(used - 50 * perDay)], [dx(past), uy(used + past * perDay)]])} class="ncm-cpu ncm-use" />}
      {(plan.vms! > 0 || plan.trimmed! > 0) && (
        <>
          <path d={line([[dx(0), uy(used)], [dx(days(0)), uy(100)]])} class="ncm-before" />
          <path d={line([[dx(0), uy(used)], [dx(0), uy(now)]])} class={`ncm-run ${tone}`} />
        </>
      )}
      {ahead > 0 && <path d={line([[dx(0), uy(now)], [dx(stop), uy(now + stop * perDay)]])} class={`ncm-run ${tone}`} />}
      {ahead === 1 && d <= 100 && <circle cx={dx(d)} cy={uy(cap)} r={7} class={`ncm-dot ncm-end ${tone}`} />}
      {ahead === 1 && (
        <text x={d > 100 ? RX + RW : Math.max(dx(d), dx(0) + 12)} y={uy(cap) - 13} text-anchor={d > 100 ? 'end' : 'middle'} class={`d-title ncm-end ${tone}`} style={BOLD}>
          {Math.round(d)} days{d > 100 && ' →'}
        </text>
      )}
    </>
  );
}

const BOOK = [
  { k: 'When', text: 'Anomaly alert arrives', done: 'db-07, 3 a.m.', cls: 'bad-fill', at: 47.6 },
  { k: 'Check', text: 'Wait 10 minutes. Still going?', done: '✓ Yes', cls: 'ok-fill', at: 49.6 },
  { k: 'Do', text: 'Send to ServiceNow and Slack', done: '✓ Both sent', cls: 'ok-fill', at: 51.6 },
];

function Playbook({ t }: { t: number }) {
  return (
    <>
      {BOOK.map((b, i) => {
        const y = 72 + i * 102;
        return (
          <g key={b.k}>
            {i > 0 && <Fly t={t} a={b.at - 0.7} b={b.at + 0.2} path={[[PX + PW / 2, y - 30], [PX + PW / 2, y]]} />}
            <g style={appear(t, b.at)}>
              <rect class="bg3" x={PX + 16} y={y} width={PW - 32} height={72} rx={6} />
              <text x={PX + 30} y={y + 27} class="ncm-ink d-label" style={BOLD}>
                {b.k}
              </text>
              <text x={PX + 30} y={y + 51} class="d-label">
                {b.text}
              </text>
              {t >= b.at + 0.8 && (
                <text x={PX + PW - 30} y={y + 51} text-anchor="end" class={`${b.cls} d-label`} style={BOLD}>
                  {b.done}
                </text>
              )}
            </g>
          </g>
        );
      })}
    </>
  );
}

function Results({ t, vms }: { t: number; vms: number }) {
  const n = nodesFor(vms);
  const cards: { k: string; rows: [number, string][] }[] = [
    { k: 'See', rows: [[7.9, '3 sites, 1 list'], [14, '3 a.m. spike found']] },
    { k: 'Predict', rows: [[24.6, `Full in ${days(0)} days`], [PLAN_SHOWN, `+${vms} VMs: ${days(vms)} days`], [41, `Less waste: ${days(vms, 1)} days`], [45.2, `+${nodeText(n)}: ${days(vms, 1, n)} days`]] },
    { k: 'Act', rows: [[54, 'Ticket opened'], [54.6, 'Team told in Slack']] },
  ];
  return (
    <>
      {cards.map((c, i) => (
        <g key={c.k}>
          <rect class="node-box" x={CX} y={SY[i]} width={W - 12 - CX} height={SH} />
          <text x={CX + 14} y={SY[i] + 23} class={`d-title${t < c.rows[0][0] ? ' muted' : ''}`}>
            {c.k}
          </text>
          {c.rows.map(([at, text], j) => (
            <text key={j} x={CX + 14} y={SY[i] + 45 + j * 19} class="ok-fill d-label" style={{ ...BOLD, ...appear(t, at) }}>
              {text}
            </text>
          ))}
        </g>
      ))}
    </>
  );
}

const SUBS = ['Every site in one list', 'Learns the normal range', 'When does Site B’s cluster fill up?', 'When does Site B’s cluster fill up?', 'When does Site B’s cluster fill up?', 'A Playbook responds'];

function Picture({ t, vms, phase }: { t: number; vms: number; phase: number }) {
  return (
    <svg
      class="diagram"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Three sites, two on Nutanix and one on VMware, feed one Intelligent Operations panel. It flags an unusual 3 a.m. spike, forecasts that Site B’s cluster is full in ${days(0)} days, tests ${vms} more VMs against a 3-month goal, recommends less waste and ${nodeText(nodesFor(vms))}, and runs a Playbook. Results collect under See, Predict and Act.`}
    >
      <Camera shots={shotsFor(vms)} w={W} h={H}>
        {FLOWS.map((f, i) => (
          <Fly key={i} t={t} a={f.at} b={f.at + 1.1} path={f.path} tone={f.tone} />
        ))}
        <Sites t={t} vms={vms} />
        <rect class="node-box" x={PX} y={12} width={PW} height={H - 24} />
        <text x={PX + 16} y={36} class="d-title">
          Intelligent Operations
        </text>
        <text x={PX + 16} y={54} class="muted d-sub">
          {SUBS[phase]}
        </text>
        {phase === 0 && <Signals t={t} />}
        {phase === 1 && <Spike t={t} />}
        {phase >= 2 && phase <= 4 && <Runway t={t} vms={vms} />}
        {phase === 5 && <Playbook t={t} />}
        <Results t={t} vms={vms} />
      </Camera>
    </svg>
  );
}

export function AiOps() {
  const [raw, setVms] = useNum('vms', 50, 10, 90);
  const vms = Math.round(raw / 10) * 10; // a typed link can hold any number
  const steps = stepsFor(vms);
  const clock = useClock({ rate: 1, duration: END, keys: true, poster: END - 0.5, steps: paced(S, steps.map((s) => [s.k, s.text])) });
  const { t } = clock;
  const phase = phaseAt(S, t);
  const step = steps[phase];
  const runway = Math.round(runwayDays('Memory', planAt(t, vms)));
  const seen = t >= 12.4;
  return (
    <Show
      clock={clock}
      top={
        <label class="choice ncm-what">
          <span class="choice-l">What if we add {vms} VMs?</span>
          <Slider
            label="VMs to add in the what-if plan"
            min={10}
            max={90}
            step={10}
            value={vms}
            onChange={(v) => {
              setVms(v);
              // outside the plan's own steps the change would not show, so go to its answer
              if (t < PLAN_SHOWN || t >= S[5]) {
                clock.pause();
                clock.seek(PLAN_SHOWN);
              }
            }}
          />
        </label>
      }
      foot={
        <>
          <Follow tone={step.tone} k={step.k}>
            <Caption text={step.text} shots={shotsFor(vms)} t={t} />
          </Follow>
          <Kpis
            items={[
              { k: '3 a.m. spike', v: seen ? 'Flagged' : '—', tone: seen ? 'bad' : 'neutral', sub: seen ? `a fixed ${FIXED}% alarm stays silent` : undefined },
              { k: 'Site B runway', v: t < 22.4 ? '—' : `${runway} days`, tone: t < S[3] || t >= S[5] ? 'neutral' : runway >= GOAL_DAYS ? 'ok' : 'warn', sub: t < S[3] || t >= S[5] ? 'until memory is full, today' : 'in the plan; the goal is 90' },
              { k: 'Learned from', v: '21 days', sub: 'of history, per VM' },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture t={t} vms={vms} phase={phase} />
      </div>
      <Legend
        items={[
          { color: 'var(--ink-line)', label: 'Normal range (learned)' },
          { color: 'var(--bad)', label: 'Unusual' },
          { color: 'var(--flow)', label: 'Planned VMs' },
          { color: 'var(--warn)', label: 'Idle or oversized VM' },
          { color: 'var(--ok)', label: 'What you get' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Intelligent Operations animation"
        extra={<Illus why="Example sites, VMs and numbers; Site B is a four-node cluster and its use grows in a straight line. Intelligent Operations learns from your own history, seasons included, and how much memory less waste wins back depends on your VMs. One list across sites needs NCM 2.x. NCM is being re-platformed, so check what your release runs and where." />}
      />
    </Show>
  );
}
