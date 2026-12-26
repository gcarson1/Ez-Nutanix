// Nutanix Cloud Manager (NCM) models: anomaly band, self-service request flow, cost metered
// over a month and compliance score. Pure and deterministic. All numbers are illustrative
// inputs, not product defaults.
import { makeRng } from './rng';

// ── AIOps: anomaly detection against a learned baseline band ──
export interface SeriesPoint {
  h: number; // hour index
  v: number; // metric value (e.g. CPU %)
  lo: number;
  hi: number;
  mean: number;
  out: boolean;
}

/** Hourly CPU % for `days` days with a daily pattern and noise. Seeded. */
export function cpuSeries(days: number, seed = 7): number[] {
  const rnd = makeRng(seed);
  const out: number[] = [];
  for (let h = 0; h < days * 24; h++) {
    const hod = h % 24;
    const day = Math.floor(h / 24);
    const weekend = day % 7 >= 5;
    const business = hod >= 8 && hod <= 18 ? 1 : 0;
    const base = 22 + (weekend ? 4 : 18) * business + 6 * Math.sin(((hod - 6) / 24) * Math.PI * 2);
    out.push(Math.max(1, Math.min(99, base + (rnd() - 0.5) * 8)));
  }
  return out;
}

/**
 * Baseline per hour-of-day (and weekday/weekend) from earlier days, band = mean ± k·sd.
 * A point is an outlier when it falls outside the band. The first `learn` days only train.
 * Outliers are left out of later baselines, so one spike does not widen the next day's band.
 */
export function anomalyBand(series: number[], k: number, learn = 7): SeriesPoint[] {
  const pts: SeriesPoint[] = [];
  for (let h = 0; h < series.length; h++) {
    const hod = h % 24;
    const day = Math.floor(h / 24);
    const weekend = day % 7 >= 5;
    const hist: number[] = [];
    for (let d = 0; d < day; d++) {
      if ((d % 7 >= 5) !== weekend || pts[d * 24 + hod].out) continue;
      hist.push(series[d * 24 + hod]);
    }
    if (day < learn || hist.length < 2) {
      pts.push({ h, v: series[h], lo: NaN, hi: NaN, mean: NaN, out: false });
      continue;
    }
    const mean = hist.reduce((s, x) => s + x, 0) / hist.length;
    const sd = Math.sqrt(hist.reduce((s, x) => s + (x - mean) ** 2, 0) / (hist.length - 1));
    const w = k * Math.max(sd, 2); // floor so a very quiet metric still has a usable band
    const lo = mean - w;
    const hi = mean + w;
    pts.push({ h, v: series[h], lo, hi, mean, out: series[h] < lo || series[h] > hi });
  }
  return pts;
}

/** Add a spike of `size` points at hour `at` (lasting `len` hours). */
export function withSpike(series: number[], at: number, size: number, len = 3): number[] {
  return series.map((v, h) => (h >= at && h < at + len ? Math.min(100, v + size) : v));
}

/** Contiguous stretches where `hit` is true, as [start, end) index pairs. One alert per stretch. */
export function stretches(hit: boolean[]): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = -1;
  hit.forEach((h, i) => {
    if (h && start < 0) start = i;
    if (!h && start >= 0) {
      out.push({ start, end: i });
      start = -1;
    }
  });
  if (start >= 0) out.push({ start, end: hit.length });
  return out;
}

// ── AIOps: one day on one VM, and how long a cluster lasts ──
/** Half the width of the normal range, in CPU points. */
export const DAY_BAND = 10;

/** Normal CPU for hour `h` (0 to 24) of a VM that is busy in working hours. */
export const dayNormal = (h: number) => 18 + 30 / (1 + Math.exp(-(h - 8) * 1.4)) - 26 / (1 + Math.exp(-(h - 19) * 1.2));

/** That VM's CPU on the day of the story: normal, with a spike at 3 a.m. */
export const dayCpu = (h: number) => dayNormal(h) + 3 * Math.sin(h * 2.3) + 2 * Math.sin(h * 5.1) + 42 * Math.exp(-(((h - 3) / 0.55) ** 2));

