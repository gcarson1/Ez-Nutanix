// Cloud Manager, Security tab: Security Central checks the settings, helps close the gaps, draws who talks
// to whom, suggests a policy that fences the app, and keeps watching. Claims: docs/facts.md NCM-SEC-1 to NCM-SEC-4.
import { useEnum } from '../../../state/route';
import { Camera, Caption } from '../../components/camera';
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar } from '../../components/controls';
import { Choice, Kpis, Show, phaseAt } from '../../components/show';
import { Fly, Trail, Wall, bounced, type Pt } from '../../components/trail';
import { Card, H, In, Panel, T, TIER_TIP, W, at, tell } from './parts';

export type Mode = 'Monitor' | 'Enforce';
export const MODES: Mode[] = ['Monitor', 'Enforce'];
export const END = 65;
const ENFORCED = 46.4;
const CHECKS = 20;

const CENTRAL = at(348, 12, 296, 376);
const TEST = at(12, 236, 288, 92);

export const storyOf = (mode: Mode) =>
  tell([
    { tone: 'ink', k: 'Take a look', say: [
      [0, null, 'Security Central is a Nutanix cloud service that checks how safe your setup is.'],
      [4, at(12, 12, 632, 124), 'A small VM in your cluster sends it settings and traffic logs, never the data inside your VMs.'],
    ] },
    { tone: 'bad', k: 'Find the gaps', say: [
      [9, CENTRAL, 'It runs hundreds of checks: who has access, how data is stored, what is backed up, and what is open on the network.'],
      [14.4, null, 'Each problem is listed, and you get a score against PCI, the rules for card data.'],
    ] },
    { tone: 'flow', k: 'Fix them', say: [
      [19, at(348, 108, 296, 118), 'Every problem comes with steps to fix it. Your team turns on encryption, then adds the missing backup.'],
      [25.4, null, 'The score goes up. One problem is left: the database is open to every VM.'],
    ] },
    { tone: 'warn', k: 'See who talks', say: [
      [28, null, 'To close it safely, you need to know what the database really talks to.'],
      [30.4, at(12, 56, 632, 256), 'Security Central draws it from real traffic. Web talks to App, and App talks to the database.'],
      [34, TEST, 'It also shows something nobody expected: a test VM reaching the database.'],
    ] },
    { tone: mode === 'Enforce' ? 'ok' : 'warn', k: 'Build the fence', say: [
      [38, at(348, 12, 296, 220), 'It uses that map to suggest a policy: allow what the app needs and nothing else.'],
      [42, null, 'The policy starts in monitor mode, so you can see what it would block before it blocks anything.'],
      [46, TEST, mode === 'Enforce' ? 'When it looks right, you enforce it in Prism Central. The test VM can no longer reach the database.' : 'While it only monitors, the test VM can still reach the database. Pick Enforce above to block it.'],
    ] },
    { tone: 'ok', k: 'Keep watch', say: [
      [51, null, 'Things change, so it keeps checking.'],
      [53.4, at(12, 56, 632, 256), 'A new VM shows up with no backup. Then the test VM starts scanning for open ports.'],
      [58.6, at(348, 12, 296, 250), 'Both go to your team in ServiceNow,'],
      [61.6, null, 'without waiting for the next audit.'],
    ] },
  ]);

const S = storyOf('Enforce').starts;
/** Example checks. `fix` is when the fix starts; a failed check without one stays open. */
const LIST: { k: string; text: string; bad?: boolean; fix?: number; fixed?: string }[] = [
  { k: 'Access security', text: 'Password rules in place' },
  { k: 'Data security', text: 'Encryption at rest is off', bad: true, fix: 21.4, fixed: 'Encryption at rest is on' },
  { k: 'Host security', text: 'Database has no backup', bad: true, fix: 24, fixed: 'Database is backed up' },
  { k: 'Logging', text: 'Alerts are being read' },
  { k: 'Network security', text: 'Database is open to every VM', bad: true },
];
const passedAt = (t: number) => CHECKS - LIST.filter((c) => c.bad && !(c.fix && t >= c.fix + 1)).length;

