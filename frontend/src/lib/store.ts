// Local workspace store: reads/writes the same localStorage document as the vanilla PWA ("fooladban.v1")
// so products, history and settings are shared between both UIs.
import type { StorageLike } from './api.ts';

export const STORE_KEY = 'fooladban.v1';
export interface HistoryPoint {
  time: number;
  price: number;
  irrPerKg?: number | null;
}
export interface Product {
  id: string;
  name: string;
  group?: string;
  market?: string;
  marketScope?: string;
  sourceKind?: string;
  sourceRef?: string;
  sourceName?: string;
  productKey?: string;
  catalogId?: string;
  currency?: string;
  measureUnit?: string;
  unit?: string;
  url?: string;
  mode?: string;
  selector?: string;
  regex?: string;
  jsonPath?: string;
  threshold?: number;
  note?: string;
  history: HistoryPoint[];
  checkedAt?: number;
  lastAttemptAt?: number;
  error?: string;
  disabled?: boolean;
  favorite?: boolean;
  imeSourceId?: string;
  externalSymbol?: string;
  specification?: string;
  delivery?: string;
  taxBasis?: string;
  intervalMinutes?: number;
  lastSuccessAt?: number;
  lastError?: string | null;
  productGrade?: string;
  productSize?: string;
  productManufacturer?: string;
}
export interface PriceEvent {
  id: string;
  productId: string;
  name: string;
  old: number;
  price: number;
  change: number;
  time: number;
}
export interface CustomSource {
  id: string;
  name: string;
  market: string;
  url: string;
  type: string;
  enabled: boolean;
  custom: true;
}
export interface PriceRating { productId: string; sourceKey: string; stars: number; price: number; time: number }
export interface Settings {
  priceRatings?: PriceRating[];
  customSources?: CustomSource[];
  interval: number;
  auto: boolean;
  alerts: boolean;
  proxy: string;
  apiUrl: string;
  fxRates: Record<string, number>;
}
export interface LocalState {
  products: Product[];
  events: PriceEvent[];
  deletedIds: string[];
  settings: Settings;
}
export const DEFAULT_SETTINGS: Settings = { interval: 15, auto: true, alerts: true, proxy: '', apiUrl: '', fxRates: { USD_IRR: 0, AED_IRR: 0, EUR_IRR: 0, CNY_IRR: 0, INR_IRR: 0, TRY_IRR: 0, GBP_IRR: 0 } };

export function emptyState(): LocalState {
  return { products: [], events: [], deletedIds: [], settings: { ...DEFAULT_SETTINGS, fxRates: { ...DEFAULT_SETTINGS.fxRates } } };
}
export function loadLocal(storage: StorageLike): LocalState {
  try {
    const s = JSON.parse(storage.getItem(STORE_KEY) || '{}') as Partial<LocalState> | null;
    if (!s || typeof s !== 'object' || Array.isArray(s)) return emptyState();
    const products = (Array.isArray(s.products) ? s.products : [])
      .filter((p): p is Product => !!p && typeof p === 'object' && !!(p as Product).id)
      .map((p) => ({ ...p, history: Array.isArray(p.history) ? p.history.filter((x) => x && Number.isFinite(Number(x.price))) : [] }));
    const st = s.settings && typeof s.settings === 'object' ? s.settings : {};
    return {
      products,
      events: Array.isArray(s.events) ? s.events : [],
      deletedIds: Array.isArray(s.deletedIds) ? s.deletedIds : [],
      settings: { ...DEFAULT_SETTINGS, ...st, fxRates: { ...DEFAULT_SETTINGS.fxRates, ...(st as Settings).fxRates } },
    };
  } catch {
    return emptyState();
  }
}
export function saveLocal(storage: StorageLike, state: LocalState): void {
  const trimmed: LocalState = { ...state, events: state.events.slice(0, 500) };
  try {
    storage.setItem(STORE_KEY, JSON.stringify(trimmed));
  } catch {
    // quota: keep recent history only, like the vanilla app
    const slim: LocalState = { ...trimmed, events: trimmed.events.slice(0, 100), products: trimmed.products.map((p) => ({ ...p, history: p.history.slice(-120) })) };
    storage.setItem(STORE_KEY, JSON.stringify(slim));
  }
}

export interface Pt {
  t: number;
  v: number;
}
/** Price series in IRR/kg when available, otherwise the raw price (never mixes the two within one point). */
export function series(p: Product): Pt[] {
  return (p.history ?? [])
    .map((h) => ({ t: Number(h.time), v: h.irrPerKg && h.irrPerKg > 0 ? h.irrPerKg : Number(h.price) }))
    .filter((x) => x.t > 0 && x.v > 0)
    .sort((a, b) => a.t - b.t);
}
export function pctChange(pts: Pt[], days: number): number | null {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const cut = last.t - days * 864e5;
  let base: Pt | null = null;
  for (const p of pts) {
    if (p.t <= cut) base = p;
    else break;
  }
  base = base ?? pts[0];
  return base.t < last.t && base.v > 0 ? ((last.v - base.v) / base.v) * 100 : null;
}
export type Status = 'off' | 'error' | 'stale' | 'ok' | 'new';
export function productStatus(p: Product, now = Date.now(), staleHours = 48): Status {
  if (p.disabled) return 'off';
  if (p.error) return 'error';
  if (!p.history?.length) return 'new';
  return now - (p.checkedAt || p.history[p.history.length - 1].time) > staleHours * 36e5 ? 'stale' : 'ok';
}
export const STATUS_LABEL: Record<Status, string> = { off: 'غیرفعال', error: 'خطا', stale: 'کهنه', ok: 'سالم', new: 'بدون سابقه' };

export interface HeatCell {
  day: number;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}
/** GitHub contribution-graph analogue: number of recorded price observations per day, bucketed to 5 levels. */
export function activityHeatmap(products: Product[], weeks = 26, now = Date.now()): HeatCell[] {
  const end = Math.floor(now / 864e5);
  const days = weeks * 7;
  const counts = new Map<number, number>();
  for (const p of products) for (const h of p.history ?? []) {
    const d = Math.floor(Number(h.time) / 864e5);
    if (d > end - days && d <= end) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const max = Math.max(0, ...counts.values());
  const cells: HeatCell[] = [];
  for (let d = end - days + 1; d <= end; d++) {
    const c = counts.get(d) ?? 0;
    const level = c === 0 || max === 0 ? 0 : (Math.min(4, Math.ceil((c / max) * 4)) as 1 | 2 | 3 | 4);
    cells.push({ day: d * 864e5, count: c, level });
  }
  return cells;
}
/** Share of products per group, largest first (GitHub "languages" bar). */
export function groupShare(products: Product[]): { name: string; count: number; pct: number }[] {
  const m = new Map<string, number>();
  for (const p of products) m.set(p.group || 'سایر', (m.get(p.group || 'سایر') ?? 0) + 1);
  const total = products.length || 1;
  return [...m.entries()].map(([name, count]) => ({ name, count, pct: (count / total) * 100 })).sort((a, b) => b.count - a.count);
}

/** تغییر آخرین بروزرسانی نسبت به مشاهدهٔ قبلی (برای «سبد منتخب»). */
export function lastChange(pts: Pt[]): { abs: number; pct: number; prev: number; last: number } | null {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1].v;
  const prev = pts[pts.length - 2].v;
  if (!(prev > 0)) return null;
  return { abs: last - prev, pct: ((last - prev) / prev) * 100, prev, last };
}
