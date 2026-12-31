#!/usr/bin/env node
'use strict';
// معاملات بورس کالا (CSV با تاریخ شمسی) => ورودی موتور: میانگین موزون هفتگی هر کالا
const fs = require('fs');
const { periodEnd } = require('./core/forecasting/data');

const COLS = { name: ['نام کالا'], date: ['تاریخ معامله'], price: ['قیمت میانگین', 'قیمت پایانی میانگین موزون'], volume: ['حجم معامله', 'حجم قرارداد'] };
const latin = s => String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
const fmt = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
const jalali = t => Object.fromEntries(fmt.formatToParts(t).map(p => [p.type, parseInt(p.value, 10)]));

function toGregorian(s) {
  const m = latin(s).match(/^(1[34]\d\d)[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (!m) return null;
  const [y, mo, d] = m.slice(1).map(Number);
  const guess = Date.UTC(y + 621, 2, 21) + ((mo - 1) * 30.5 + d - 1) * 86400000;
  for (let k = -5; k <= 5; k++) {
    const t = guess + k * 86400000, j = jalali(t);
    if (j.year === y && j.month === mo && j.day === d) return Math.floor(t / 86400000) * 86400000;
  }
  return null;
}

/** خروجی «اکسل» سایت در واقع جدول HTML است */
const htmlRows = s => [...s.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r =>
  [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(c => c[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')));

function parse(text) {
  if (/<table/i.test(text)) return htmlRows(text);
  const rows = [[]]; let cell = '', q = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',' || c === '\t') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(x => x.trim()));
}

/** map: { rebar: 'میلگرد', billet: 'شمش بلوم' } */
function convert(text, map, exclude = ['آلیاژ']) {
  const [head, ...rows] = parse(text);
  const at = Object.fromEntries(Object.entries(COLS).map(([k, v]) => {
    const i = head.map(latin).findIndex(h => v.includes(h));
    if (i < 0) throw new Error(`ستون «${v[0]}» پیدا نشد`);
    return [k, i];
  }));
  const weeks = new Map(); let skipped = 0;
  for (const r of rows) {
    const name = latin(r[at.name]);
    const id = Object.keys(map).find(k => name.startsWith(latin(map[k])));
    if (!id || exclude.some(x => name.includes(x))) continue;
    const day = toGregorian(r[at.date]);
    const [price, volume] = ['price', 'volume'].map(k => Number(latin(r[at[k]]).replace(/[,٬]/g, '')));
    if (day == null || !(price > 0) || !(volume > 0)) { skipped++; continue; }
    const key = id + '|' + periodEnd(day, 'week');
    const w = weeks.get(key) || { id, sum: 0, vol: 0, day };
    w.sum += price * volume; w.vol += volume; w.day = Math.max(w.day, day);
    weeks.set(key, w);
  }
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const out = [...weeks.values()].sort((a, b) => a.id.localeCompare(b.id) || a.day - b.day)
    .map(w => `${w.id},${iso(w.day)},${iso(w.day)},${Math.round(w.sum / w.vol)},IME,weighted_avg,IRR,kg,ex_works,excl`);
  return { csv: ['series_id,date,available_at,value,market,price_type,currency,unit,delivery,tax', ...out].join('\n') + '\n', weeks: out.length, skipped };
}
module.exports = { convert, toGregorian, parse, latin, COLS };

if (require.main === module) {
  const [input, output = 'ime.csv', spec = 'rebar=میلگرد,billet=شمش بلوم'] = process.argv.slice(2);
  if (!input) { console.error('node ime-convert.js trades.csv [ime.csv] ["rebar=میلگرد,billet=شمش بلوم"]'); process.exit(1); }
  const r = convert(fs.readFileSync(input, 'utf8'), Object.fromEntries(spec.split(',').map(p => p.split('='))));
  fs.writeFileSync(output, r.csv);
  console.log(`${r.weeks} هفته نوشته شد؛ ${r.skipped} ردیف ناقص رد شد`);
}
