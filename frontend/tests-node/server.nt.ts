import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeServer, refreshPayload, needsServerRefresh, imeHealth, type ServerSource } from '../src/lib/server.ts';
import { emptyState } from '../src/lib/store.ts';

const src = (over: Partial<ServerSource> = {}): ServerSource => ({ id: 's1', product_key: 'rebar', product_name: 'میلگرد', source_kind: 'ime', enabled: 1, last_success_at: 2000, last_attempt_at: 2000, ...over });

test('mergeServer creates products from server sources and takes history from observations', () => {
  const st = mergeServer(emptyState(), {
    sources: [src()],
    observations: [{ source_id: 's1', raw_price: 120, observed_at: 2000, irr_per_kg: 120 }, { source_id: 's1', raw_price: 100, observed_at: 1000 }, { source_id: 's1', raw_price: -5, observed_at: 3000 }],
    events: [{ id: 'e1', product_key: 'rebar', source_id: 's1', old_price: 100, new_price: 120, change_pct: 20, created_at: 2000 }],
  });
  assert.equal(st.products.length, 1);
  assert.deepEqual(st.products[0].history.map((h) => h.price), [100, 120]);
  assert.equal(st.products[0].imeSourceId, 's1');
  assert.equal(st.products[0].checkedAt, 2000);
  assert.equal(st.events[0].change, 20);
  assert.equal(st.events[0].name, 'میلگرد');
});
test('mergeServer keeps local fields, is idempotent for events, respects deleted ids and disabled flag', () => {
  const base = emptyState();
  base.products.push({ id: 's1', name: 'x', history: [], favorite: true, threshold: 3 });
  base.deletedIds.push('gone');
  const data = { sources: [src({ enabled: 0, last_error: 'boom' }), src({ id: 'gone' })], observations: [], events: [{ id: 'e1', product_key: 'rebar', source_id: 's1', old_price: 1, new_price: 2, change_pct: 100, created_at: 5 }] };
  const a = mergeServer(base, data);
  const b = mergeServer(a, data);
  assert.equal(a.products.length, 1);
  assert.equal(a.products[0].favorite, true);
  assert.equal(a.products[0].threshold, 3);
  assert.equal(a.products[0].disabled, true);
  assert.equal(a.products[0].error, 'boom');
  assert.equal(b.events.length, 1);
  assert.equal(a.products[0].history.length, 0, 'no observations: local history is preserved');
});
test('refreshPayload and needsServerRefresh', () => {
  const p = { id: 'p1', name: 'ورق', history: [], productKey: 'hot-rolled', url: 'https://x.test/p', sourceKind: 'free_market', mode: 'json', jsonPath: 'a.b', threshold: 1 };
  const body = refreshPayload(p, 30);
  assert.equal(body.parser_mode, 'json');
  assert.equal(body.json_path, 'a.b');
  assert.equal(body.interval_minutes, 30);
  assert.equal(refreshPayload({ ...p, mode: 'auto', sourceKind: 'web' }).source_kind, 'other');
  assert.equal(needsServerRefresh(p), true);
  assert.equal(needsServerRefresh({ ...p, sourceKind: 'ime' }), false);
  assert.equal(needsServerRefresh({ ...p, url: 'http://x' }), false);
  assert.equal(needsServerRefresh({ ...p, productKey: '' }), false);
  assert.equal(needsServerRefresh({ ...p, disabled: true }), false);
});
test('imeHealth reports staleness and failures', () => {
  const now = 1e12;
  assert.deepEqual(imeHealth([], now), { count: 0, latest: null, failing: 0, stale: false });
  const h = imeHealth([src({ last_success_at: now - 48 * 36e5 }), src({ id: 's2', last_error: 'x', last_success_at: now - 3600e3 })], now);
  assert.equal(h.count, 2);
  assert.equal(h.failing, 1);
  assert.equal(h.stale, false);
  assert.equal(imeHealth([src({ last_success_at: now - 48 * 36e5 })], now).stale, true);
});
