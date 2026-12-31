import test from 'node:test';
import assert from 'node:assert/strict';
import { discover, predictByRelation, dayIndex, DAY } from '../src/lib/relations.ts';
import type { Product } from '../src/lib/store.ts';

const t0 = Date.UTC(2026, 0, 1);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const mk = (id: string, key: string, vals: number[]): Product => ({ id, name: id, productKey: key, history: vals.map((v, i) => ({ time: t0 + i * DAY, price: v })) });
function walk(n: number, start = 100) { const o = [start]; for (let i = 1; i < n; i++) o.push(o[i - 1] * (1 + (rnd() - 0.5) * 0.06)); return o; }
const now = t0 + 40 * DAY;

test('follower B = 1.8 × A(t-2) is discovered and established (<5% error)', () => {
  const a = walk(40);
  const b = a.map((_, i) => 1.8 * a[Math.max(0, i - 2)] * (1 + (rnd() - 0.5) * 0.004));
  const { relations, store } = discover([mk('A', 'slab', a), mk('B', 'sheet', b)], {}, now);
  const r = relations.find((x) => x.key === 'A>B')!;
  assert.ok(r, 'relation found');
  assert.equal(r.lag, 2);
  assert.equal(r.status, 'established');
  assert.ok(r.mape < 5);
  assert.ok(store['A>B'].est && store['A>B'].since);
  const pred = predictByRelation('B', relations, [mk('A', 'slab', a), mk('B', 'sheet', b)], now)!;
  assert.ok(Math.abs(pred.price - 1.8 * a[a.length - 1]) / (1.8 * a[a.length - 1]) < 0.03);
  assert.equal(pred.lag, 2);
});
test('independent random walks are not established', () => {
  const { relations } = discover([mk('A', 'x', walk(40)), mk('B', 'y', walk(40, 300))], {}, now);
  assert.ok(relations.every((r) => r.status !== 'established'));
});
test('same commodity (same productKey) is not a relation; short history ignored', () => {
  const a = walk(40);
  assert.equal(discover([mk('A', 'k', a), mk('B', 'k', a.map((v) => v * 2))], {}, now).relations.length, 0);
  assert.equal(discover([mk('A', 'x', a.slice(0, 5)), mk('B', 'y', a.slice(0, 5))], {}, now).relations.length, 0);
});
test('established relation keeps status under hysteresis and daily evals are recorded once per day', () => {
  const a = walk(40), b = a.map((v) => v * 1.5 * (1 + (rnd() - 0.5) * 0.004));
  const ps = [mk('A', 'x', a), mk('B', 'y', b)];
  const r1 = discover(ps, {}, now);
  const r2 = discover(ps, r1.store, now);
  assert.equal(r2.store['A>B'].evals.length, 1);
  const r3 = discover(ps, r2.store, now + DAY);
  assert.equal(r3.store['A>B'].evals.length, 2);
  assert.equal(r3.store['A>B'].since, r1.store['A>B'].since);
  assert.equal(dayIndex(now + DAY) - dayIndex(now), 1);
});
