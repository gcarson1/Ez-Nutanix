// Cloud Manager, Cost tab: the platform's full cost becomes rates, the VMs are sorted by owner, each team
// gets a bill, a budget alert goes out early, and removing idle VMs lowers the next bill.
// The numbers come from src/engine/ncm.ts. Claims: docs/facts.md NCM-COST-1 to NCM-COST-4, COST-1, COST-4.
import { COST_CENTERS, COST_HEADS, COST_RATES, COST_TOTAL, EXAMPLE_VM, VM_COST, crossDay, monthlyCost, type Usage } from '../../../engine/ncm';
import { useNum } from '../../../state/route';
import { Camera, Caption } from '../../components/camera';
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar, Slider } from '../../components/controls';
import { Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { Fly } from '../../components/trail';
import { Card, H, In, Panel, REPLATFORM, T, TIER_TIP, W, at, inAt, tell, usd } from './parts';

export const END = 61;
export const IDLE = 10;
const MONTH = 30;
const ALERT = 0.8;
const BILLS = COST_CENTERS.map((c) => monthlyCost(c, COST_RATES));
const DEV = COST_CENTERS.findIndex((c) => c.project === 'Dev-test');
const DEV_BILL = BILLS[DEV];
const BUDGET = COST_CENTERS[DEV].budget;
const ALERT_DAY = Math.ceil(crossDay(DEV_BILL, BUDGET, 'warn', MONTH, undefined, ALERT) ?? MONTH);
const nextBill = (removed: number) => DEV_BILL - removed * VM_COST;

const SUMS = at(12, 12, 216, 376);
const TEAMS = at(592, 12, 356, 376);

export function storyOf(removed: number) {
  const next = nextBill(removed);
  return tell([
    { tone: 'ink', k: 'Add up the real cost', say: [
      [0, null, 'A server costs more than its price tag.'],
      [2.4, SUMS, 'Cost Governance adds up hardware, software, people, power and space, services and telecom.'],
      [7.2, null, 'It starts with industry averages, and you put in your own numbers.'],
    ] },
    { tone: 'ink', k: 'Turn it into rates', say: [
      [10, at(276, 12, 268, 156), 'It turns that total into a price for each piece: CPU, memory and storage.'],
      [15, at(276, 170, 268, 148), `So every VM has a price. This one costs ${usd(VM_COST)} a month, based on what it was given, even if it sits idle.`],
    ] },
    { tone: 'flow', k: 'Sort by owner', say: [
      [20, null, 'Next, it sorts your VMs into cost centers, one for each team, using the labels you already put on them.'],
      [25.4, at(592, 218, 356, 90), 'VMs without a label get their own line, so nothing hides.'],
    ] },
    { tone: 'ink', k: 'Give each team a bill', say: [
      [29, TEAMS, 'Now each team can see what it costs.'],
      [33.2, null, `The bills add up to the full ${usd(COST_TOTAL)}. Share them as a report, or use them to charge each team.`],
    ] },
    { tone: 'warn', k: 'Catch it early', say: [
      [38, null, `Dev-test has a budget of ${usd(BUDGET)} a month.`],
      [40, at(592, 12, 356, 244), `On day ${ALERT_DAY} it passes ${ALERT * 100}% and an email goes out, while there is still time to act.`],
      [45.4, at(592, 60, 356, 250), `At this pace the month ends at ${usd(DEV_BILL)}.`],
    ] },
    { tone: next <= BUDGET ? 'ok' : 'warn', k: 'Cut the waste', say: [
      [49, at(276, 166, 268, 176), `Intelligent Operations lists the VMs nobody is using. Dev-test removes ${removed || 'none'}.`],
      [54, at(592, 256, 356, 120), removed ? `Next month’s bill drops to ${usd(next)}${next <= BUDGET ? ', back under budget.' : ', which is still over budget.'}` : `Next month’s bill stays at ${usd(next)}, over budget.`],
      [57.4, null, removed ? 'The servers still cost the same, but that room is free for the next project, so you can wait to buy more.' : 'Move the slider to see what removing them would save.'],
    ] },
  ]);
}

const S = storyOf(0).starts;
const SUBS = ['', 'Turns cost into rates', 'Sorts VMs by owner', 'Adds up each bill', 'Watches the budget', 'Shows what a change saves'];
const GX = 290; // inside the middle panel
const BX = 608; // inside the bills panel
const BW = 324;
const rowY = (i: number) => 86 + i * 54;

/** What a VM or a team was given, priced line by line. */
function Bill({ title, u, name }: { title: string; u: Pick<Usage, 'vcpu' | 'memGB' | 'tb'>; name: string }) {
  const n = (v: number) => v.toLocaleString('en-US');
  const lines: [string, number][] = [
    [`${n(u.vcpu)} vCPU`, u.vcpu * COST_RATES.vcpuMonth],
    [`${n(u.memGB)} GB memory`, u.memGB * COST_RATES.memGBMonth],
    [`${n(u.tb * 1000)} GB storage`, u.tb * COST_RATES.tbMonth],
  ];
  return (
    <>
      <T x={GX} y={194} b>
        {title}
      </T>
      <Card x={GX} y={204} w={240} h={104} />
      {lines.map(([k, v], i) => (
        <g key={i}>
          <T x={GX + 12} y={226 + i * 21} c="muted">
            {k}
          </T>
          <T x={GX + 228} y={226 + i * 21} a="end">
            {usd(v)}
          </T>
        </g>
      ))}
      <T x={GX + 12} y={296} b>
        {name}
      </T>
      <T x={GX + 228} y={296} a="end" b>
        {usd(monthlyCost(u, COST_RATES))}
      </T>
    </>
  );
}

/** One block is 20 vCPU of VMs; the order they leave in is mixed, as on a real cluster. */
const PER = 20;
const OWNERS = [0, 2, 1, 0, 1, 2, 0, 1, 2, 0, 0, 1, 2, 0, 2, 1, 0, 2, 0, 1, 3, 2, 1, 0, 2];
const BLOCKS = OWNERS.map((own, i) => ({ own, nth: OWNERS.slice(0, i).filter((o) => o === own).length }));

function Blocks({ t }: { t: number }) {
  return (
    <In t={t} on={20.3} off={29.6}>
      {BLOCKS.map(({ own, nth }, i) => {
        const p = ease(prog(t, 22 + i * 0.12, 23 + i * 0.12));
        const [x0, y0] = [GX + (i % 5) * 48, 186 + Math.floor(i / 5) * 28];
        const [x1, y1] = [BX + 1 + nth * 35.5, rowY(own) + 11];
        return <rect key={i} class={own === 3 ? 'warn-fill' : 'flow-fill'} x={x0 + (x1 - x0) * p} y={y0 + (y1 - y0) * p} width={42 - 10 * p} height={22 - 10 * p} rx={3} />;
      })}
      <T x={GX} y={350} s="sub" c="muted">
        1 block = {PER} vCPU of VMs
      </T>
    </In>
  );
}

const CX = BX + 48;
const CW = BW - 48;
const cx = (d: number) => CX + (d / MONTH) * CW;
const cy = (v: number) => 78 + (1 - v / 13000) * 148;

function Budget({ t, removed }: { t: number; removed: number }) {
  const day = ALERT_DAY * ease(prog(t, 40, 43.8));
  const rest = ease(prog(t, 45, 46.4));
  const next = nextBill(removed);
  const shown = next + (DEV_BILL - next) * (1 - ease(prog(t, 54.6, 55.8)));
  const spend = (d: number) => (DEV_BILL / MONTH) * d;
  const bar = (y: number, k: string, v: number, over: boolean) => (
    <>
      <T x={BX} y={y} b>
        {k}
      </T>
      <T x={BX + BW} y={y} a="end" b c={over ? 'bad' : 'ok'}>
        {usd(v)}
      </T>
      <rect class="ncm-track" x={BX} y={y + 8} width={BW} height={13} rx={3} />
      <rect class={over ? 'bad-fill' : 'ok-fill'} x={BX} y={y + 8} width={(BW * v) / 13000} height={13} rx={3} />
    </>
  );
  const mark = BX + (BW * BUDGET) / 13000;
  return (
    <In t={t} on={38.2}>
      <T x={606} y={36} s="title">
        Dev-test
      </T>
      <T x={606} y={53} s="sub" c="muted">
        Spend this month
      </T>
      {[0, 5000, 10000].map((v) => (
        <g key={v}>
          <line class="ncm-grid" x1={CX} x2={CX + CW} y1={cy(v)} y2={cy(v)} />
          <T x={CX - 8} y={cy(v) + 4} a="end" s="sub" c="muted">
            ${v ? `${v / 1000}k` : 0}
          </T>
        </g>
      ))}
      <T x={CX} y={cy(0) + 18} s="sub" c="muted">
        Day 1
      </T>
      <T x={CX + CW} y={cy(0) + 18} a="end" s="sub" c="muted">
        Day 30
      </T>
      <line class="ncm-limit" x1={CX} x2={CX + CW} y1={cy(BUDGET)} y2={cy(BUDGET)} />
      <T x={CX + 4} y={cy(BUDGET) - 7} b>
        Budget
      </T>
      <line class="ncm-alert" x1={CX} x2={CX + CW} y1={cy(BUDGET * ALERT)} y2={cy(BUDGET * ALERT)} />
      <T x={CX + 4} y={cy(BUDGET * ALERT) + 17} c="warn" b>
        Alert at {ALERT * 100}%
      </T>
      {rest > 0 && <path class="ncm-pace" d={`M${cx(ALERT_DAY)} ${cy(spend(ALERT_DAY))}L${cx(ALERT_DAY + (MONTH - ALERT_DAY) * rest)} ${cy(spend(ALERT_DAY + (MONTH - ALERT_DAY) * rest))}`} />}
      {day > 0.2 && <path class="ncm-run ink" d={`M${cx(0)} ${cy(0)}L${cx(day)} ${cy(spend(day))}`} />}
      {t >= 43.8 && <circle class="warn-fill ncm-dot" cx={cx(ALERT_DAY)} cy={cy(spend(ALERT_DAY))} r={7} />}
      <In t={t} on={46.2}>
        {bar(278, 'On pace for', DEV_BILL, true)}
        <line class="ncm-limit" x1={mark} x2={mark} y1={282} y2={t >= 54.2 ? 349 : 303} />
        <T x={mark} y={t >= 54.2 ? 365 : 319} s="sub" c="muted" a="middle">
          Budget
        </T>
      </In>
      <In t={t} on={54.2}>
        {bar(324, 'Next month', shown, shown > BUDGET)}
      </In>
    </In>
  );
}

function Picture({ t, removed, phase }: { t: number; removed: number; phase: number }) {
  const next = nextBill(removed);
  return (
    <svg
      class="diagram"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`The platform’s full cost of ${usd(COST_TOTAL)} a month becomes rates for CPU, memory and storage, then a bill for each team. Dev-test passes ${ALERT * 100}% of its ${usd(BUDGET)} budget on day ${ALERT_DAY} and is on pace for ${usd(DEV_BILL)}. Idle VMs removed: ${removed}; next month’s bill is ${usd(next)}.`}
    >
      <Camera shots={storyOf(removed).shots} w={W} h={H}>
        <Panel x={12} w={216} title="The full cost" sub="Every month" />
        {COST_HEADS.map((h, i) => (
          <In key={h.k} t={t} on={1 + i * 0.95}>
            <T x={26} y={82 + i * 38}>
              {h.k}
            </T>
            <T x={214} y={82 + i * 38} a="end" b>
              {usd(h.v)}
            </T>
            <rect class="ncm-track" x={26} y={89 + i * 38} width={188} height={8} rx={2} />
            <rect class={i < 2 ? 'ink-fill' : 'ncm-soft'} x={26} y={89 + i * 38} width={(188 * h.v) / COST_HEADS[0].v} height={8} rx={2} />
          </In>
        ))}
        <In t={t} on={7}>
          <line class="ncm-grid" x1={26} x2={214} y1={318} y2={318} />
          <T x={26} y={346} s="title">
            Total
          </T>
          <T x={214} y={346} s="title" a="end">
            {usd(COST_TOTAL)}
          </T>
        </In>

        <Panel x={276} w={268} title="Cost Governance" sub={SUBS[phase]} o={0.55 + 0.45 * inAt(t, 9.6)} />
        {(
          [
            ['1 vCPU', usd(COST_RATES.vcpuMonth)],
            ['1 GB of memory', usd(COST_RATES.memGBMonth)],
            ['1 GB of storage', `$${(COST_RATES.tbMonth / 1000).toFixed(2)}`],
          ] as const
        ).map(([k, v], i) => (
          <In key={k} t={t} on={12 + i * 0.7}>
            <Card x={GX} y={64 + i * 34} w={240} h={28} />
            <T x={GX + 12} y={83 + i * 34}>
              {k}
            </T>
            <T x={GX + 228} y={83 + i * 34} a="end" b>
              {v}
            </T>
          </In>
        ))}
        <In t={t} on={14.2} off={19.6}>
          <Bill title="Example VM, one month" u={EXAMPLE_VM} name="Its bill" />
        </In>
        <In t={t} on={31} off={37.5}>
          <Bill title="Dev-test, one month" u={COST_CENTERS[DEV]} name="Its bill" />
        </In>
        <In t={t} on={38.6} off={48.6}>
          <T x={GX} y={194} b>
            Dev-test budget
          </T>
          <Card x={GX} y={204} w={240} h={82} />
          <T x={GX + 12} y={226} c="muted">
            Each month
          </T>
          <T x={GX + 228} y={226} a="end" b>
            {usd(BUDGET)}
          </T>
          <T x={GX + 12} y={248} c="muted">
            Email alert at
          </T>
          <T x={GX + 228} y={248} a="end" b>
            {ALERT * 100}%
          </T>
          <T x={GX + 12} y={273} c={t >= 44 ? 'warn' : 'muted'} b={t >= 44}>
            {t >= 44 ? `! Alert sent, day ${ALERT_DAY}` : 'Updated every day'}
          </T>
        </In>
        <In t={t} on={49.2}>
          <T x={GX} y={190} b>
            Idle VMs in Dev-test
          </T>
          <T x={GX} y={207} s="sub" c="muted">
            Spotted by Intelligent Operations
          </T>
          {Array.from({ length: IDLE }, (_, i) => {
            const cut = i < removed ? inAt(t, 51 + i * 0.18, 0.5) : 0;
            const [x, y] = [GX + (i % 5) * 48, 218 + Math.floor(i / 5) * 34];
            return (
              <g key={i}>
                <rect class="vm ncm-idle" x={x} y={y} width={42} height={27} rx={4} style={{ opacity: 1 - cut * 0.75 }} />
                {cut > 0.5 && (
                  <T x={x + 21} y={y + 18} a="middle" c="ok" b>
                    ✕
                  </T>
                )}
              </g>
            );
          })}
          <In t={t} on={56}>
            <T x={GX} y={308} b c={removed ? 'ok' : 'muted'}>
              {removed ? '✓ Room freed' : 'No room freed'}
            </T>
            {removed > 0 && (
              <T x={GX} y={327}>
                {removed * EXAMPLE_VM.vcpu} vCPU, {removed * EXAMPLE_VM.memGB} GB memory
              </T>
            )}
          </In>
        </In>

        <rect class="node-box" x={592} y={12} width={356} height={H - 24} style={{ opacity: 0.55 + 0.45 * inAt(t, 20) }} />
        <g style={{ opacity: 1 - inAt(t, 37.8) }}>
          <T x={606} y={36} s="title" c={t < 20 ? 'muted' : undefined}>
            Cost centers
          </T>
          <T x={606} y={53} s="sub" c="muted">
            One for each team
          </T>
          {COST_CENTERS.map((c, i) => {
            const grown = inAt(t, 29.8 + i * 0.5, 0.9);
            return (
              <In key={c.project} t={t} on={20.6}>
                <T x={BX} y={rowY(i)} b c={i === 3 ? 'warn' : undefined}>
                  {c.project}
                </T>
                <rect class="ncm-track" x={BX} y={rowY(i) + 10} width={BW} height={14} rx={3} />
                {grown > 0 && (
                  <>
                    <rect class={i === 3 ? 'warn-fill' : 'ink-fill'} x={BX} y={rowY(i) + 10} width={((BW * BILLS[i]) / 24000) * grown} height={14} rx={3} />
                    <T x={BX + BW} y={rowY(i)} a="end" b>
                      {usd(BILLS[i] * grown)}
                    </T>
                  </>
                )}
              </In>
            );
          })}
          <In t={t} on={33.4}>
            <line class="ncm-grid" x1={BX} x2={BX + BW} y1={306} y2={306} />
            <T x={BX} y={336} s="title">
              All bills together
            </T>
            <T x={BX + BW} y={336} s="title" a="end" c="ok">
              ✓ {usd(COST_TOTAL)}
            </T>
          </In>
        </g>
        <Budget t={t} removed={removed} />
        <Blocks t={t} />

        <Fly t={t} a={10.4} b={11.6} path={[[228, 200], [276, 200]]} />
        <Fly t={t} a={29.2} b={30.2} path={[[544, 200], [592, 200]]} />
        <Fly t={t} a={53.2} b={54.2} path={[[544, 290], [592, 290]]} tone="ok" />
      </Camera>
    </svg>
  );
}