/** A cluster in percent of today's capacity: used now, growth a day, what one more VM takes, and what idle and oversized VMs hold. */
export const RESOURCES = {
  CPU: { used: 58, perDay: 0.36, perVm: 0.2, waste: 14 },
  Memory: { used: 70, perDay: 0.48, perVm: 0.3, waste: 12 },
  Storage: { used: 47, perDay: 0.3, perVm: 0.16, waste: 3 },
} as const;

/** What one more node adds: the example cluster has four. */
export const NODE_SHARE = 25;
export const GOAL_DAYS = 90;

/** A what-if plan: VMs added, the share of the waste removed (0 to 1), nodes added. */
export interface Plan {
  vms?: number;
  trimmed?: number;
  nodes?: number;
}

/** Days until one resource is full. */
export function runwayDays(r: keyof typeof RESOURCES, { vms = 0, trimmed = 0, nodes = 0 }: Plan = {}): number {
  const { used, perDay, perVm, waste } = RESOURCES[r];
  return Math.max(0, (100 + nodes * NODE_SHARE - used - vms * perVm + trimmed * waste) / perDay);
}

/** The fewest nodes that keep every resource going for the goal, with the waste already removed. */
export function nodesFor(vms: number): number {
  let nodes = 0;
  while ((Object.keys(RESOURCES) as (keyof typeof RESOURCES)[]).some((r) => runwayDays(r, { vms, trimmed: 1, nodes }) < GOAL_DAYS)) nodes++;
  return nodes;
}

// ── self-service ──
export interface CatalogItem {
  id: string;
  label: string;
  vms: number;
  vcpu: number; // per VM at size M
  memGB: number;
  diskGB: number;
  multiVm: boolean;
}

export interface Project {
  id: string;
  label: string;
  quota: { vcpu: number; memGB: number; diskGB: number };
  used: { vcpu: number; memGB: number; diskGB: number };
  /** Requests above this many vCPU need approval (an approval policy). */
  approvalAbove: number;
}

export const SIZE_MULT = { S: 0.5, M: 1, L: 2 } as const;
export type Size = keyof typeof SIZE_MULT;

export interface Demand {
  vcpu: number;
  memGB: number;
  diskGB: number;
}

export function demand(item: CatalogItem, size: Size): Demand {
  const m = SIZE_MULT[size];
  return { vcpu: Math.max(1, item.vcpu * m) * item.vms, memGB: Math.max(1, item.memGB * m) * item.vms, diskGB: item.diskGB * item.vms };
}

export interface Verdict {
  ok: boolean;
  needsApproval: boolean;
  reasons: string[];
  after: Demand;
}

export function evaluate(p: Project, d: Demand, approvalsAvailable: boolean): Verdict {
  const reasons: string[] = [];
  const after = { vcpu: p.used.vcpu + d.vcpu, memGB: p.used.memGB + d.memGB, diskGB: p.used.diskGB + d.diskGB };
  if (after.vcpu > p.quota.vcpu) reasons.push(`vCPU quota: needs ${d.vcpu}, ${p.quota.vcpu - p.used.vcpu} left`);
  if (after.memGB > p.quota.memGB) reasons.push(`Memory quota: needs ${d.memGB} GB, ${p.quota.memGB - p.used.memGB} GB left`);
  if (after.diskGB > p.quota.diskGB) reasons.push(`Storage quota: needs ${d.diskGB} GB, ${p.quota.diskGB - p.used.diskGB} GB left`);
  const needsApproval = approvalsAvailable && d.vcpu > p.approvalAbove;
  return { ok: reasons.length === 0, needsApproval, reasons, after };
}

export interface ProvStep {
  id: 'policy' | 'approve' | 'create' | 'config' | 'ready' | 'refused';
  label: string;
  dur: number; // seconds (illustrative)
}

export function provSteps(item: CatalogItem, needsApproval: boolean): ProvStep[] {
  const s: ProvStep[] = [{ id: 'policy', label: 'Check quota and policy', dur: 2 }];
  if (needsApproval) s.push({ id: 'approve', label: 'Wait for approval', dur: 4 });
  s.push({ id: 'create', label: item.vms > 1 ? `Create ${item.vms} VMs from the blueprint` : 'Create the VM from the blueprint', dur: 3 + item.vms });
  s.push({ id: 'config', label: 'Run install and configuration tasks', dur: 4 });
  s.push({ id: 'ready', label: 'Ready: owner, project and categories applied', dur: 1 });
  return s;
}

