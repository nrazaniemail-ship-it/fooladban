// Immutable forecast ledger + realised-error evaluation ("closed loop": forecast → actual arrives → measured error).
import { dailyOf, dayIndex, type Daily } from './relations.ts';
import type { Product } from './store.ts';

export type ForecastKind = 'rel' | 'beh' | 'eng';
export interface LedgerEntry { id: string; productId: string; kind: ForecastKind; madeDay: number; targetDay: number; price: number; established?: boolean }
export type Ledger = LedgerEntry[];
export const LEDGER_KEY = 'fooladkar.forecasts.v1';
const MAX_ENTRIES = 600;

export const entryId = (productId: string, kind: ForecastKind, madeDay: number) => productId + '|' + kind + '|' + madeDay;
/** A forecast made on a given day is never overwritten (no rewriting history). */
export function record(ledger: Ledger, e: Omit<LedgerEntry, 'id'>): Ledger {
  const id = entryId(e.productId, e.kind, e.madeDay);
  if (ledger.some((x) => x.id === id) || !(e.price > 0)) return ledger;
  return [...ledger, { ...e, id }].slice(-MAX_ENTRIES);
}
export interface Accuracy { n: number; mape: number; bias: number }
function actualOn(d: Daily, day: number): number | undefined { return d.get(day) ?? d.get(day + 1) ?? d.get(day - 1); }
/** Mean absolute % error of matured forecasts (target day already observed). Unmatched forecasts are ignored, not counted as errors. */
export function evaluate(ledger: Ledger, products: Product[], today: number, last = 20): Map<string, Accuracy> {
  const daily = new Map(products.map((p) => [p.id, dailyOf(p)] as const));
  const per = new Map<string, number[][]>();
  for (const e of ledger) {
    if (e.targetDay > today) continue;
    const d = daily.get(e.productId); const act = d && actualOn(d, e.targetDay);
    if (!act || act <= 0) continue;
    const k = e.productId + '|' + e.kind;
    const arr = per.get(k) ?? []; arr.push([e.targetDay, Math.abs(e.price - act) / act, (e.price - act) / act]); per.set(k, arr);
  }
  const out = new Map<string, Accuracy>();
  for (const [k, arr] of per) {
    const a = arr.sort((p, q) => p[0] - q[0]).slice(-last);
    out.set(k, { n: a.length, mape: (a.reduce((s, x) => s + x[1], 0) / a.length) * 100, bias: (a.reduce((s, x) => s + x[2], 0) / a.length) * 100 });
  }
  return out;
}
export const todayIndex = (now = Date.now()) => dayIndex(now);
export function loadLedger(raw: string | null): Ledger {
  try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? (v as Ledger).filter((x) => x && typeof x.id === 'string') : []; } catch { return []; }
}
