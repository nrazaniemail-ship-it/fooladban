// Price-credibility system: users rate a price 1..5 stars; ratings aggregate into a per-source score;
// the score drives two suggested prices ("trusted site" and "calculated weighted mean").
import { series, type PriceRating, type Product } from './store.ts';

export const PRIOR = 3; // neutral score for unrated sources
export const PRIOR_WEIGHT = 2; // pseudo-observations so one rating can't swing a source
export const RELIABLE_MIN = 3; // sources below this are excluded from the calculated price
export const MAX_PRICES = 5;
export const MAX_AGE_MS = 14 * 864e5;

const hostOf = (url?: string): string => { try { return url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
/** Stable source identity of a product: registry id, else source name, else the price URL's host. */
export const sourceKeyOf = (p: Pick<Product, 'sourceRef' | 'sourceName' | 'url'>): string => (p.sourceRef || p.sourceName || hostOf(p.url)).trim();

export interface SourceScore { score: number; count: number }
export type Level = 'unrated' | 'excellent' | 'good' | 'fair' | 'poor';
export const LEVEL_LABEL: Record<Level, string> = { unrated: 'بدون امتیاز', excellent: 'عالی', good: 'خوب', fair: 'متوسط', poor: 'ضعیف' };

/** Latest rating per (product, source) counts; mean smoothed with a neutral prior. */
export function sourceScores(ratings: PriceRating[] | undefined): Map<string, SourceScore> {
  const latest = new Map<string, PriceRating>();
  for (const r of ratings ?? []) {
    if (!r.sourceKey || !(r.stars >= 1 && r.stars <= 5)) continue;
    const k = r.productId + '\u0000' + r.sourceKey;
    const old = latest.get(k);
    if (!old || r.time >= old.time) latest.set(k, r);
  }
  const agg = new Map<string, { sum: number; n: number }>();
  for (const r of latest.values()) {
    const a = agg.get(r.sourceKey) ?? { sum: 0, n: 0 };
    a.sum += r.stars; a.n += 1; agg.set(r.sourceKey, a);
  }
  const out = new Map<string, SourceScore>();
  for (const [k, a] of agg) out.set(k, { score: (a.sum + PRIOR * PRIOR_WEIGHT) / (a.n + PRIOR_WEIGHT), count: a.n });
  return out;
}
export const scoreOf = (m: Map<string, SourceScore>, key: string): SourceScore => m.get(key) ?? { score: PRIOR, count: 0 };
export function levelOf(s: SourceScore): Level {
  if (s.count === 0) return 'unrated';
  return s.score >= 4.2 ? 'excellent' : s.score >= 3.5 ? 'good' : s.score >= 2.5 ? 'fair' : 'poor';
}
export function currentStars(ratings: PriceRating[] | undefined, productId: string, sourceKey: string): number {
  let best: PriceRating | undefined;
  for (const r of ratings ?? []) if (r.productId === productId && r.sourceKey === sourceKey && (!best || r.time >= best.time)) best = r;
  return best?.stars ?? 0;
}
export function withRating(ratings: PriceRating[] | undefined, r: PriceRating): PriceRating[] {
  const rest = (ratings ?? []).filter((x) => !(x.productId === r.productId && x.sourceKey === r.sourceKey));
  return r.stars >= 1 ? [...rest, r] : rest;
}

export interface Suggestion {
  trusted: { price: number; sourceName: string; score: number } | null;
  calc: { price: number; n: number } | null;
}
/** Peers = monitored products with the same productKey (same unit/currency), one freshest price per source. */
export function suggestPrices(fav: Product, products: Product[], scores: Map<string, SourceScore>, now = Date.now()): Suggestion {
  const same = (p: Product) => (fav.productKey ? p.productKey === fav.productKey : p.id === fav.id)
    && (!fav.currency || !p.currency || fav.currency === p.currency) && (!fav.measureUnit || !p.measureUnit || fav.measureUnit === p.measureUnit);
  const bySource = new Map<string, { price: number; t: number; name: string; score: number }>();
  for (const p of products) {
    if (p.disabled || !same(p)) continue;
    const pts = series(p), last = pts[pts.length - 1];
    if (!last || now - last.t > MAX_AGE_MS) continue;
    const key = sourceKeyOf(p) || p.id;
    const prev = bySource.get(key);
    if (!prev || last.t > prev.t) bySource.set(key, { price: last.v, t: last.t, name: p.sourceName || key, score: scoreOf(scores, key).score });
  }
  const all = [...bySource.values()].sort((a, b) => b.score - a.score || b.t - a.t);
  const trusted = all[0] ? { price: all[0].price, sourceName: all[0].name, score: all[0].score } : null;
  const pool = all.filter((x) => x.score >= RELIABLE_MIN).slice(0, MAX_PRICES);
  const w = pool.reduce((s, x) => s + x.score, 0);
  const calc = pool.length ? { price: pool.reduce((s, x) => s + x.price * x.score, 0) / w, n: pool.length } : null;
  return { trusted, calc };
}
