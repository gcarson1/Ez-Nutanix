// Data Security: one loop in three acts. The same drive is pulled out of a small cluster three
// times: with encryption off, on with the built-in key manager, and on with an external key
// manager, and each act ends with whether the stolen data can be read.
import { paced, useClock } from '../../components/clock';
import { Follow, Illus, PlayBar, type Tone } from '../../components/controls';
import { Kpis, Points, Show, ease, phaseAt, prog, type Point } from '../../components/show';
import { Fly, route, type Pt } from '../../components/trail';

type Enc = 'off' | 'native' | 'ext';

const ACTS: Enc[] = ['off', 'native', 'ext'];
const ENC_LABEL: Record<Enc, string> = { off: 'Off', native: 'On · built-in key manager', ext: 'On · external key manager' };

// ── timeline (sim seconds) ──
const NODES = 3;
const DRIVES = 3;
const PER_DRIVE = 3;
const PIECES = NODES * DRIVES * PER_DRIVE;
const W0 = 0.3;
const DT = 0.09;
const FLIGHT = 0.8;
const STEAL = 4;
const MOVED = 5.4;
const RESULT = 5.6;
const END = 9.4;
/** Each act plays the full write, theft and result; the loop is all three. */
const ACT_AT = ACTS.map((_, i) => i * END);
const LOOP = ACTS.length * END;

// ── geometry ──
const W = 960;
const H = 366;
const SRC = { x: 300, y: 42 };
const GATE = { x: 262, y: 62, w: 76, h: 32 };
const CL = { x: 10, y: 54, w: 580, h: 244 };
const NODE = { y: 106, w: 176, h: 180 };
const nodeX = (n: number) => 24 + n * 190;
const DRIVE = { dx: 12, w: 152, h: 40 };
const driveY = (d: number) => NODE.y + 32 + d * 48;
const OUT = { x: 630, y: 106, w: 320, h: 256 };
const KMS = { x: 630, y: 58, w: 320, h: 40 };
const STOLEN_NODE = 2;
const STOLEN_DRIVE = 1;
/** Where the stolen drive ends up, as an offset from where it was. */
const DRIVE_TO = { x: OUT.x + (OUT.w - DRIVE.w) / 2 - (nodeX(STOLEN_NODE) + DRIVE.dx), y: 196 - driveY(STOLEN_DRIVE) };
const R = 8;

interface Verdict {
  tone: Tone;
  word: string;
  k: string;
  text: string;
  mark: string;
}

function verdict(enc: Enc): Verdict {
  if (enc === 'off')
    return {
      tone: 'bad',
      word: 'Readable',
      k: 'Data is readable',
      mark: '✕ Readable: data is stored as written',
      text: 'The drive holds data exactly as it was written. Anyone who has it can read it.',
    };
  if (enc === 'native')
    return {
      tone: 'ok',
      word: 'Unreadable',
      k: 'Data is unreadable',
      mark: '✓ Unreadable: scrambled, no key on it',
      text: 'The drive holds only scrambled data and the keys are not on it, so it is useless to whoever has it. The same goes for a drive sent back for repair or thrown away.',
    };
  return {
    tone: 'ok',
    word: 'Unreadable',
    k: 'Unreadable, keys kept apart',
    mark: '✓ Unreadable: keys on your key server',
    text: 'The drive is just as unreadable. The keys live on your own key server, apart from the cluster, so keys and data are kept in different places. The cost is another server to run, back up and keep reachable.',
  };
}

function writeCaption(enc: Enc): string {
  if (enc === 'off') return 'Apps write as usual, and with encryption off the data lands on the drives exactly as written.';
  return `Apps write as usual. Nutanix software encrypts every piece before it reaches a drive, with keys ${enc === 'ext' ? 'from your own key server, kept apart from the data' : 'held by the cluster itself, so no extra server is needed'}.`;
}

/** Plain data: one of four simple shapes. */
function Piece({ kind, x, y, cls }: { kind: number; x: number; y: number; cls: string }) {
  const k = kind % 4;
  if (k === 0) return <circle class={cls} cx={x} cy={y} r={R} />;
  if (k === 1) return <rect class={cls} x={x - R * 0.85} y={y - R * 0.85} width={R * 1.7} height={R * 1.7} />;
  const pts = k === 2 ? [[0, -1.15], [1.05, 0.75], [-1.05, 0.75]] : [[0, -1.2], [1.2, 0], [0, 1.2], [-1.2, 0]];
  return <polygon class={cls} points={pts.map(([px, py]) => `${(x + px * R).toFixed(1)},${(y + py * R).toFixed(1)}`).join(' ')} />;
}

