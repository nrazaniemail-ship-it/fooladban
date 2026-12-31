// As-of data layer: an observation that was not yet published is never visible. Ported from fooladkar-engine-v6.
export const DAY = 86400000;
export interface Obs { date: number; available: number; value: number }
export type SeriesMap = Record<string, Obs[]>;
export type Frequency = 'week' | 'day';
const BASIS = ['market', 'price_type', 'currency', 'unit', 'delivery', 'tax'];

function parseTime(s: string, endOfDay?: boolean): number {
  const t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(s) && endOfDay ? s + 'T23:59:59Z' : s);
  if (!Number.isFinite(t)) throw new Error(`تاریخ نامعتبر: ${s}`);
  return t;
}
export function parseCsv(text: string): Record<string, string>[] {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cols = head.split(',').map((s) => s.trim());
  for (const c of ['series_id', 'date', 'available_at', 'value']) if (!cols.includes(c)) throw new Error(`ستون ${c} وجود ندارد`);
  return lines.filter(Boolean).map((l) => {
    const v = l.split(',');
    return Object.fromEntries(cols.map((c, i) => [c, (v[i] || '').trim()]));
  });
}
/** Validate and group; heterogeneous price basis inside one series throws. */
export function loadSeries(rows: Record<string, string>[]): { series: SeriesMap; rejected: number } {
  const out: SeriesMap = {}, basis: Record<string, string> = {};
  let rejected = 0;
  for (const r of rows) {
    const value = Number(r.value);
    if (r.value === '' || !(value > 0) || !r.available_at) { rejected++; continue; }
    const date = parseTime(r.date), available = parseTime(r.available_at, true);
    if (available < date) { rejected++; continue; }
    const key = BASIS.map((b) => r[b] || '').join('|');
    if (basis[r.series_id] !== undefined && basis[r.series_id] !== key) throw new Error(`مبنای قیمت در سری ${r.series_id} یکسان نیست: ${basis[r.series_id]} / ${key}`);
    basis[r.series_id] = key;
    (out[r.series_id] ||= []).push({ date, available, value });
  }
  for (const s of Object.values(out)) s.sort((a, b) => a.date - b.date || a.available - b.available);
  return { series: out, rejected };
}
// Iranian week: Saturday..Friday
export function periodEnd(t: number, frequency: Frequency): number {
  const day = Math.floor(t / DAY);
  if (frequency !== 'week') return (day + 1) * DAY - 1;
  const sinceSat = (new Date(t).getUTCDay() + 1) % 7;
  return (day - sinceSat + 7) * DAY - 1;
}
/** Real sessions of the target; empty days are never invented. */
export const timeline = (obs: Obs[], frequency: Frequency): number[] => [...new Set(obs.map((o) => periodEnd(o.date, frequency)))];
/** First published price of each period = the reference actual. */
export function actuals(obs: Obs[], ends: number[], frequency: Frequency): (Obs | null)[] {
  const first = new Map<number, Obs>();
  for (const o of obs) {
    const k = periodEnd(o.date, frequency), c = first.get(k);
    if (!c || o.date > c.date || (o.date === c.date && o.available < c.available)) first.set(k, o);
  }
  return ends.map((e) => first.get(e) || null);
}
