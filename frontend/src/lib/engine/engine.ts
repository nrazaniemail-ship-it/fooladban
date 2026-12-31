// Fooladkar forecasting engine: as-of snapshots, online ridge learners, adaptive ensemble, calibrated bands.
// Ported from fooladkar-engine-v6 and extended (damped Holt candidate, block ablation, hit<5% metric).
import { DAY, actuals, periodEnd, timeline, type Frequency, type Obs, type SeriesMap } from './data.ts';
import { mean, quantile, ridgeState, type Ridge } from './math.ts';
import { neighborhood, structuralCost, type Edge, type GNode, type Route } from './graph.ts';

export const VERSION = 'fk-engine-0.4.0';
export interface Config {
  target: string; frequency: Frequency; maxAgeDays: number; minTrain: number; minOrigins: number; maxDepth: number; lags: number[];
  forget: number; lambda: number; eta: number; window: number; minSkill: number; stance: 'seller' | 'buyer'; alpha: number;
  horizons?: number[]; edges?: Edge[]; route?: Route; holt: boolean; hitTarget: number;
}
export const DEFAULTS: Omit<Config, 'target'> = { frequency: 'week', maxAgeDays: 21, minTrain: 60, minOrigins: 30, maxDepth: 5, lags: [0, 1],
  forget: 0.995, lambda: 2, eta: 8, window: 104, minSkill: 0.02, stance: 'seller', alpha: 0.2, holt: true, hitTarget: 5 };

const clamp = (x: number, l = 0.5) => Math.max(-l, Math.min(l, x));
interface Snap { v: number[]; gap: number }
interface Feat { base: number; ar: number[] | null; chain: number[] | null; holt: number | null }
interface Row { t: number; vol: number; base: number; pred: Record<string, number>; weights: Record<string, number>; ens: number;
  floor: number | null; p10: number | null; p50: number | null; p90: number | null; severe: number | null; y: number | null; actual?: number }
interface Ctx { cfg: Config; ends: number[]; nodes: GNode[]; snaps: Record<string, (Snap | null)[]>; truth: (Obs | null)[]; F: (Feat | null)[] }

function axis(obs: Obs[], frequency: Frequency, asOfT: number): number[] {
  const e = timeline(obs, frequency).sort((a, b) => a - b);
  if (frequency !== 'week') return e.filter((t) => t <= asOfT);
  const out: number[] = [];
  for (let t = e[0]; t <= asOfT; t += 7 * DAY) out.push(t);
  return out;
}
function snapshots(obs: Obs[], ends: number[], cfg: Config, depth: number): (Snap | null)[] {
  const q = [...obs].sort((a, b) => a.available - b.available || a.date - b.date);
  const slot: Obs[] = []; let p = 0, last = -1;
  return ends.map((end, t) => {
    for (; p < q.length && q[p].available <= end; p++) {
      let lo = 0, hi = ends.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (ends[m] < q[p].date) lo = m + 1; else hi = m; }
      if (lo < ends.length && (!slot[lo] || q[p].date >= slot[lo].date)) slot[lo] = q[p];
      if (lo < ends.length) last = Math.max(last, lo);
    }
    if (last < 0 || end - slot[last].date > cfg.maxAgeDays * DAY) return null;
    const v: number[] = [];
    for (let k = last, val = slot[last].value; k >= 0 && v.length <= depth; k--) { val = slot[k]?.value ?? val; v.push(val); }
    return { v, gap: t - last };
  });
}
const rets = (s: Snap | null, lag: number): number | null => (s && s.v.length > lag + 1 ? Math.log(s.v[lag] / s.v[lag + 1]) : null);

function features(ctx: Ctx): (Feat | null)[] {
  const { snaps, nodes, cfg, ends } = ctx, spread: (number | null)[] = nodes.map(() => null);
  // damped Holt on log price, using only snapshots known at each origin
  let level: number | null = null, trend = 0;
  return ends.map((_, t) => {
    const own = snaps[cfg.target][t];
    if (!own) return null;
    const lp = Math.log(own.v[0]);
    if (level == null) level = lp; else { const prev: number = level; level = 0.5 * lp + 0.5 * (prev + 0.9 * trend); trend = 0.3 * (level - prev) + 0.7 * 0.9 * trend; }
    const ar = [0, 1, 2].map((k) => rets(own, k));
    const chain: (number | null)[] = [...ar];
    nodes.forEach((n, i) => {
      const d = snaps[n.id][t];
      for (const l of cfg.lags) chain.push(rets(d, n.lag + l));
      if (d && n.lag <= 1) {
        const s = Math.log(own.v[0] / d.v[0]);
        const prevS = spread[i]; const cur: number = prevS == null ? s : 0.97 * prevS + 0.03 * s; spread[i] = cur;
        chain.push(s - cur);
      } else if (n.lag <= 1) chain.push(null);
    });
    return { base: own.v[0], ar: ar.includes(null) ? null : (ar as number[]), chain: nodes.length && !chain.includes(null) ? (chain as number[]) : null,
      holt: cfg.holt ? level + 0.9 * trend - lp : null };
  });
}