/** The steps a request goes through: refused at the policy check, or provisioned. */
export function requestSteps(item: CatalogItem, v: Verdict): ProvStep[] {
  if (!v.ok) return [{ id: 'policy', label: 'Check quota and policy', dur: 2 }, { id: 'refused', label: 'Blocked, with the reason', dur: 3 }];
  return provSteps(item, v.needsApproval);
}

/** Which step is running at time t, and how far through it (0..1). */
export function stepAt(steps: ProvStep[], t: number): { idx: number; frac: number; done: boolean } {
  let acc = 0;
  for (let i = 0; i < steps.length; i++) {
    if (t < acc + steps[i].dur) return { idx: i, frac: Math.max(0, (t - acc) / steps[i].dur), done: false };
    acc += steps[i].dur;
  }
  return { idx: steps.length - 1, frac: 1, done: true };
}

/** The Self-Service story: one project and four requests in a row (see the module's cards). */
export const SS_LINUX: CatalogItem = { id: 'linux', label: 'Linux VM', vms: 1, vcpu: 4, memGB: 8, diskGB: 100, multiVm: false };
export const SS_APP: CatalogItem = { id: 'app', label: '3-tier web app', vms: 4, vcpu: 4, memGB: 16, diskGB: 200, multiVm: true };
export const SS_PROJECT: Project = { id: 'web', label: 'web-shop', quota: { vcpu: 48, memGB: 192, diskGB: 3000 }, used: { vcpu: 16, memGB: 64, diskGB: 800 }, approvalAbove: 8 };
export const SS_REQUESTS: { item: CatalogItem; size: Size }[] = [
  { item: SS_LINUX, size: 'M' },
  { item: SS_APP, size: 'M' },
  { item: SS_APP, size: 'M' },
  { item: SS_APP, size: 'S' },
];

/** Requests evaluated in order: each sees the project as the earlier approved ones left it. */
export function runRequests(project: Project, reqs: { item: CatalogItem; size: Size }[]): { p: Project; d: Demand; v: Verdict }[] {
  let used = project.used;
  return reqs.map((r) => {
    const p = { ...project, used };
    const d = demand(r.item, r.size);
    const v = evaluate(p, d, true);
    if (v.ok) used = v.after;
    return { p, d, v };
  });
}

// ── cost showback ──
export interface Rates {
  vcpuMonth: number;
  memGBMonth: number;
  tbMonth: number;
}

export interface Usage {
  project: string;
  vcpu: number;
  memGB: number;
  tb: number;
  budget: number;
}

export function monthlyCost(u: Pick<Usage, 'vcpu' | 'memGB' | 'tb'> & Partial<Usage>, r: Rates): number {
  return u.vcpu * r.vcpuMonth + u.memGB * r.memGBMonth + u.tb * r.tbMonth;
}

export type BudgetState = 'ok' | 'warn' | 'over';

export function budgetState(cost: number, budget: number, warnAt = 0.8): BudgetState {
  if (cost > budget) return 'over';
  if (cost >= budget * warnAt) return 'warn';
  return 'ok';
}

/** From day `from` on, daily use is `factor` times the planned rate, until the next change. */
export interface Surge {
  from: number;
  factor: number;
}

/** One change, several (any order) or none. */
type Changes = Surge | Surge[] | undefined;
const changeList = (c: Changes): Surge[] => (!c ? [] : Array.isArray(c) ? [...c].sort((a, b) => a.from - b.from) : [c]);

/** Daily use on `day` as a multiple of the planned rate. */
export function factorAt(day: number, changes?: Changes): number {
  let f = 1;
  for (const c of changeList(changes)) if (day >= c.from) f = c.factor;
  return f;
}

/**
 * Cost metered by `day` (0..days) for a project whose planned month costs `monthly`,
 * spent evenly across the month, with optional changes in the daily rate.
 */
