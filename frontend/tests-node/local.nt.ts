import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalProvider } from '../src/lib/localProvider.ts';
import { emptyState, type LocalState } from '../src/lib/store.ts';

function setup() {
  let st: LocalState = emptyState();
  const p = createLocalProvider({ get: () => st, commit: (fn) => void (st = fn(st)) });
  return { p, get: () => st };
}
test('local provider: create/getList/getOne/update/delete over the products resource', async () => {
  const { p, get } = setup();
  const c = await p.create({ resource: 'products', variables: { id: 'a/1', name: 'میلگرد' } });
  assert.equal((c.data as { id: string }).id, 'a/1');
  assert.equal((await p.getList({ resource: 'products' })).total, 1);
  assert.equal(((await p.getOne({ resource: 'products', id: encodeURIComponent('a/1') })).data as { name: string }).name, 'میلگرد');
  await p.update({ resource: 'products', id: 'a/1', variables: { favorite: true } });
  assert.equal(get().products[0].favorite, true);
  assert.equal(get().products[0].name, 'میلگرد');
  await p.deleteOne({ resource: 'products', id: 'a/1' });
  assert.equal(get().products.length, 0);
  assert.deepEqual(get().deletedIds, ['a/1']);
});
test('local provider rejects unknown resources and missing rows', async () => {
  const { p } = setup();
  await assert.rejects(() => p.getList({ resource: 'users' }), /unknown_resource/);
  await assert.rejects(() => p.getOne({ resource: 'products', id: 'x' }), /not_found/);
  await assert.rejects(() => p.update({ resource: 'products', id: 'x', variables: {} }), /not_found/);
});
