// Cloud Manager, Self-Service tab: a blueprint is written once, published to the Store, ordered in one of
// three sizes, checked against the project's quota and an optional approval, built, then used again.
// The numbers come from src/engine/ncm.ts. Claims: docs/facts.md NCM-SS-1 to NCM-SS-4, COST-5, COST-6.
import { ORDER_APPROVE, ORDER_LEFT, ORDER_WEBS, WEB_VCPU, orderCost, orderVcpu, type OrderSize } from '../../../engine/ncm';
import { useEnum } from '../../../state/route';
import { Camera, Caption } from '../../components/camera';
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, Legend, PlayBar } from '../../components/controls';
import { Choice, Kpis, Show, ease, phaseAt, prog } from '../../components/show';
import { Fly, Trail, Wall, bounced, type Pt } from '../../components/trail';
import { Card, H, In, Panel, REPLATFORM, T, TIER_TIP, W, at, inAt, tell, usd } from './parts';

export const SIZES = Object.keys(ORDER_WEBS) as OrderSize[];
export const END = 59;
const NO = 28.8; // the quota check answers

const TEAM = at(12, 12, 196, 164);
const QUOTA = at(270, 198, 264, 90);
const APPROVE = at(270, 280, 264, 76);

export function storyOf(size: OrderSize) {
  const cpu = orderVcpu(size);
  const cost = orderCost(cpu);
  const fits = cpu <= ORDER_LEFT;
  const check = `Before anything is built, the order is checked against the project’s limit. It needs ${cpu} vCPU and ${fits ? `${ORDER_LEFT} are left, so it fits.` : `only ${ORDER_LEFT} are left, so it stops here.`}`;
  const approval = !fits
    ? 'It never reaches approval, and the team is told why.'
    : cost > ORDER_APPROVE
      ? `You can also ask for a sign-off on big orders. This one is above ${usd(ORDER_APPROVE)}, so an approver gets an email and says yes.`
      : `You can also ask for a sign-off on big orders. This one is not above ${usd(ORDER_APPROVE)}, so nobody has to wait.`;
  return tell([
    { tone: 'ink', k: 'Write the recipe', say: [
      [0, null, 'The platform team describes an app one time:'],
      [2, TEAM, 'which VMs it needs, what to install on them, and how they connect.'],
      [5.4, TEAM, 'Nutanix calls that recipe a blueprint.'],
    ] },
    { tone: 'ink', k: 'Put it in the Store', say: [
      [9, null, 'The blueprint goes to an admin,'],
      [12, at(270, 12, 264, 114), 'who approves it, chooses which projects can see it, and publishes it to the Store.'],
    ] },
    { tone: 'flow', k: 'Order it', say: [
      [17, null, 'A team that needs the app picks it from the Store and chooses a size.'],
      [21, at(270, 118, 264, 88), `They see what it should cost before they order: about ${usd(cost)} a month.`],
    ] },
    { tone: fits ? 'ok' : 'bad', k: 'Check it', say: [
      [26, QUOTA, check],
      [30.4, APPROVE, approval],
    ] },
    fits
      ? { tone: 'ok', k: 'It builds itself', say: [
          [36, null, 'Now the blueprint does the work.'],
          [38, at(596, 12, 352, 144), 'It creates every VM, installs the software and connects the parts.'],
          [43.6, null, 'The team gets a running app, and nobody built it by hand.'],
        ] }
      : { tone: 'warn', k: 'Nothing is built', say: [
          [36, null, 'Nothing was built, so nothing has to be cleaned up.'],
          [40, null, 'Pick Small or Medium above to see the app get built.'],
        ] },
    fits
      ? { tone: 'ok', k: 'Use it again', say: [
          [47, null, 'Busy season? The team adds a web VM themselves, and the same checks run again.'],
          [52.4, null, 'Then HR needs the same app. They order it from the Store and get the same result.'],
          [56.4, null, 'Build it once, order it as often as you like.'],
        ] }
      : { tone: 'warn', k: 'Try again', say: [[47, null, 'The team can pick a smaller size, or ask for a bigger limit.']] },
  ]);
}

