import test from 'node:test';
import assert from 'node:assert/strict';
import { record, evaluate } from '../src/lib/forecastLedger.ts';
import { DAY } from '../src/lib/relations.ts';
import type { Product } from '../src/lib/store.ts';

const t0 = Date.UTC(2026, 0, 1), day0 = Math.floor(t0 / DAY);
const p: Product = { id: 'B', name: 'B', history: [{ time: t0, price: 100 }, { time: t0 + 3 * DAY, price: 110 }] };

test('ledger is immutable per (product, kind, day) and ignores non-positive prices', () => {
  let l = record([], { productId: 'B', kind: 'rel', madeDay: day0, targetDay: day0 + 3, price: 105 });
  l = record(l, { productId: 'B', kind: 'rel', madeDay: day0, targetDay: day0 + 3, price: 999 });
  l = record(l, { productId: 'B', kind: 'beh', madeDay: day0, targetDay: day0 + 3, price: -1 });
  assert.equal(l.length, 1); assert.equal(l[0].price, 105);
});
test('matured forecasts are scored against the realised price; unmatured/unmatched are ignored', () => {
  let l = record([], { productId: 'B', kind: 'rel', madeDay: day0, targetDay: day0 + 3, price: 105 });
  l = record(l, { productId: 'B', kind: 'beh', madeDay: day0, targetDay: day0 + 30, price: 50 });
  const acc = evaluate(l, [p], day0 + 10);
  const a = acc.get('B|rel')!;
  assert.equal(a.n, 1);
  assert.ok(Math.abs(a.mape - (5 / 110) * 100) < 1e-9);
  assert.ok(a.bias < 0);
  assert.equal(acc.has('B|beh'), false);
});