function run(ctx: Ctx, h: number): { rows: Row[]; live: Row | null } {
  const { F, truth, ends, cfg } = ctx;
  const y = F.map((f, t) => (f && truth[t + h] ? Math.log(truth[t + h]!.value / f.base) : null));
  const learners: Record<string, Ridge> = {}, loss: Record<string, number> = {}, rows: Row[] = [], resid: number[] = [];
  const byT = new Map<number, Row>();
  let next = 0, level = cfg.alpha, band = 0.1, live: Row | null = null, vol: number | null = null;
  for (let t = 0; t < ends.length; t++) {
    for (; next + h < ends.length && (!truth[next + h] || truth[next + h]!.available <= ends[t]) && next + h <= t; next++) {
      const yn = y[next];
      if (yn == null) continue;
      for (const k of ['ar', 'chain'] as const) { const x = F[next]![k]; if (x) (learners[k] ||= ridgeState(x.length, cfg.forget)).add(x, yn); }
      const r = byT.get(next);
      if (!r) continue;
      for (const [k, v] of Object.entries(r.pred)) loss[k] = 0.97 * (loss[k] ?? Math.abs(yn)) + 0.03 * Math.abs(yn - v);
      resid.push((yn - r.ens) / r.vol);
      if (r.p10 != null && r.p90 != null) band = Math.min(0.2, Math.max(0.01, band + (0.01 * (0.2 - (yn < r.p10 || yn > r.p90 ? 1 : 0))) / 2));
      if (r.floor != null) {
        const breach = cfg.stance === 'seller' ? yn < r.floor : yn > r.floor;
        level = Math.min(0.4, Math.max(0.03, level + 0.01 * (cfg.alpha - (breach ? 1 : 0))));
      }
    }
    const f = F[t];
    if (f?.ar) vol = vol == null ? Math.abs(f.ar[0]) : 0.85 * vol + 0.15 * Math.abs(f.ar[0]);
    if (!f || t < 8) continue;
    const scale = Math.max(vol ?? 0, 0.002);
    const pred: Record<string, number> = { naive: 0 };
    const past = F.slice(Math.max(0, t - 26), t + 1).filter((x): x is Feat => !!x);
    pred.drift = clamp((0.5 * h * Math.log(f.base / past[0].base)) / Math.max(1, past.length - 1));
    if (f.ar) {
      pred.trend = clamp((0.5 * f.ar[0] + 0.3 * f.ar[1] + 0.2 * f.ar[2]) * Math.min(h, 2) * 0.5);
      if (learners.ar && learners.ar.n >= 30) pred.ar = clamp(learners.ar.predict(f.ar, cfg.lambda));
    }
    if (f.holt != null) pred.holt = clamp(f.holt * Math.min(h, 4) * 0.5);
    if (f.chain && learners.chain && learners.chain.n >= Math.max(30, 2 * f.chain.length)) pred.chain = clamp(learners.chain.predict(f.chain, cfg.lambda));
    const ref = loss.naive || 1e-9;
    const raw = Object.keys(pred).map((k) => [k, Math.exp(-cfg.eta * ((loss[k] ?? ref) / ref))] as const);
    const total = raw.reduce((s, [, w]) => s + w, 0);
    const weights = Object.fromEntries(raw.map(([k, w]) => [k, w / total]));
    const ens = raw.reduce((s, [k, w]) => s + (w / total) * pred[k], 0);
    const res = resid.slice(-cfg.window);
    const q = (p: number) => (res.length >= 30 ? ens + scale * quantile(res, p) : null);
    const tail = cfg.stance === 'seller' ? level : 1 - level;
    const row: Row = { t, vol: scale, base: f.base, pred, weights, ens, floor: q(tail), p10: q(band), p50: q(0.5), p90: q(1 - band),
      severe: q(cfg.stance === 'seller' ? 0.025 : 0.975), y: y[t], actual: truth[t + h]?.value };
    rows.push(row); byT.set(t, row);
    if (t === ends.length - 1) live = row;
  }
  return { rows, live };
}

