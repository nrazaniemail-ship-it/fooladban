'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseCsv, loadSeries } = require('../core/forecasting/data');
const { forecast } = require('../core/forecasting/engine');
const { neighborhood } = require('../core/forecasting/graph');
const { make } = require('../examples/make-synthetic');
const config = require('../examples/config.json');
const load = () => loadSeries(parseCsv(make())).series;
const NOW = Date.parse('2026-12-30T00:00:00Z');

test('زنجیره مصنوعی: مدل از Naive بهتر است', () => {
  const [r] = forecast(load(), { ...config, horizons: [1] }, NOW);
  assert.ok(r.validation.ensemble.skill > 0.05);
  assert.ok(r.forecast.p10 < r.forecast.p90);
});
test('نشت اطلاعات: داده آینده خروجی گذشته را تغییر نمی‌دهد', () => {
  const asOf = Date.parse('2026-01-01T00:00:00Z'), cfg = { ...config, horizons: [2] };
  const clean = forecast(load(), cfg, asOf);
  const dirty = load();
  for (const s of Object.values(dirty)) for (const o of s) if (o.available > asOf) o.value *= 9;
  assert.deepStrictEqual(forecast(dirty, cfg, asOf), clean);
});
test('داده کهنه سیگنال نمی‌دهد', () => {
  const [r] = forecast(load(), { ...config, horizons: [1] }, NOW + 200 * 86400000);
  assert.strictEqual(r.decision, 'NO_SIGNAL');
});
test('تاریخچه کوتاه => insufficient', () => {
  const s = loadSeries(parseCsv(make(40))).series;
  assert.strictEqual(forecast(s, config, Date.parse('2023-08-01'))[0].forecast, null);
});
test('مبنای ناهمگون رد می‌شود', () => {
  assert.throws(() => loadSeries(parseCsv('series_id,date,available_at,value,unit\na,2026-01-01,2026-01-01,1,kg\na,2026-01-02,2026-01-02,1,ton')));
});
test('هر گره گراف یک بار و با تأخیر تجمعی', () => {
  const n = neighborhood(config.edges, 'rebar', 4);
  assert.strictEqual(new Set(n.map(x => x.id)).size, n.length);
  assert.strictEqual(n.find(x => x.id === 'iron_ore').lag, 3);
});

test('سنگ‌آهن (۴ مرحله) وارد مدل می‌شود', () => {
  const [r] = forecast(load(), config, NOW);
  assert.ok(r.provenance.sources.includes('iron_ore'));
});
test('بدبینانه: فروشنده پایین‌تر و خریدار بالاتر از نقطه', () => {
  const [s] = forecast(load(), config, NOW), [b] = forecast(load(), { ...config, stance: 'buyer' }, NOW);
  assert.ok(s.forecast.severe <= s.forecast.pessimistic && s.forecast.pessimistic <= s.forecast.point);
  assert.ok(b.forecast.severe >= b.forecast.pessimistic && b.forecast.pessimistic >= b.forecast.point);
});
test('ثبت دوباره همان پیش‌بینی تکراری نمی‌سازد', () => {
  const fs = require('fs'), f = require('os').tmpdir() + '/fk-' + process.pid;
  const ledger = require('../core/forecasting/ledger'), r = forecast(load(), config, NOW);
  ledger.record(f, r); ledger.record(f, r);
  assert.strictEqual(fs.readFileSync(f, 'utf8').trim().split('\n').length, r.length);
  fs.unlinkSync(f);
});

test('تبدیل داده بورس کالا: تاریخ شمسی و میانگین موزون', () => {
  const { convert, toGregorian } = require('../ime-convert');
  const day = s => new Date(toGregorian(s)).toISOString().slice(0, 10);
  assert.strictEqual(day('۱۴۰۵/۰۱/۰۱'), '2026-03-21');
  assert.strictEqual(day('1403/12/30'), '2025-03-20');
  const r = convert('نام کالا,تاریخ معامله,قیمت میانگین,حجم معامله\nمیلگرد 14,1405/10/05,"100,000",1\nمیلگرد 16,1405/10/06,"200,000",3\nمیلگرد آلیاژ CK15,1405/10/06,900000,5', { rebar: 'میلگرد' });
  assert.strictEqual(r.weeks, 1);
  assert.strictEqual(r.csv.split('\n')[1].split(',')[3], '175000');
});

test('پیش‌بینی پس از اعلام عرضه فقط از گذشته استفاده می‌کند', () => {
  const { backtest, predict } = require('../nowcast');
  const a = Array.from({ length: 40 }, (_, i) => ({ day: i, base: 100 + i, price: (100 + i) * 1.02 }));
  assert.ok(backtest(a).mape_nowcast < 1e-9);
  assert.strictEqual(predict(a, 200).point, 204);
});