const PUBLISH: Pt[] = [[208, 92], [276, 92]];
const ORDER: Pt[] = [[208, 279], [238, 279], [238, 92], [276, 92]];
const HR: Pt[] = [[208, 347], [238, 347], [238, 92], [276, 92]];
const BUILD: Pt[] = [[536, 92], [596, 92]];
const BUILD_HR: Pt[] = [[536, 234], [596, 234]];

function Tile({ t, x, y, name, on, install, done }: { t: number; x: number; y: number; name: string; on: number; install: number; done: number }) {
  const p = prog(t, install, done);
  return (
    <In t={t} on={on}>
      <Card x={x} y={y} w={76} h={30} cls={p === 1 ? 'ncm-safe' : ''} />
      <T x={x + 38} y={y + (p > 0 && p < 1 ? 15 : 19)} s="sub" a="middle">
        {name}
      </T>
      {p > 0 && p < 1 && (
        <>
          <rect class="ncm-track" x={x + 8} y={y + 20} width={60} height={5} rx={2.5} />
          <rect class="flow-fill" x={x + 8} y={y + 20} width={60 * p} height={5} rx={2.5} />
        </>
      )}
    </In>
  );
}

/** A built app: its VMs appear, install, then run. `extra` is when one more web VM is added. */
function App({ t, y, name, webs, from, extra }: { t: number; y: number; name: string; webs: number; from: number; extra?: number }) {
  const vms = ['Balancer', 'App', 'Database', ...Array.from({ length: webs }, () => 'Web')];
  const install = from + 2.4;
  const done = install + (extra ? 3 : 1);
  const pos = (i: number) => ({ x: 610 + (i % 4) * 82, y: y + 12 + Math.floor(i / 4) * 36 });
  return (
    <>
      <In t={t} on={from}>
        <T x={610} y={y} b>
          {name}
        </T>
        {t >= install && (
          <T x={934} y={y} a="end" b c={t >= done ? 'ok' : 'muted'}>
            {t >= done ? '✓ Running' : 'Installing'}
          </T>
        )}
      </In>
      {vms.map((v, i) => (
        <Tile key={i} t={t} {...pos(i)} name={v} on={from + 0.2 + i * 0.2} install={install} done={done} />
      ))}
      {extra && <Tile t={t} {...pos(vms.length)} name="Web" on={extra} install={extra + 0.4} done={extra + 2} />}
    </>
  );
}