export interface Score { n: number; mae: number; rmse: number; bias: number; skill: number; mape: number; hit: number; smape: number; dir: number | null; iscore: number | null; mase: number | null }
function score(rows: Row[], get: (r: Row) => number | null, hitPct = 5, scale: number | null = null): Score | null {
  const u = rows.filter((r) => get(r) != null && r.actual != null);
  if (!u.length) return null;
  const e = u.map((r) => r.actual! - r.base * Math.exp(get(r)!));
  const ape = u.map((r, i) => (100 * Math.abs(e[i])) / r.actual!);
  const mae = mean(e.map(Math.abs)), naive = mean(u.map((r) => Math.abs(r.actual! - r.base)));
  const f = u.map((r) => r.base * Math.exp(get(r)!));
  const smape = mean(u.map((r, i) => (200 * Math.abs(r.actual! - f[i])) / (Math.abs(r.actual!) + Math.abs(f[i]))));
  const mv = u.filter((r, i) => r.actual !== r.base && f[i] !== r.base);
  const dir = mv.length ? mean(mv.map((r) => +(Math.sign(r.actual! - r.base) === Math.sign(r.base * Math.exp(get(r)!) - r.base)))) : null;
  const iv = u.filter((r) => r.p10 != null && r.p90 != null && r.y != null);
  // 80% interval score in log-return units (x100 = %): width + (2/alpha) * miss
  const iscore = iv.length ? mean(iv.map((r) => 100 * ((r.p90! - r.p10!) + 10 * (Math.max(0, r.p10! - r.y!) + Math.max(0, r.y! - r.p90!))))) : null;
  return { n: u.length, mae, rmse: Math.sqrt(mean(e.map((x) => x * x))), bias: mean(e), skill: naive ? 1 - mae / naive : 0, mape: mean(ape), hit: mean(ape.map((a) => +(a < hitPct))),
    smape, dir, iscore, mase: scale ? mae / scale : null };
}
function pBetter(rows: Row[], block: number): number {
  const d = rows.map((r) => Math.abs(r.actual! - r.base) - Math.abs(r.actual! - r.base * Math.exp(r.ens)));
  let seed = 7, wins = 0;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let b = 0; b < 1000; b++) {
    let s = 0;
    for (let n = 0; n < d.length;) for (let i = Math.floor(rnd() * d.length), k = 0; k < block && n < d.length; k++, n++) s += d[(i + k) % d.length];
    if (s > 0) wins++;
  }
  return wins / 1000;
}

const Phi = (z: number) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
/** One-sided Diebold-Mariano (Harvey small-sample corrected) on absolute errors vs naive; small p = model really better. */
export function dmTest(rows: Row[], h: number): number | null {
  const d = rows.map((r) => Math.abs(r.actual! - r.base) - Math.abs(r.actual! - r.base * Math.exp(r.ens)));
  const n = d.length; if (n < 12) return null;
  const m = mean(d), g = (k: number) => d.reduce((s, x, i) => (i >= k ? s + (x - m) * (d[i - k] - m) : s), 0) / n;
  let v = g(0); for (let k = 1; k < h; k++) v += 2 * g(k);
  if (!(v > 0)) return null;
  const stat = (m / Math.sqrt(v / n)) * Math.sqrt((n + 1 - 2 * h + (h * (h - 1)) / n) / n);
  return 1 - Phi(stat);
}
export interface Forecast { base_price: number; point: number; pessimistic: number | null; severe: number | null; stance: string; p10: number | null; p50: number | null; p90: number | null }
export interface Report {
  product_key: string; horizon: { steps: number; frequency: Frequency }; model_version: string;
  provenance: { data_cutoff: string; last_target_date: string; sources: string[] }; missing_drivers: string[];
  status: 'validated' | 'experimental' | 'insufficient' | 'stale'; decision: 'USABLE' | 'NO_SIGNAL'; reasons: string[];
  forecast: Forecast | null; ensemble_weights?: Record<string, number>;
  validation?: { dm_p: number | null; select: Score | null; holdout: Score | null; ensemble: Score | null; coverage80: number | null; breach_rate: number | null; origins: number; p_beats_naive: number; stable: boolean; meets_target: boolean };
  structural?: unknown;
}