const SUBS = ['Nutanix cloud service', 'Checks your settings', 'Checks your settings', 'Maps who talks to whom', 'Suggests a policy', 'Keeps watching'];
const SEND: Pt[] = [[284, 92], [348, 92]];
const APPLY: Pt[] = [[348, 227], [140, 227]];
const REACH: Pt[] = [[190, 272], [128, 272]];
const BLOCKED: Pt[] = [[190, 272], [140, 272]];
const out = (y: number): Pt[] => [[644, y], [692, y]];

function Vm({ x, y, w = 92, name, cls = '' }: { x: number; y: number; w?: number; name: string; cls?: string }) {
  return (
    <>
      <Card x={x} y={y} w={w} h={40} cls={cls} />
      <T x={x + w / 2} y={y + 25} a="middle" b>
        {name}
      </T>
    </>
  );
}

function Picture({ t, mode, phase }: { t: number; mode: Mode; phase: number }) {
  const on = mode === 'Enforce' && t >= ENFORCED;
  const passed = passedAt(t);
  const mapped = t >= 39;
  const results: { k: string; rows: [number, string, 'ok' | 'warn'][] }[] = [
    { k: 'Find', rows: [[13, '! 3 problems found', 'warn'], [13.8, '✓ PCI score you can track', 'ok']] },
    { k: 'Fix', rows: [[24.4, '✓ Steps for each problem', 'ok'], [25.2, '✓ 2 fixed', 'ok']] },
    { k: 'Fence', rows: [[43.4, '✓ Policy written for you', 'ok'], [48, mode === 'Enforce' ? '✓ Only the app gets in' : '! Watching, not blocking', mode === 'Enforce' ? 'ok' : 'warn']] },
  ];
  const talks: { k: string; at: number; bad?: boolean }[] = [{ k: 'Web to App', at: 30.6 }, { k: 'App to Database', at: 32 }, { k: 'Test to Database', at: 34.4, bad: true }];
  return (
    <svg
      class="diagram"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`A collector VM sends your cluster’s settings and traffic logs to Security Central. It finds 3 failed checks, 2 are fixed, and its map shows a test VM reaching the database. It suggests a policy set to ${mode}: ${mode === 'Enforce' ? 'the test VM is blocked' : 'the test VM is reported but not blocked'}. New problems go to ServiceNow.`}
    >
      <Camera shots={storyOf(mode).shots} w={W} h={H}>
        <Panel x={12} w={288} title="Your cluster" sub="Runs AHV" />
        <Fly t={t} a={4} b={5.2} end={27} path={SEND} />
        <Fly t={t} a={28.2} b={29.2} path={SEND} />
        <Fly t={t} a={51.4} b={52.4} end={END} path={SEND} />
        <Fly t={t} a={41.2} b={42.4} path={APPLY} tone="ok" />
        <In t={t} on={42.4}>
          <rect class={`ncm-fence${on ? ' on' : ''}`} x={24} y={60} width={116} height={244} rx={8} />
        </In>
        <Fly t={t} a={29.4} b={30.6} end={END} path={[[82, 112], [82, 162]]} />
        <Fly t={t} a={30.8} b={32} end={END} path={[[82, 202], [82, 252]]} />
        {on ? (
          <>
            <Trail path={BLOCKED} p={bounced(BLOCKED, t - ENFORCED)} tone="bad" head={false} />
            <Wall path={BLOCKED} />
          </>
        ) : (
          <Fly t={t} a={33} b={34.4} end={END} path={REACH} tone="warn" />
        )}
        <Vm x={176} y={72} w={108} name="Collector" cls="ncm-draft" />
        <Vm x={36} y={72} name="Web" />
        <Vm x={36} y={162} name="App" />
        <Vm x={36} y={252} name="Database" cls={t >= 12 && t < 25 ? 'ncm-bad' : ''} />
        <Vm x={190} y={252} name="Test" cls={t >= 56.6 || on ? 'ncm-bad' : t >= 34.4 ? 'ncm-hot' : ''} />
        <In t={t} on={34} off={50.6}>
          <T x={236} y={311} a="middle" c={on ? 'bad' : 'warn'} b>
            {on ? '✕ Blocked' : '! Unexpected'}
          </T>
        </In>
        <In t={t} on={57}>
          <T x={236} y={311} a="middle" c="bad" b>
            ✕ Scanning ports
          </T>
        </In>
        <In t={t} on={52.6}>
          <Vm x={190} y={162} name="New VM" cls={t >= 54 ? 'ncm-bad' : ''} />
        </In>
        <In t={t} on={2}>
          <T x={26} y={372} s="sub" c="muted">
            Collector: settings and traffic logs only
          </T>
        </In>

        <Panel x={348} w={296} title="Security Central" sub={SUBS[phase]} />
        <In t={t} on={9.4} off={27.6}>
          {LIST.map((c, i) => {
            const y = 64 + i * 52;
            const fixed = !!c.fix && t >= c.fix + 1;
            const fixing = !!c.fix && t >= c.fix && !fixed;
            return (
              <g key={c.k}>
                <Card x={362} y={y} w={268} h={46} />
                <T x={374} y={y + 19} b>
                  {c.k}
                </T>
                {t >= 10 + i * 0.6 && (
                  <>
                    <T x={618} y={y + 19} a="end" b c={fixing ? 'warn' : c.bad && !fixed ? 'bad' : 'ok'}>
                      {fixing ? 'Fixing' : fixed ? '✓ Fixed' : c.bad ? '✕ Failed' : '✓ Passed'}
                    </T>
                    <T x={374} y={y + 37} s="sub" c="muted">
                      {fixed ? c.fixed : c.text}
                    </T>
                  </>
                )}
              </g>
            );
          })}
          <In t={t} on={13.4}>
            <T x={362} y={354} c="muted">
              Example score
            </T>
            <T x={630} y={354} s="title" a="end" c="warn">
              {passed} of {CHECKS} passed
            </T>
          </In>
        </In>
        <In t={t} on={28.4} off={50.6}>
          {talks.map((r, i) => (
            <In key={r.k} t={t} on={r.at}>
              <Card x={362} y={68 + i * 56} w={268} h={48} cls={mapped && !r.bad ? 'ncm-safe' : ''} />
              <T x={374} y={88 + i * 56} b>
                {r.k}
              </T>
              <T x={374} y={106 + i * 56} s="sub" c="muted">
                {r.bad ? 'Nobody expected this' : 'Seen all day'}
              </T>
              {(r.bad || mapped) && (
                <T x={618} y={88 + i * 56} a="end" b c={r.bad ? (on ? 'bad' : 'warn') : 'ok'}>
                  {!r.bad ? '✓ Allow' : on ? '✕ Block' : mapped ? 'Not in policy' : 'Why?'}
                </T>
              )}
            </In>
          ))}
          <In t={t} on={42.4}>
            <T x={362} y={262} s="sub" c="muted">
              Policy mode
            </T>
            <Card x={362} y={270} w={268} h={58} />
            <T x={374} y={293} s="title" c={on ? 'ok' : 'warn'}>
              {on ? 'Enforce' : 'Monitor'}
            </T>
            <T x={374} y={314} s="sub" c="muted">
              {on ? 'Only the allowed traffic passes' : 'Reports, but blocks nothing'}
            </T>
          </In>
        </In>
        {(
          [
            [54, 'New VM has no backup', 'Failed check'],
            [57, 'Test VM is scanning ports', 'Unusual traffic'],
          ] as const
        ).map(([when, k, sub], i) => (
          <In key={k} t={t} on={when}>
            <Card x={362} y={68 + i * 62} w={268} h={52} />
            <T x={374} y={90 + i * 62} c="bad" b>
              ✕ {k}
            </T>
            <T x={374} y={109 + i * 62} s="sub" c="muted">
              {sub}
            </T>
          </In>
        ))}
        <In t={t} on={59}>
          <Card x={362} y={202} w={268} h={52} cls="ncm-safe" />
          <T x={374} y={224} b>
            ServiceNow
          </T>
          <T x={374} y={243} c="ok" b>
            ✓ Both sent to your team
          </T>
        </In>

        {results.map((c, i) => {
          const y = [12, 140, 268][i];
          return (
            <g key={c.k}>
              <Panel x={692} y={y} w={256} h={120} title={c.k} o={t < c.rows[0][0] ? 0.55 : 1} />
              {c.rows.map(([when, text, tone], j) => (
                <In key={j} t={t} on={when}>
                  <T x={706} y={y + 56 + j * 24} c={tone} b>
                    {text}
                  </T>
                </In>
              ))}
            </g>
          );
        })}
        <Fly t={t} a={12} b={13} path={out(72)} tone="ok" />
        <Fly t={t} a={23.4} b={24.4} path={out(200)} tone="ok" />
        <Fly t={t} a={47} b={48} path={out(328)} tone="ok" />
      </Camera>
    </svg>
  );
}