export function accrued(monthly: number, day: number, days = 30, changes?: Changes): number {
  const d = Math.max(0, Math.min(days, day));
  const perDay = monthly / days;
  let total = 0;
  let at = 0;
  let f = 1;
  for (const c of changeList(changes)) {
    const to = Math.min(d, Math.max(at, c.from));
    total += perDay * f * (to - at);
    at = to;
    if (c.from >= d) return total;
    f = c.factor;
  }
  return total + perDay * f * (d - at);
}

/** Where the month ends if the rate on `day` holds for the rest of it. */
export function paceEnd(monthly: number, day: number, days = 30, changes?: Changes): number {
  const d = Math.max(0, Math.min(days, day));
  return accrued(monthly, d, days, changes) + (monthly / days) * factorAt(d, changes) * (days - d);
}

/** First day (fractional) the metered cost reaches `state`, or null if it does not this month. */
export function crossDay(monthly: number, budget: number, state: 'warn' | 'over', days = 30, changes?: Changes, warnAt = 0.8): number | null {
  const reached = (d: number) => {
    const s = budgetState(accrued(monthly, d, days, changes), budget, warnAt);
    return state === 'over' ? s === 'over' : s !== 'ok';
  };
  if (!reached(days)) return null;
  let lo = 0;
  let hi = days;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (reached(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

// ── the Cost story: the full cost becomes rates, rates become a bill for each team ──
/** What the whole platform costs in a month, by cost head. */
export const COST_HEADS = [
  { k: 'Hardware', v: 24000 },
  { k: 'Software', v: 18000 },
  { k: 'People', v: 8000 },
  { k: 'Facilities', v: 6000 },
  { k: 'Services', v: 3000 },
  { k: 'Telecom', v: 1000 },
] as const;
export const COST_TOTAL = COST_HEADS.reduce((a, h) => a + h.v, 0);
/** Rates that share out exactly that total over what the VMs were given. */
export const COST_RATES: Rates = { vcpuMonth: 40, memGBMonth: 5, tbMonth: 600 };
/** The teams (cost centers) and what their VMs were given. */
export const COST_CENTERS: Usage[] = [
  { project: 'Web team', vcpu: 180, memGB: 800, tb: 20, budget: 25000 },
  { project: 'Analytics', vcpu: 140, memGB: 600, tb: 22, budget: 25000 },
  { project: 'Dev-test', vcpu: 160, memGB: 500, tb: 5, budget: 10000 },
  { project: 'No owner yet', vcpu: 20, memGB: 100, tb: 3, budget: 0 },
];
/** One VM of the example size, and what it costs a month whether it is busy or idle. */
export const EXAMPLE_VM = { vcpu: 4, memGB: 16, tb: 0.2 };
export const VM_COST = monthlyCost(EXAMPLE_VM, COST_RATES);

// ── the Self-Service story: one web app ordered in three sizes ──
/** Web VMs in each size; the balancer, app and database VMs are the same in all three. */
export const ORDER_WEBS = { Small: 2, Medium: 4, Large: 8 } as const;
export type OrderSize = keyof typeof ORDER_WEBS;
export const WEB_VCPU = 2;
/** vCPU left in the project, and the monthly cost above which someone must approve. */
export const ORDER_LEFT = 28;
export const ORDER_APPROVE = 1800;

export const orderVcpu = (size: OrderSize) => 14 + WEB_VCPU * ORDER_WEBS[size];
/** Estimated monthly cost of that many vCPU, each with the example VM's share of memory and storage, at the Cost story's rates. */
export const orderCost = (vcpu: number) => (vcpu / EXAMPLE_VM.vcpu) * VM_COST;

// ── security compliance ──
export interface Check {
  id: string;
  label: string;
  fix: string;
  pass: boolean;
  sev: 'high' | 'medium' | 'low';
}

export const SEV_WEIGHT = { high: 3, medium: 2, low: 1 } as const;

export function score(checks: Check[]): number {
  const tot = checks.reduce((s, c) => s + SEV_WEIGHT[c.sev], 0);
  const ok = checks.reduce((s, c) => s + (c.pass ? SEV_WEIGHT[c.sev] : 0), 0);
  return tot ? Math.round((ok / tot) * 100) : 100;
}
