// Price-relationship discovery between steel-chain products (e.g. slab → hot-rolled sheet, slab → sponge iron).
// For every ordered pair (leader A → follower B) and lag L: ln B(t) = a + b·ln A(t−L), fitted by OLS on daily prices.
// Each relation is verified WALK-FORWARD: every test day is predicted from a model fitted only on earlier days.
// Mean absolute % error < 5 % (with enough tests and a real return correlation) ⇒ the relation is "established".
import { series, type Product } from './store.ts';
import type { StorageLike } from './api.ts';

export const DAY = 864e5;
export const LAGS = [1, 2, 3, 5, 7]; // leading relations only: a forecast needs the leader to be known `lag` days ahead
export const MIN_DAYS = 10;
export const MIN_PAIRS = 14;
export const MIN_TRAIN = 6;
export const MIN_TESTS = 8;
export const MAX_TESTS = 10;
export const ESTABLISH_MAPE = 5;
export const DEMOTE_MAPE = 7.5; // hysteresis: an established relation stays until error exceeds this
export const SHOW_MAPE = 15;
export const MIN_CORR = 0.2;
export const CARRY_DAYS = 7;
export const STORE_KEY_REL = 'fooladkar.relations.v1';

export type Daily = Map<number, number>;
export const dayIndex = (t: number): number => Math.floor(t / DAY);
export function dailyOf(p: Product): Daily {
  const m: Daily = new Map();
  for (const x of series(p)) m.set(dayIndex(x.t), x.v); // series() is time-sorted → last value of the day wins
  return m;
}
export function valueAt(d: Daily, day: number): number | undefined {
  for (let k = 0; k <= CARRY_DAYS; k++) { const v = d.get(day - k); if (v !== undefined) return v; }
  return undefined;
}
function ols(x: number[], y: number[]): { a: number; b: number } | null {
  const n = x.length; if (n < 2) return null;
  const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
  if (sxx < 1e-12) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b };
}
function pearson(x: number[], y: number[]): number | null {
  const n = x.length; if (n < MIN_TESTS) return null;
  const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
  return sxx < 1e-12 || syy < 1e-12 ? null : sxy / Math.sqrt(sxx * syy);
}
export interface Fit { a: number; b: number; lag: number; mape: number; naiveMape: number; skill: number; tests: number; corr: number; pairs: number }
export function evaluate(A: Daily, B: Daily, lag: number): Fit | null {
  const days = [...B.keys()].sort((p, q) => p - q);
  const P: { day: number; x: number; y: number; yv: number }[] = [];
  for (const day of days) {
    const av = valueAt(A, day - lag), bv = B.get(day);
    if (av && bv && av > 0 && bv > 0) P.push({ day, x: Math.log(av), y: Math.log(bv), yv: bv });
  }
  if (P.length < MIN_PAIRS) return null;
  const tests = Math.min(MAX_TESTS, P.length - MIN_TRAIN);
  let ape = 0, nape = 0;
  for (let i = P.length - tests; i < P.length; i++) {
    const m = ols(P.slice(0, i).map((q) => q.x), P.slice(0, i).map((q) => q.y));
    if (!m) return null;
    ape += Math.abs(Math.exp(m.a + m.b * P[i].x) - P[i].yv) / P[i].yv;
    // fair baseline for an L-day-ahead forecast: "price stays where it was L days ago"
    const base = valueAt(B, P[i].day - lag) ?? P[i - 1].yv;
    nape += Math.abs(base - P[i].yv) / P[i].yv;
  }
  const full = ols(P.map((q) => q.x), P.map((q) => q.y));
  if (!full) return null;
  const dx: number[] = [], dy: number[] = [];
  for (let i = 1; i < P.length; i++) { dx.push(P[i].x - P[i - 1].x); dy.push(P[i].y - P[i - 1].y); }
  const mape = (ape / tests) * 100, naiveMape = (nape / tests) * 100;
  return { ...full, lag, mape, naiveMape, skill: naiveMape > 0 ? 1 - mape / naiveMape : 0, tests, corr: pearson(dx, dy) ?? 0, pairs: P.length };
}

export interface RelEval { day: number; mape: number }
export interface RelRecord { est: boolean; since?: number; evals: RelEval[] }
export type RelStore = Record<string, RelRecord>;
export interface Relation extends Fit { key: string; from: string; to: string; status: 'established' | 'candidate'; since?: number; evals: RelEval[] }

const pkey = (p: Product) => p.productKey || p.id;
export function discover(products: Product[], store: RelStore, now: number): { relations: Relation[]; store: RelStore } {
  const today = dayIndex(now);
  const daily = new Map<string, Daily>();
  for (const p of products) if (!p.disabled) { const d = dailyOf(p); if (d.size >= MIN_DAYS) daily.set(p.id, d); }
  const next: RelStore = { ...store };
  const relations: Relation[] = [];
  for (const a of products) for (const b of products) {
    const A = daily.get(a.id), B = daily.get(b.id);
    if (!A || !B || a.id === b.id || pkey(a) === pkey(b)) continue;
    let best: Fit | null = null;
    for (const lag of LAGS) { const f = evaluate(A, B, lag); if (f && (!best || f.mape < best.mape)) best = f; }
    if (!best || best.mape > SHOW_MAPE) continue;
    const key = a.id + '>' + b.id, prev = store[key];
    const verified = best.mape < ESTABLISH_MAPE && best.tests >= MIN_TESTS && best.corr >= MIN_CORR && best.skill > 0; // must also beat the naive baseline
    const keeps = !!prev?.est && best.mape < DEMOTE_MAPE && best.corr >= MIN_CORR;
    const est = verified || keeps;
    const evals = (prev?.evals ?? []).filter((e) => e.day !== today).concat({ day: today, mape: best.mape }).slice(-60);
    const since = est ? (prev?.est ? prev.since ?? now : now) : undefined;
    next[key] = { est, since, evals };
    relations.push({ ...best, key, from: a.id, to: b.id, status: est ? 'established' : 'candidate', since, evals });
  }
  relations.sort((p, q) => (p.status === q.status ? p.mape - q.mape : p.status === 'established' ? -1 : 1));
  return { relations, store: next };
}

export interface RelPrediction { price: number; lag: number; mape: number; established: boolean; fromId: string }
/** Predict the follower's price `lag` days ahead from the leader's latest price using its best relation. */
export function predictByRelation(productId: string, relations: Relation[], products: Product[], now: number): RelPrediction | null {
  const mine = relations.filter((r) => r.to === productId);
  const r = mine.find((x) => x.status === 'established') ?? mine[0];
  if (!r) return null;
  const lead = products.find((p) => p.id === r.from);
  const av = lead ? valueAt(dailyOf(lead), dayIndex(now)) : undefined;
  if (!av || av <= 0) return null;
  return { price: Math.exp(r.a + r.b * Math.log(av)), lag: r.lag, mape: r.mape, established: r.status === 'established', fromId: r.from };
}

export function loadRelStore(storage: Pick<StorageLike, 'getItem'>): RelStore {
  try { const v = JSON.parse(storage.getItem(STORE_KEY_REL) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as RelStore) : {}; } catch { return {}; }
}