/** Encrypted data: the same piece, scrambled. */
function Cipher({ x, y }: { x: number; y: number }) {
  return <rect class="sc-cipher" x={x - R} y={y - R} width={R * 2} height={R * 2} fill="url(#sc-hatch)" />;
}

function Lock({ x, y }: { x: number; y: number }) {
  return (
    <g class="sc-lock">
      <path d={`M${x - 5} ${y - 1} v-4 a5 5 0 0 1 10 0 v4`} />
      <rect x={x - 8} y={y - 1} width={16} height={12} />
    </g>
  );
}

function Key({ x, y }: { x: number; y: number }) {
  return (
    <g class="sc-key">
      <circle cx={x} cy={y} r={6} />
      <path d={`M${x + 6} ${y} h14 m-4 0 v5 m-5 -5 v4`} />
    </g>
  );
}

const slot = (n: number, d: number, s: number) => ({ x: nodeX(n) + DRIVE.dx + 30 + s * 46, y: driveY(d) + DRIVE.h / 2 });

function TheftDiagram({ enc, t }: { enc: Enc; t: number }) {
  const on = enc !== 'off';
  const move = ease(prog(t, STEAL, MOVED));
  const v = verdict(enc);
  const result = t >= RESULT;
  const driveOff = { x: DRIVE_TO.x * move, y: DRIVE_TO.y * move };
  const off = (n: number, d: number) => (n === STOLEN_NODE && d === STOLEN_DRIVE ? driveOff : { x: 0, y: 0 });
  const gateEnd = GATE.y + GATE.h;

  const wayTo = (n: number, d: number, s: number): Pt[] => {
    const to = slot(n, d, s);
    return [[SRC.x, SRC.y], [SRC.x, GATE.y + GATE.h + 6], [to.x, GATE.y + GATE.h + 6], [to.x, to.y]];
  };
  const pieces = Array.from({ length: PIECES }, (_, i) => {
    const t0 = W0 + i * DT;
    if (t < t0) return null;
    const n = i % NODES;
    const d = Math.floor(i / NODES) % DRIVES;
    const s = Math.floor(i / (NODES * DRIVES));
    const to = slot(n, d, s);
    const o = off(n, d);
    const k = ease(prog(t, t0, t0 + FLIGHT));
    // straight down through the encryption step, then across and down to its drive
    const g = route(wayTo(n, d, s));
    const [gx, gy] = g.at(g.len * k);
    const [x, y] = k < 1 ? [gx, gy] : [to.x + o.x, to.y + o.y];
    const stolen = n === STOLEN_NODE && d === STOLEN_DRIVE;
    if (on && y > gateEnd) return <Cipher key={i} x={x} y={y} />;
    return <Piece key={i} kind={i} x={x} y={y} cls={`sc-piece${stolen && result && !on ? ' exposed' : ''}`} />;
  });

  const stolenBox = { x: nodeX(STOLEN_NODE) + DRIVE.dx + DRIVE_TO.x, y: driveY(STOLEN_DRIVE) + DRIVE_TO.y, w: DRIVE.w, h: DRIVE.h };

  return (
    <svg class="diagram sc-dia" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`A three-node cluster with encryption ${ENC_LABEL[enc]}. A drive is stolen. Result: ${v.k}.`}>
      <defs>
        <pattern id="sc-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" class="sc-hatch-bg" />
          <line x1="0" y1="0" x2="0" y2="5" class="sc-hatch-l" />
        </pattern>
      </defs>

      {/* apps and the encryption step */}
      <rect x={SRC.x - 90} y={8} width={180} height={34} class="node-box" />
      <text x={SRC.x} y={31} text-anchor="middle" class="sc-t">
        Apps write data
      </text>
      <rect x={CL.x} y={CL.y} width={CL.w} height={CL.h} class="frame" />
      <text x={CL.x + 4} y={CL.y - 8} class="sc-t">
        Cluster
      </text>
      <rect x={GATE.x} y={GATE.y} width={GATE.w} height={GATE.h} class={on ? 'sc-gate on' : 'sc-gate'} />
      {on && <Lock x={GATE.x + 13} y={GATE.y + 12} />}
      <text x={GATE.x - 10} y={GATE.y + 21} text-anchor="end" class={on ? 'sc-s sc-ink' : 'sc-s muted'} style={{ fontWeight: 600 }}>
        {on ? 'Encrypted by Nutanix software' : 'Not encrypted'}
      </text>

      {/* key manager */}
      {enc === 'native' && (
        <g>
          <line x1={GATE.x + GATE.w} y1={GATE.y + GATE.h / 2} x2={390} y2={GATE.y + GATE.h / 2} class="wire" />
          <rect x={390} y={GATE.y} width={186} height={GATE.h} class="sc-km" />
          <Key x={406} y={GATE.y + GATE.h / 2} />
          <text x={436} y={GATE.y + 21} class="sc-s" style={{ fontWeight: 600 }}>
            Built-in key manager
          </text>
        </g>
      )}
      {enc === 'ext' && (
        <g>
          <line x1={GATE.x + GATE.w} y1={GATE.y + GATE.h / 2} x2={KMS.x} y2={GATE.y + GATE.h / 2} class="wire" />
          <rect x={KMS.x} y={KMS.y} width={KMS.w} height={KMS.h} class="sc-km" />
          <Key x={KMS.x + 16} y={KMS.y + KMS.h / 2} />
          <text x={KMS.x + 46} y={KMS.y + 25} class="sc-s" style={{ fontWeight: 600 }}>
            External key manager <tspan class="muted" style={{ fontWeight: 400 }}>· your key server</tspan>
          </text>
        </g>
      )}

      {/* legend */}
      <Piece kind={0} x={CL.x + 14} y={CL.y + CL.h + 24} cls="sc-piece" />
      <text x={CL.x + 30} y={CL.y + CL.h + 29} class="sc-s">
        Plain data: anyone with the drive can read it
      </text>
      {on && (
        <>
          <Cipher x={CL.x + 14} y={CL.y + CL.h + 52} />
          <text x={CL.x + 30} y={CL.y + CL.h + 57} class="sc-s">
            Encrypted data: scrambled without the key
          </text>
        </>
      )}

      {/* outside */}
      <rect x={OUT.x} y={OUT.y} width={OUT.w} height={OUT.h} class="sc-out" />
      <text x={OUT.x + 14} y={OUT.y + 22} class="sc-s muted" style={{ fontWeight: 600 }}>
        Outside your data center
      </text>

      {/* nodes and drives */}
      {Array.from({ length: NODES }, (_, n) => {
        const x = nodeX(n);
        const y = NODE.y;
        return (
          <g key={n}>
            <rect x={x} y={y} width={NODE.w} height={NODE.h} class="node-box" />
            <text class="d-title" x={x + 12} y={y + 22} style={{ fontWeight: 600 }}>
              Node {n + 1}
            </text>
            {Array.from({ length: DRIVES }, (_, d) => {
              const stolenDrive = n === STOLEN_NODE && d === STOLEN_DRIVE;
              const dx = nodeX(n) + DRIVE.dx + (stolenDrive ? driveOff.x : 0);
              const dy = driveY(d) + (stolenDrive ? driveOff.y : 0);
              return (
                <g key={d}>
                  {stolenDrive && t >= STEAL && <rect x={nodeX(n) + DRIVE.dx} y={driveY(d)} width={DRIVE.w} height={DRIVE.h} class="sc-gone" />}
                  <rect x={dx} y={dy} width={DRIVE.w} height={DRIVE.h} class="disk" />
                </g>
              );
            })}
          </g>
        );
      })}

      {Array.from({ length: PIECES }, (_, i) => (
        <Fly key={i} t={t} a={W0 + i * DT} b={W0 + i * DT + FLIGHT} end={W0 + i * DT + FLIGHT} path={wayTo(i % NODES, Math.floor(i / NODES) % DRIVES, Math.floor(i / (NODES * DRIVES)))} w={5} head={false} />
      ))}
      {pieces}

      {result && (
        <text x={OUT.x + OUT.w / 2} y={stolenBox.y + stolenBox.h + 24} text-anchor="middle" class={`sc-s halo ${v.tone}-fill`} style={{ fontWeight: 700 }}>
          {v.mark}
        </text>
      )}
    </svg>
  );
}

