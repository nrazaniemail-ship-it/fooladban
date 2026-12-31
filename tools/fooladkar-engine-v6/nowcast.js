#!/usr/bin/env node
'use strict';
// پس از اعلام عرضه: قیمت معامله = قیمت پایه × (۱ + رقابت معمول اخیر)
const fs = require('fs');
const { toGregorian, parse, latin } = require('./ime-convert');
const { quantile, mean } = require('./core/forecasting/math');

function auctions(text, prefix, exclude = ['آلیاژ']) {
  const [head, ...rows] = parse(text), h = head.map(latin);
  const col = (...names) => { const i = h.findIndex(x => names.includes(x)); if (i < 0) throw new Error(`ستون «${names[0]}» پیدا نشد`); return i; };
  const at = [col('نام کالا'), col('تاریخ معامله'), col('قیمت پایانی میانگین موزون', 'قیمت میانگین'), col('قیمت پایه عرضه'), col('حجم قرارداد', 'حجم معامله')];
  const num = s => Number(latin(s).replace(/[,٬]/g, ''));
  const days = new Map();
  for (const r of rows) {
    const name = latin(r[at[0]]), day = toGregorian(r[at[1]]);
    if (!name.startsWith(latin(prefix)) || exclude.some(x => name.includes(x)) || day == null) continue;
    const [price, base, vol] = at.slice(2).map(i => num(r[i]));
    if (!(price > 0 && base > 0 && vol > 0)) continue;
    const d = days.get(day) || { day, p: 0, b: 0, v: 0 };
    d.p += price * vol; d.b += base * vol; d.v += vol; days.set(day, d);
  }
  return [...days.values()].sort((a, b) => a.day - b.day).map(d => ({ day: d.day, price: d.p / d.v, base: d.b / d.v }));
}

/** آزمون گذشته‌نگر: هر روز فقط از رقابت روزهای قبل استفاده می‌شود */
function backtest(a, window = 26) {
  const rows = [];
  for (let t = window; t < a.length; t++) {
    const prem = a.slice(t - window, t).map(x => x.price / x.base - 1);
    const hat = p => a[t].base * (1 + quantile(prem, p));
    rows.push({ actual: a[t].price, point: hat(0.5), lo: hat(0.1), hi: hat(0.9), naive: a[t - 1].price });
  }
  const mape = k => mean(rows.map(r => Math.abs(r[k] - r.actual) / r.actual));
  return { n: rows.length, mape_nowcast: mape('point'), mape_naive: mape('naive'),
    coverage80: mean(rows.map(r => +(r.actual >= r.lo - 1 && r.actual <= r.hi + 1))) };
}

function predict(a, base, window = 26) {
  const prem = a.slice(-window).map(x => x.price / x.base - 1);
  const q = p => Math.round(base * (1 + quantile(prem, p)));
  return { pessimistic: q(0.2), point: q(0.5), p10: q(0.1), p90: q(0.9) };
}
module.exports = { auctions, backtest, predict };

if (require.main === module) {
  const [file, name, base] = process.argv.slice(2);
  if (!file || !name) { console.error('node nowcast.js trades.xls "نام کالا" [قیمت پایه اعلام‌شده، ریال]'); process.exit(1); }
  const a = auctions(fs.readFileSync(file, 'utf8'), name);
  console.log('آزمون:', backtest(a));
  if (base) console.log('پیش‌بینی:', predict(a, Number(base)));
}