export function Security() {
  const [mode, setMode] = useEnum<Mode>('pm', 'Enforce', MODES);
  const { steps, shots } = storyOf(mode);
  const clock = useClock({ rate: 1, duration: END, keys: true, poster: END - 0.5, steps: paced(S, steps.map((s) => [s.k, s.text])) });
  const { t } = clock;
  const phase = phaseAt(S, t);
  const step = steps[phase];
  const scored = t >= 13.4;
  return (
    <Show
      clock={clock}
      release={{ v: 'Cloud service', sub: 'Nutanix runs and updates it; it is not part of the NCM 2.0 app' }}
      license={{ v: 'NCM Ultimate', sub: 'Listed as Security Compliance', tip: TIER_TIP.Ultimate }}
      top={
        <Choice<Mode>
          label="Policy mode"
          value={mode}
          options={MODES.map((v) => ({ value: v, label: v }))}
          onChange={(v) => {
            setMode(v);
            // outside the policy's own step the change would not show, so go to its answer
            if (phase !== 4 || t < ENFORCED) {
              clock.pause();
              clock.seek(49);
            }
          }}
        />
      }
      foot={
        <>
          <Follow tone={step.tone} k={step.k}>
            <Caption text={step.text} shots={shots} t={t} />
          </Follow>
          <Kpis
            items={[
              { k: 'Example score', v: scored ? `${passedAt(t)} of ${CHECKS}` : '—', tone: scored ? 'warn' : 'neutral', sub: 'checks passed at the first scan and after the fixes' },
              {
                k: 'Test VM to database',
                v: t < 34.4 ? '—' : t < ENFORCED ? 'Gets through' : mode === 'Enforce' ? 'Blocked' : 'Reported',
                tone: t < 34.4 ? 'neutral' : t >= ENFORCED && mode === 'Enforce' ? 'ok' : 'warn',
                sub: t < 42.4 ? 'no policy yet' : t < ENFORCED || mode === 'Monitor' ? 'policy in monitor mode' : 'policy enforced',
              },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture t={t} mode={mode} phase={phase} />
      </div>
      <Legend
        items={[
          { color: 'var(--flow)', label: 'Traffic and logs' },
          { color: 'var(--warn)', label: 'Unexpected, or only watched' },
          { color: 'var(--bad)', label: 'Problem, or blocked' },
          { color: 'var(--ok)', label: 'Passed, fixed or allowed' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Security animation"
        extra={<Illus why="Example VMs, checks and score. Security Central reads settings every few hours and traffic logs every hour, so results are not instant, and unusual traffic is only flagged after it has learned what is normal. PCI DSS is the standard Nutanix lists for Nutanix clusters on-premises. Policies are enforced by Flow Network Security in Prism Central. Check that a cloud service fits your security rules." />}
      />
    </Show>
  );
}
