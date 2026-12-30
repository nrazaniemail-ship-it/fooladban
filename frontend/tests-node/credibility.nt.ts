import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceScores, suggestPrices, levelOf, scoreOf, withRating, currentStars } from '../src/lib/credibility.ts';
import type { Product, PriceRating } from '../src/lib/store.ts';

const now = Date.now();
const prod = (id: string, src: string, price: number, ageDays = 0): Product => ({ id, name: id, productKey: 'rebar', sourceRef: src, sourceName: src, history: [{ time: now - ageDays * 864e5, price }] });
const rate = (productId: string, sourceKey: string, stars: number, time = now): PriceRating => ({ productId, sourceKey, stars, price: 1, time });

test('scores smooth toward neutral and use latest rating per product', () => {
  const m = sourceScores([rate('a', 's1', 5, 1), rate('a', 's1', 1, 2), rate('b', 's1', 5)]);
  assert.equal(m.get('s1')!.count, 2);
  assert.equal(m.get('s1')!.score, (1 + 5 + 6) / 4);
  assert.equal(levelOf(scoreOf(m, 'none')), 'unrated');
  assert.equal(levelOf({ score: 4.5, count: 3 }), 'excellent');
});
test('withRating replaces and clears', () => {
  let r = withRating([], rate('a', 's', 4));
  r = withRating(r, rate('a', 's', 2, now + 1));
  assert.equal(r.length, 1); assert.equal(currentStars(r, 'a', 's'), 2);
  assert.equal(withRating(r, rate('a', 's', 0)).length, 0);
});
test('suggestPrices: trusted = best-scored source; calc = score-weighted mean of reliable sources', () => {
  const ps = [prod('a', 'good', 100), prod('b', 'ok', 200), prod('c', 'bad', 1000)];
  const m = sourceScores([rate('a', 'good', 5), rate('a', 'good', 5), rate('b', 'ok', 3), rate('c', 'bad', 1)]);
  const s = suggestPrices(ps[0], ps, m, now);
  assert.equal(s.trusted!.sourceName, 'good');
  assert.equal(s.calc!.n, 2); // bad excluded
  const wg = m.get('good')!.score, wo = m.get('ok')!.score;
  assert.ok(Math.abs(s.calc!.price - (100 * wg + 200 * wo) / (wg + wo)) < 1e-9);
});
test('stale prices and other product keys are ignored; max 5 prices', () => {
  const ps = [prod('a', 's0', 100), prod('old', 'sx', 999, 30), { ...prod('o', 'so', 5), productKey: 'other' }, ...[1, 2, 3, 4, 5, 6].map((i) => prod('p' + i, 's' + i, 100 + i))];
  const s = suggestPrices(ps[0], ps, new Map(), now);
  assert.equal(s.calc!.n, 5);
  assert.ok(s.trusted);
});
test('no productKey → only itself', () => {
  const a = { ...prod('a', 's', 50), productKey: undefined };
  const s = suggestPrices(a, [a, prod('b', 't', 70)], new Map(), now);
  assert.equal(s.calc!.price, 50);
});