/** Key chain as a side section: the path lights one level at a time as the first block is written. */
function KeyChain({ enc, t }: { enc: Enc; t: number }) {
  if (enc === 'off') {
    return (
      <section>
        <h2 class="side-sec-h">Key hierarchy</h2>
        <p class="sc-chain-none">Encryption is off, so there are no keys.</p>
      </section>
    );
  }
  const rows =
    enc === 'native'
      ? [
          { k: 'DEK', text: 'Data encryption key', held: 'Wrapped by the KEK' },
          { k: 'KEK', text: 'Key encryption key', held: 'Wrapped by the master key' },
          { k: 'MEK', text: 'Master key', held: 'Held by the cluster' },
        ]
      : [
          { k: 'DEK', text: 'Data encryption key', held: 'Wrapped by the KEK' },
          { k: 'KEK', text: 'Key encryption key', held: 'Held by the external key server' },
        ];
  return (
    <section>
      <h2 class="side-sec-h">Key hierarchy</h2>
      <ol class="sc-chain" aria-label={enc === 'native' ? 'DEK wrapped by KEK, wrapped by the master key held by the cluster' : 'DEK wrapped by a KEK held by the external key server'}>
        {rows.map((r, i) => {
          const lit = t >= W0 + 0.3 + i * 0.5;
          return (
            <li key={r.k} class={lit ? 'on' : ''}>
              <b>{r.k}</b>
              <span>{r.text}</span>
              <em>{lit ? r.held : '…'}</em>
            </li>
          );
        })}
      </ol>
      <p class="sc-chain-note">Each block is written under the data key; that key is wrapped, level by level, up to the {enc === 'native' ? 'master key' : 'key server'}.</p>
    </section>
  );
}