export function forecast(series: SeriesMap, config: Partial<Config> & { target: string }, asOfTime = Date.now()): Report[] {
  const cfg: Config = { ...DEFAULTS, ...config }, target = cfg.target;
  const visible: SeriesMap = Object.fromEntries(Object.entries(series)
    .map(([k, s]) => [k, s.filter((o) => o.available <= asOfTime && o.date <= asOfTime)] as const).filter(([, s]) => s.length));
  if (!visible[target]) return [];
  const ends = axis(visible[target], cfg.frequency, asOfTime);
  const all = neighborhood(cfg.edges || [], target, cfg.maxDepth);
  const nodes = all.filter((n) => visible[n.id]);
  const reachable = neighborhood(cfg.edges || [], target, 50);
  const snaps = Object.fromEntries([target, ...nodes.map((n) => n.id)].map((id) => [id, snapshots(visible[id], ends, cfg, 2 + cfg.maxDepth * 3)]));
  const ctx: Ctx = { cfg, ends, nodes, snaps, truth: actuals(visible[target], ends, cfg.frequency), F: [] };
  ctx.F = features(ctx);
  const lastObs = Math.max(...visible[target].map((o) => o.date));
  const stale = asOfTime - lastObs > cfg.maxAgeDays * DAY;
  return (cfg.horizons || [1]).map((h): Report => {
    const { rows, live } = run(ctx, h);
    const head = { product_key: target, horizon: { steps: h, frequency: cfg.frequency }, model_version: VERSION,
      provenance: { data_cutoff: new Date(ends.at(-1) ?? asOfTime).toISOString(), last_target_date: new Date(lastObs).toISOString(), sources: [target, ...nodes.map((n) => n.id)] },
      missing_drivers: reachable.filter((n) => !nodes.some((x) => x.id === n.id)).map((n) => n.id) };
    const test = rows.filter((r) => r.actual != null && r.floor != null && r.t >= cfg.minTrain + 10);
    if (!live) return { ...head, status: stale ? 'stale' : 'insufficient', decision: 'NO_SIGNAL', forecast: null, reasons: ['داده کافی یا تازه نیست'] };
    const price = (x: number | null) => (x == null ? null : live.base * Math.exp(x));
    const trainEnd = cfg.minTrain + 10; let sc = 0, sn = 0;
    for (let t = 0; t + h < trainEnd && t + h < ctx.truth.length; t++) { const a = ctx.truth[t], b = ctx.truth[t + h]; if (a && b) { sc += Math.abs(b.value - a.value); sn++; } }
    const ensemble = score(test, (r) => r.ens, cfg.hitTarget, sn ? sc / sn : null);
    const half = test.length >> 1;
    const stable = test.length >= 4 && [test.slice(0, half), test.slice(half)].every((p) => (score(p, (r) => r.ens)?.skill ?? 0) > 0);
    const p = test.length ? pBetter(test, Math.max(h, 4)) : 0;
    const coverage80 = test.length ? mean(test.map((r) => +(r.y! >= r.p10! && r.y! <= r.p90!))) : null;
    const breach = test.length ? mean(test.map((r) => +(cfg.stance === 'seller' ? r.y! < r.floor! : r.y! > r.floor!))) : null;
    const reasons: string[] = [];
    if (test.length < cfg.minOrigins) reasons.push(`مبدأ آزمون ناکافی (${test.length}<${cfg.minOrigins})`);
    if (!ensemble || ensemble.skill <= cfg.minSkill) reasons.push('برتری کافی نسبت به Naive ندارد');
    if (p < 0.95) reasons.push('برتری از نظر آماری تأیید نشد');
    if (!stable) reasons.push('در دو نیمه آزمون پایدار نیست');
    if (coverage80 == null || coverage80 < 0.7 || coverage80 > 0.92) reasons.push('بازه ۸۰٪ کالیبره نیست');
    if (breach == null || breach > cfg.alpha + 0.08) reasons.push('کف/سقف بدبینانه بیش از حد شکسته شده');
    if (stale) reasons.push('داده هدف کهنه است');
    const status = stale ? 'stale' : test.length < cfg.minOrigins ? 'insufficient' : reasons.length ? 'experimental' : 'validated';
    const sell = cfg.stance === 'seller';
    const worst = (x: number | null) => (x == null ? null : price(sell ? Math.min(x, live.ens) : Math.max(x, live.ens)));
    const k = test.length >= 20 ? Math.floor(test.length * 0.6) : 0;
    const selectScore = k ? score(test.slice(0, k), (r) => r.ens, cfg.hitTarget) : null, holdout = k ? score(test.slice(k), (r) => r.ens, cfg.hitTarget) : null;
    const meets = !!ensemble && ensemble.mape < cfg.hitTarget && ensemble.skill > 0;
    return { ...head, status, reasons, decision: status === 'validated' ? 'USABLE' : 'NO_SIGNAL',
      forecast: { base_price: live.base, point: price(live.ens)!, pessimistic: worst(live.floor), severe: worst(live.severe), stance: cfg.stance, p10: price(live.p10), p50: price(live.p50), p90: price(live.p90) },
      ensemble_weights: live.weights,
      validation: { dm_p: dmTest(test, h), select: selectScore, holdout, ensemble, coverage80, breach_rate: breach, origins: test.length, p_beats_naive: p, stable, meets_target: meets },
      structural: structuralCost(cfg.route, Object.fromEntries(Object.keys(cfg.route?.inputs || {}).map((id) => [id, snaps[id]?.at(-1)?.v[0]]))) };
  });
}
export { periodEnd };
