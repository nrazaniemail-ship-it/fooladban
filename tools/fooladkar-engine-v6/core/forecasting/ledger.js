'use strict';
// دفتر append-only: پیش‌بینی قبل از معلوم‌شدن نتیجه ثبت می‌شود و هرگز بازنویسی نمی‌شود.
const fs = require('fs');
const crypto = require('crypto');
const read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [];

function record(file, reports) {
  const key = r => [r.product_key, r.horizon?.steps, r.model_version, r.forecast?.stance, r.provenance?.data_cutoff].join('|');
  const seen = new Set(read(file).filter(r => r.kind === 'forecast').map(key));
  for (const r of reports) if (r.forecast && !seen.has(key(r))) fs.appendFileSync(file,
    JSON.stringify({ kind: 'forecast', id: crypto.randomUUID(), generated_at: new Date().toISOString(), ...r }) + '\n');
}

/** نتیجه = h-اُمین نشست منتشرشده هدف بعد از آخرین نشست معلوم در زمان پیش‌بینی */
function evaluate(file, series, frequency) {
  const { periodEnd, timeline, actuals } = require('./data');
  const rows = read(file), done = new Set(rows.filter(r => r.kind === 'evaluation').map(r => r.forecast_id));
  const out = [];
  for (const f of rows.filter(r => r.kind === 'forecast' && !done.has(r.id))) {
    const obs = series[f.product_key];
    if (!obs || f.horizon.frequency !== frequency) continue;
    const ends = timeline(obs, frequency);
    const at = ends.indexOf(periodEnd(Date.parse(f.provenance.last_target_date), frequency));
    if (at < 0 || at + f.horizon.steps >= ends.length) continue;
    const a = actuals(obs, ends, frequency)[at + f.horizon.steps];
    // پیش‌بینی‌ای که بعد از انتشار نتیجه ساخته شده، ارزیابی معتبر نیست
    if (a.available <= Date.parse(f.generated_at)) continue;
    const error = a.value - f.forecast.point;
    const ev = { kind: 'evaluation', forecast_id: f.id, actual: a.value, error, ape: 100 * Math.abs(error) / a.value,
      inside_80: f.forecast.p10 == null ? null : a.value >= f.forecast.p10 && a.value <= f.forecast.p90 };
    fs.appendFileSync(file, JSON.stringify(ev) + '\n');
    out.push(ev);
  }
  return out;
}
module.exports = { record, evaluate };
