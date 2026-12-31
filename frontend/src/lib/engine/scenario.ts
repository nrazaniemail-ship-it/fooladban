import { DAY } from './data.ts';
import { periodEnd, type SeriesMap } from './data.ts';
export interface Sensitivity { id: string; beta: number; corr: number; n: number }
const weekly = (s: { date: number; value: number }[]) => { const m = new Map<number, number>(); for (const o of s) m.set(periodEnd(o.date, 'week'), o.value); return m; };
/** Descriptive sensitivity: slope of target weekly log-return on a driver's weekly log-return (statistical, NOT causal). */
export function sensitivity(series: SeriesMap, target: string, driver: string): Sensitivity | null {
  const a = series[target], b = series[driver]; if (!a || !b) return null;
  const A = weekly(a), B = weekly(b), ks = [...A.keys()].filter((k) => B.has(k)).sort((x, y) => x - y);
  const x: number[] = [], y: number[] = [];
  for (let i = 1; i < ks.length; i++) if (ks[i] - ks[i - 1] <= 8 * DAY) { x.push(Math.log(B.get(ks[i])! / B.get(ks[i - 1])!)); y.push(Math.log(A.get(ks[i])! / A.get(ks[i - 1])!)); }
  const n = x.length; if (n < 26) return null;
  const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  if (!(sxx > 0 && syy > 0)) return null;
  return { id: driver, beta: sxy / sxx, corr: sxy / Math.sqrt(sxx * syy), n };
}
export interface Scenario { label: string; price: number; note: string }
/** Base/downside/upside from calibrated bands + ±shock rows for drivers with a usable statistical sensitivity. */
export function scenarios(f: { point: number; p10: number | null; p90: number | null; pessimistic: number | null }, sens: Sensitivity[], names: (id: string) => string, shock = 0.1): Scenario[] {
  const out: Scenario[] = [{ label: 'پایه', price: f.point, note: 'نقطهٔ مرکزی موتور' }];
  if (f.p10 != null) out.push({ label: 'نزولی', price: f.p10, note: 'کران پایین بازهٔ ۸۰٪' });
  if (f.p90 != null) out.push({ label: 'صعودی', price: f.p90, note: 'کران بالای بازهٔ ۸۰٪' });
  for (const s of sens) if (Math.abs(s.corr) >= 0.2) for (const sign of [1, -1]) out.push({ label: `${names(s.id)} ${sign > 0 ? '+' : '−'}${Math.round(shock * 100)}٪`, price: f.point * (1 + sign * s.beta * shock), note: `حساسیت آماری β=${s.beta.toFixed(2)}، همبستگی ${s.corr.toFixed(2)}، ${s.n} هفته؛ علیت اثبات‌شده نیست` });
  return out;
}
