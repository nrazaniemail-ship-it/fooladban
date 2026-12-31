import test from 'node:test';
import assert from 'node:assert/strict';
import { backupText, parseBackup, usage, loadAuto } from '../src/lib/backup.ts';
const mem = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null, get length() { return Object.keys(o).length; }, key: (i: number) => Object.keys(o)[i] ?? null });
const state = { products: [{ id: 'a', name: 'A', history: [{ time: 1, price: 5 }] }], events: [], deletedIds: [], settings: { interval: 15, auto: true, alerts: true, proxy: '', apiUrl: '', fxRates: {} } };
test('backup round trip keeps products and extras, never tokens', () => {
  const s = mem({ 'fooladban.v1': JSON.stringify(state), 'fooladkar.relations.v1': '{"x":1}', 'fooladkar.token': 'SECRET' });
  const text = backupText(s, 0);
  assert.ok(!text.includes('SECRET'));
  const b = parseBackup(text);
  assert.equal(b.state.products[0].id, 'a');
  assert.equal(b.extras['fooladkar.relations.v1'], '{"x":1}');
});
test('invalid or foreign files are rejected', () => {
  assert.throws(() => parseBackup('not json'));
  assert.throws(() => parseBackup('{"app":"other","version":1,"state":{"products":[]}}'));
  assert.throws(() => parseBackup('{"app":"fooladkar","version":1,"state":{}}'));
});
test('usage counts UTF-16 bytes against 5MB; auto config sanitised', () => {
  const u = usage(mem({ k: 'x'.repeat(1024 * 1024) }));
  assert.equal(u.pct, 40);
  assert.deepEqual(loadAuto('{"enabled":true,"minutes":7}'), { enabled: true, minutes: 60, last: undefined });
});
