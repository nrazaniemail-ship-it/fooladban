'use strict';
// داده as-of: هیچ مشاهده‌ای که هنوز منتشر نشده بوده، دیده نمی‌شود.
const DAY = 86400000;
const BASIS = ['market', 'price_type', 'currency', 'unit', 'delivery', 'tax'];

function parseTime(s, endOfDay) {
  const t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(s) && endOfDay ? s + 'T23:59:59Z' : s);
  if (!Number.isFinite(t)) throw new Error(`تاریخ نامعتبر: ${s}`);
  return t;
}

function parseCsv(text) {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cols = head.split(',').map(s => s.trim());
  for (const c of ['series_id', 'date', 'available_at', 'value'])
    if (!cols.includes(c)) throw new Error(`ستون ${c} وجود ندارد`);
  return lines.filter(Boolean).map(l => {
    const v = l.split(',');
    return Object.fromEntries(cols.map((c, i) => [c, (v[i] || '').trim()]));
  });
}

/** اعتبارسنجی و گروه‌بندی؛ مبنای ناهمگون در یک سری خطا می‌دهد. */
function loadSeries(rows) {
  const out = {}, basis = {}, rejected = [];
  for (const r of rows) {
    const value = Number(r.value);
    if (r.value === '' || !(value > 0) || !r.available_at) { rejected.push(r); continue; }
    const date = parseTime(r.date);
    const available = parseTime(r.available_at, true);
    if (available < date) { rejected.push(r); continue; }
    const key = BASIS.map(b => r[b] || '').join('|');
    if (basis[r.series_id] !== undefined && basis[r.series_id] !== key)
      throw new Error(`مبنای قیمت در سری ${r.series_id} یکسان نیست: ${basis[r.series_id]} / ${key}`);
    basis[r.series_id] = key;
    (out[r.series_id] ||= []).push({ date, available, value });
  }
  for (const s of Object.values(out)) s.sort((a, b) => a.date - b.date || a.available - b.available);
  return { series: out, rejected: rejected.length };
}

// هفته ایرانی: شنبه تا جمعه
function periodEnd(t, frequency) {
  const day = Math.floor(t / DAY);
  if (frequency !== 'week') return (day + 1) * DAY - 1;
  const sinceSat = (new Date(t).getUTCDay() + 1) % 7;
  return (day - sinceSat + 7) * DAY - 1;
}

/** نشست‌های واقعی کالای هدف؛ روز خالی ساخته نمی‌شود. */
const timeline = (obs, frequency) => [...new Set(obs.map(o => periodEnd(o.date, frequency)))];

/** برای هر پایان دوره، آخرین مقدار «منتشرشده تا cutoff»؛ مقدار کهنه => null */
function asOf(obs, ends, cutoff, maxAge) {
  const known = new Map();
  for (const o of obs) if (o.available <= cutoff && o.date <= cutoff) known.set(o.date, o.value);
  const dates = [...known.keys()].sort((a, b) => a - b);
  let i = 0;
  return ends.map(end => {
    while (i < dates.length && dates[i] <= end) i++;
    if (!i || end - dates[i - 1] > maxAge * DAY) return null;
    return known.get(dates[i - 1]);
  });
}

/** اولین انتشار قیمت هر دوره (vintage اولیه) = مقدار واقعی مرجع */
function actuals(obs, ends, frequency) {
  const first = new Map();
  for (const o of obs) {
    const k = periodEnd(o.date, frequency);
    const c = first.get(k);
    if (!c || o.date > c.date || (o.date === c.date && o.available < c.available)) first.set(k, o);
  }
  return ends.map(e => first.get(e) || null);
}

module.exports = { DAY, parseCsv, loadSeries, periodEnd, timeline, asOf, actuals };