export function Cost() {
  const [raw, setRemoved] = useNum('idle', 8, 0, IDLE);
  const removed = Math.round(raw); // a typed link can hold any number
  const { steps, shots } = storyOf(removed);
  const clock = useClock({ rate: 1, duration: END, keys: true, poster: END - 0.5, steps: paced(S, steps.map((s) => [s.k, s.text])) });
  const { t } = clock;
  const phase = phaseAt(S, t);
  const step = steps[phase];
  const next = nextBill(removed);
  return (
    <Show
      clock={clock}
      license={{ v: 'NCM Pro', tip: TIER_TIP.Pro }}
      top={
        <label class="choice ncm-what">
          <span class="choice-l">Idle VMs removed: {removed}</span>
          <Slider
            label="Idle VMs removed"
            valueText={`${removed} removed, next month’s bill ${usd(next)}, ${next <= BUDGET ? 'under' : 'over'} budget`}
            min={0}
            max={IDLE}
            value={removed}
            onChange={(v) => {
              setRemoved(v);
              // before the new bill is on screen the change would not show, so go to it
              if (t < 56) {
                clock.pause();
                clock.seek(56.8);
              }
            }}
          />
        </label>
      }
      foot={
        <>
          <Follow tone={step.tone} k={step.k}>
            <Caption text={step.text} shots={shots} t={t} />
          </Follow>
          <Kpis
            items={[
              { k: 'Full cost', v: t < 7 ? '—' : usd(COST_TOTAL), sub: 'a month, shared out to the teams' },
              { k: 'Dev-test this month', v: t < 46.2 ? '—' : usd(DEV_BILL), tone: t < 46.2 ? 'neutral' : 'bad', sub: `budget ${usd(BUDGET)}` },
              { k: 'Dev-test next month', v: t < 55.8 ? '—' : usd(next), tone: t < 55.8 ? 'neutral' : next <= BUDGET ? 'ok' : 'bad', sub: `idle VMs removed: ${removed}` },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture t={t} removed={removed} phase={phase} />
      </div>
      <Legend
        items={[
          { color: 'var(--ink)', label: 'Cost' },
          { color: 'var(--flow)', label: 'VMs being sorted' },
          { color: 'var(--warn)', label: 'No owner, idle, or alert' },
          { color: 'var(--bad)', label: 'Over budget' },
          { color: 'var(--ok)', label: 'Under budget' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Cost animation"
        extra={<Illus why={'Example costs, rates, teams, budget and alert level. The bill is based on what each VM was given, and use is metered once a day. The saving assumes you set fixed rates; if the total cost is shared out over what is in use instead, removing VMs raises the rate for everyone else. Cost Governance was formerly called Beam.' + REPLATFORM} />}
      />
    </Show>
  );
}