function Picture({ t, size }: { t: number; size: OrderSize }) {
  const cpu = orderVcpu(size);
  const fits = cpu <= ORDER_LEFT;
  const refused = !fits && t >= NO;
  // the request being checked: the team's order, then one more web VM, then HR's order
  const [what, need, left] = fits && t >= 54 ? ['HR: Small', orderVcpu('Small'), ORDER_LEFT] : fits && t >= 49 ? ['Orders: add 1 web', WEB_VCPU, ORDER_LEFT - cpu] : [`Orders: ${size}`, cpu, ORDER_LEFT];
  const cost = orderCost(need);
  const checked = t >= NO;
  const ok = need <= left;
  const sign: [string, 'ok' | 'warn' | 'muted'] = !ok ? ['Not reached', 'muted'] : cost <= ORDER_APPROVE ? ['Not needed', 'ok'] : t >= 34 ? ['✓ Approved', 'ok'] : ['Waiting', 'warn'];
  const says = fits && t >= 47.4 ? 'Adds 1 web VM' : refused ? '✕ Told why' : t >= 18 ? 'Orders the web app' : 'Needs a web app';
  const gone = 1 - inAt(t, 35.4);
  return (
    <svg
      class="diagram"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`A platform team’s blueprint is published to the Store in Self-Service. The Orders team picks ${size}: ${cpu} vCPU, about ${usd(orderCost(cpu))} a month, with ${ORDER_LEFT} vCPU left in the project. ${fits ? 'It fits, is built on the cluster, and HR later orders the same app.' : 'It does not fit, so nothing is built and the team is told why.'}`}
    >
      <Camera shots={storyOf(size).shots} w={W} h={H}>
        <Panel {...TEAM} title="Platform team" sub="Writes the recipe" />
        {['Balancer', 'Web', 'App', 'Database'].map((name, i) => (
          <In key={name} t={t} on={1.4 + i * 0.7}>
            <Card x={26 + (i % 2) * 86} y={66 + Math.floor(i / 2) * 36} w={80} h={30} cls="ncm-draft" />
            <T x={66 + (i % 2) * 86} y={85 + Math.floor(i / 2) * 36} s="sub" a="middle">
              {name}
            </T>
          </In>
        ))}
        <In t={t} on={5}>
          <T x={26} y={160} b>
            Blueprint: web app
          </T>
        </In>
        <Panel x={12} y={196} w={196} h={192} title="App teams" sub="Order what they need" />
        <Card x={26} y={250} w={168} h={58} />
        <T x={38} y={273} b>
          Orders team
        </T>
        <T x={38} y={294} c={refused ? 'bad' : 'muted'} b={refused}>
          {says}
        </T>
        <Card x={26} y={318} w={168} h={58} />
        <T x={38} y={341} b>
          HR team
        </T>
        <T x={38} y={362} c="muted">
          {fits && t >= 52.6 ? 'Orders the same app' : ''}
        </T>

        <Panel x={268} w={268} title="Self-Service" />
        <T x={282} y={60} s="sub" c="muted">
          Store
        </T>
        <rect class="ncm-slot" x={282} y={68} width={240} height={50} rx={6} />
        <In t={t} on={11.3}>
          <Card x={282} y={68} w={240} h={50} />
          <T x={294} y={89} b>
            Web app
          </T>
          <T x={510} y={89} a="end" b c={t >= 14 ? 'ok' : 'warn'}>
            {t >= 14 ? '✓ Published' : 'To approve'}
          </T>
          <T x={294} y={108} s="sub" c="muted">
            Small, Medium, Large
          </T>
        </In>
        <In t={t} on={20.2}>
          <T x={282} y={140} s="sub" c="muted">
            This order
          </T>
          <Card x={282} y={148} w={240} h={50} />
          <T x={294} y={169} b>
            {what}
          </T>
          <T x={510} y={169} a="end">
            {need} vCPU
          </T>
          <In t={t} on={22.4}>
            <T x={294} y={188} s="sub" c="muted">
              Estimate
            </T>
            <T x={510} y={188} a="end" b>
              {usd(cost)} a month
            </T>
          </In>
        </In>
        <In t={t} on={26.4}>
          <Card x={282} y={208} w={240} h={72} />
          <T x={294} y={229} b>
            {fits && t >= 54 ? 'HR project quota' : 'Project quota'}
          </T>
          <T x={510} y={229} a="end" b={checked} c={checked ? (ok ? 'ok' : 'bad') : 'muted'}>
            {checked ? (ok ? '✓ Fits' : '✕ Too big') : 'Checking'}
          </T>
          <rect class="ncm-track" x={294} y={239} width={216} height={9} rx={3} />
          <rect class={checked && !ok ? 'bad-fill' : 'flow-fill'} x={294} y={239} width={216 * Math.min(1, need / left) * ease(prog(t, 26.8, 28.6))} height={9} rx={3} />
          <T x={294} y={268} s="sub" c="muted">
            Needs {need}, has {left} vCPU left
          </T>
        </In>
        <In t={t} on={30}>
          <Card x={282} y={290} w={240} h={56} />
          <T x={294} y={312} b>
            Approval
          </T>
          {t >= 30.8 && (
            <T x={510} y={312} a="end" b c={sign[1]}>
              {sign[0]}
            </T>
          )}
          <T x={294} y={333} s="sub" c="muted">
            Only above {usd(ORDER_APPROVE)} a month
          </T>
        </In>

        <Panel x={596} w={352} title="Your cluster" o={0.55 + 0.45 * inAt(t, 36)} />
        {fits ? (
          <>
            <App t={t} y={62} name="Orders: web app" webs={ORDER_WEBS[size]} from={37.6} extra={50} />
            <App t={t} y={204} name="HR: web app" webs={ORDER_WEBS.Small} from={55} />
            <In t={t} on={57.6}>
              <T x={610} y={372} c="ok" b>
                One recipe, two teams, same result
              </T>
            </In>
          </>
        ) : (
          <In t={t} on={36.6}>
            <T x={772} y={204} a="middle" c="bad" b>
              ✕ Nothing was built
            </T>
          </In>
        )}

        <Fly t={t} a={10} b={11.3} path={PUBLISH} />
        {refused ? (
          <>
            <Trail path={ORDER} p={bounced(ORDER, t - NO)} tone="bad" head={false} o={gone} />
            {gone > 0 && <Wall path={ORDER} o={gone} />}
          </>
        ) : (
          <Fly t={t} a={18} b={19.6} end={35.4} path={ORDER} />
        )}
        {fits && (
          <>
            <Fly t={t} a={36.4} b={37.6} path={BUILD} />
            <Fly t={t} a={47.8} b={49} end={52} path={ORDER} />
            <Fly t={t} a={49.2} b={50} end={52} path={BUILD} />
            <Fly t={t} a={52.8} b={54} end={END} path={HR} />
            <Fly t={t} a={54.2} b={55} end={END} path={BUILD_HR} />
          </>
        )}
      </Camera>
    </svg>
  );
}

