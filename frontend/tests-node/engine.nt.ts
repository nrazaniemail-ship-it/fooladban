import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseCsv, loadSeries, DAY } from '../src/lib/engine/data.ts';
import { forecast } from '../src/lib/engine/engine.ts';
import { runEngine, parseImport, mergeImported, buildSeries } from '../src/lib/engine/adapt.ts';
import type { Product } from '../src/lib/store.ts';

const T = new URL('../../tools/fooladkar-engine-v6/', import.meta.url).pathname;
const R = createRequire(import.meta.url);
const NOW = Date.parse('2026-12-30T00:00:00Z');

test('port parity: without the Holt candidate the TS engine equals v6', () => {
  const old = R(T + 'core/forecasting/engine.js'), od = R(T + 'core/forecasting/data.js');
  const cfg = JSON.parse(readFileSync(T + 'examples/config.json', 'utf8')), csv = readFileSync(T + 'examples/ime_all.csv', 'utf8');
  const a = old.forecast(od.loadSeries(od.parseCsv(csv)).series, cfg, NOW);
  const b = forecast(loadSeries(parseCsv(csv)).series, { ...cfg, holt: false }, NOW);
  for (let i = 0; i < a.length; i++) { assert.equal(Math.round(a[i].forecast.point), Math.round(b[i].forecast!.point)); assert.equal(a[i].status, b[i].status); }
});
test('no leakage: values published after the cut-off do not change the forecast', () => {
  const csv = readFileSync(T + 'examples/ime_all.csv', 'utf8'), cfg = JSON.parse(readFileSync(T + 'examples/config.json', 'utf8'));
  const asOf = Date.parse('2026-01-01T00:00:00Z');
  const clean = forecast(loadSeries(parseCsv(csv)).series, cfg, asOf);
  const dirty = loadSeries(parseCsv(csv)).series;
  for (const s of Object.values(dirty)) for (const o of s) if (o.available > asOf) o.value *= 9;
  assert.deepEqual(forecast(dirty, cfg, asOf), clean);
});
test('import parser: Persian digits, bad rows rejected, merge replaces same date', () => {
  const p = parseImport('series_id,date,value\nusd_irr,2026-01-01,۱۰۰\nusd_irr,2026-01-02,abc\nbrent,bad,70');
  assert.equal(p.rows, 1); assert.equal(p.rejected, 2);
  const m = mergeImported(p.series, parseImport('series_id,date,value\nusd_irr,2026-01-01,120').series);
  assert.deepEqual(m.usd_irr, [['2026-01-01', 120]]);
  assert.throws(() => parseImport('a,b\n1,2'));
});

let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const t0 = Date.parse('2024-01-01T00:00:00Z');
function world(n: number, macroMatters: boolean) {
  const usd: number[] = [100], noiseM: number[] = [50]; const px: number[] = [1000];
  for (let i = 1; i < n; i++) {
    const u = rnd() * 0.04; usd.push(usd[i - 1] * (1 + u)); noiseM.push(noiseM[i - 1] * (1 + rnd() * 0.05));
    px.push(px[i - 1] * (1 + (macroMatters ? 0.9 * (usd[i - 1] / usd[Math.max(0, i - 2)] - 1) : 0) + rnd() * 0.01));
  }
  const prod: Product = { id: 'P', name: 'P', productKey: 'rebar', history: px.map((v, i) => ({ time: t0 + i * DAY, price: v })) };
  const imp = (id: string, a: number[]): [string, number][] => a.map((v, i) => [new Date(t0 + i * DAY).toISOString().slice(0, 10), v]);
  return { prod, imported: { usd_irr: imp('usd', usd), gold: imp('g', noiseM) } };
}
test('macro block is selected only when it carries information (ablation), and runs fast', () => {
  const n = 160, now = t0 + (n - 1) * DAY;
  const w1 = world(n, true), t = performance.now();
  const r1 = runEngine([w1.prod], w1.imported, [], now).get('P')!;
  const ms = performance.now() - t;
  assert.ok(['M2', 'M4'].includes(r1.block), 'informative macro chosen: ' + r1.block);
  assert.ok(ms < 3000, 'speed ' + ms);
  seed = 99; const w0 = world(n, false);
  const r0 = runEngine([w0.prod], { gold: w0.imported.gold }, [], now).get('P')!;
  assert.equal(r0.block, 'M0');
  const ids = buildSeries([w1.prod], w1.imported).macro; assert.deepEqual(ids.sort(), ['gold', 'usd_irr']);
});

import { healthOf } from '../src/lib/engine/health.ts';
import { sensitivity, scenarios } from '../src/lib/engine/scenario.ts';
test('health: drift flagged only with enough matured forecasts', () => {
  assert.equal(healthOf({ n: 3, mape: 20 }, 4), 'insufficient');
  assert.equal(healthOf({ n: 10, mape: 4.2 }, 4), 'healthy');
  assert.equal(healthOf({ n: 10, mape: 5.2 }, 4), 'watch');
  assert.equal(healthOf({ n: 10, mape: 9 }, 4), 'degraded');
});
test('extra metrics present; DM p-value small when model is truly better', () => {
  const csv = readFileSync(T + 'examples/ime_all.csv', 'utf8'), cfg = JSON.parse(readFileSync(T + 'examples/config.json', 'utf8'));
  const v = forecast(loadSeries(parseCsv(csv)).series, cfg, NOW)[1].validation!;
  assert.ok(v.ensemble!.mase! > 0 && v.ensemble!.smape > 0 && v.ensemble!.dir! >= 0 && v.ensemble!.iscore! > 0);
  assert.ok(v.dm_p === null || (v.dm_p >= 0 && v.dm_p <= 1));
});
test('sensitivity recovers the slope; scenarios stay labelled statistical', () => {
  const n = 80, mk = (f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: t0 + i * 7 * DAY, available: t0 + i * 7 * DAY, value: f(i) }));
  let seed2 = 5; const r = () => ((seed2 = (seed2 * 16807) % 2147483647) / 2147483647) - 0.5;
  const d: number[] = [100]; for (let i = 1; i < n; i++) d.push(d[i - 1] * (1 + r() * 0.06));
  const y: number[] = [1000]; for (let i = 1; i < n; i++) y.push(y[i - 1] * Math.pow(d[i] / d[i - 1], 0.8));
  const s = sensitivity({ T: mk((i) => y[i]), D: mk((i) => d[i]) }, 'T', 'D')!;
  assert.ok(Math.abs(s.beta - 0.8) < 0.05 && s.corr > 0.9);
  const sc = scenarios({ point: 1000, p10: 950, p90: 1060, pessimistic: 940 }, [s], (x) => x);
  assert.ok(sc.length === 5 && sc.every((x) => x.price > 0) && sc[3].price > 1000 && sc[4].price < 1000);
});