const CARDS: Point[] = ACTS.map((enc, i) => ({
  at: ACT_AT[i],
  tone: verdict(enc).tone === 'bad' ? 'bad' : 'ok',
  k: ENC_LABEL[enc],
  by: verdict(enc).word,
  text: enc === 'off' ? 'Data lands on the drives as written.' : enc === 'native' ? 'The cluster holds the keys; no extra server.' : 'Your own key server holds the keys, apart from the data.',
}));

function captions(enc: Enc): { tone: Tone | 'ink'; k: string; text: string }[] {
  const v = verdict(enc);
  return [
    { tone: 'ink', k: enc === 'off' ? 'Encryption off: apps write plain data' : `${ENC_LABEL[enc]}: apps write encrypted data`, text: writeCaption(enc) },
    { tone: 'warn', k: 'A drive is stolen', text: 'Someone pulls a drive out of Node 3 and walks out of the data center with it.' },
    { tone: v.tone, k: v.k, text: v.text },
  ];
}
const STARTS = ACT_AT.flatMap((a) => [a, a + STEAL, a + RESULT]);
const LINES = ACTS.flatMap(captions);

export default function Security() {
  const clock = useClock({ rate: 1, duration: LOOP, keys: true, poster: ACT_AT[1] + RESULT + 1, steps: paced(STARTS, LINES.map((c) => [c.k, c.text])) });
  const t = clock.t;
  const act = phaseAt(ACT_AT, t);
  const enc = ACTS[act];
  const v = verdict(enc);
  const caption = LINES[phaseAt(STARTS, t)];

  return (
    <Show clock={clock}
      side={
        <>
          <Points label="The same stolen drive, three ways" items={CARDS} t={t} />
          <KeyChain enc={enc} t={t - ACT_AT[act]} />
        </>
      }
      foot={
        <>
          <Follow tone={caption.tone} k={caption.k}>
            <p>{caption.text}</p>
          </Follow>
          <Kpis
            items={[
              { k: 'Stolen data', v: t - ACT_AT[act] >= RESULT ? v.word : '…', tone: t - ACT_AT[act] >= RESULT ? v.tone : undefined },
              { k: 'Keys kept', v: enc === 'off' ? 'No keys' : enc === 'ext' ? 'Your key server' : 'On the cluster' },
              { k: 'Extra server to run', v: enc === 'ext' ? 'Yes' : 'No', sub: enc === 'ext' ? 'keep it reachable and backed up' : undefined },
              { k: 'Changes for apps', v: 'None', tip: 'Encryption at rest is invisible to VMs and applications: they read and write plain data.' },
            ]}
          />
        </>
      }
    >
      <div class="diagram-scroll">
        <TheftDiagram enc={enc} t={t - ACT_AT[act]} />
      </div>
      <PlayBar
        clock={clock}
        label="Stolen drive animation"
        extra={<Illus why="Three nodes and one copy of each piece shown; real clusters keep two or three copies on different nodes. Key handling (key types, rotation, caching) is simplified." />}
      />
    </Show>
  );
}