export function SelfService() {
  const [size, setSize] = useEnum<OrderSize>('sz', 'Medium', SIZES);
  const { steps, starts, shots } = storyOf(size);
  const clock = useClock({ rate: 1, duration: END, keys: true, poster: END - 0.5, steps: paced(starts, steps.map((s) => [s.k, s.text])) });
  const { t } = clock;
  const step = steps[phaseAt(starts, t)];
  const cpu = orderVcpu(size);
  const cost = orderCost(cpu);
  const fits = cpu <= ORDER_LEFT;
  return (
    <Show
      clock={clock}
      license={{ v: 'NCM Ultimate', sub: 'Single-VM blueprints: NCM Pro', tip: TIER_TIP.Ultimate }}
      top={
        <Choice<OrderSize>
          label="Size ordered"
          value={size}
          options={SIZES.map((v) => ({ value: v, label: v }))}
          onChange={(v) => {
            setSize(v);
            // before the order is placed the change would not show, so go to its check
            if (t < 21) {
              clock.pause();
              clock.seek(29.6);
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
              { k: 'Estimated cost', v: t < 22.4 ? '—' : usd(cost), sub: 'a month, shown before ordering' },
              { k: 'Project quota', v: t < NO ? '—' : fits ? 'Fits' : 'Too big', tone: t < NO ? 'neutral' : fits ? 'ok' : 'bad', sub: `needs ${cpu} of the ${ORDER_LEFT} vCPU left` },
              { k: 'Approval', v: t < 30.8 ? '—' : !fits ? 'Not reached' : cost > ORDER_APPROVE ? 'Needed' : 'Not needed', sub: `optional: above ${usd(ORDER_APPROVE)} here` },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <Picture t={t} size={size} />
      </div>
      <Legend
        items={[
          { color: 'var(--flow)', label: 'Order, or VMs being built' },
          { color: 'var(--bad)', label: 'Over the limit' },
          { color: 'var(--warn)', label: 'Waiting for a person' },
          { color: 'var(--ok)', label: 'Passed or running' },
        ]}
      />
      <PlayBar
        clock={clock}
        label="Self-Service animation"
        extra={<Illus why={'Example app, sizes, prices and limits; waiting and build times are shortened. The quota also covers memory and storage. Approval is a policy you choose to add. The cost estimate is for information and covers Nutanix blueprints. Self-Service was formerly called Calm.' + REPLATFORM} />}
      />
    </Show>
  );
}
