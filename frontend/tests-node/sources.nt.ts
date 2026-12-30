import test from 'node:test';
import assert from 'node:assert/strict';
import { allSources, buildSource } from '../src/lib/sources.ts';
import { DEFAULT_SOURCES } from '../src/lib/catalog.ts';

test('buildSource validates name and https URL, creates unique ids', () => {
  assert.equal(buildSource({ name: '', url: 'https://a.ir' }, []).ok, false);
  assert.equal(buildSource({ name: 'آهن', url: 'http://a.ir' }, []).ok, false);
  assert.equal(buildSource({ name: 'آهن', url: 'not a url' }, []).ok, false);
  assert.equal(buildSource({ name: 'آهن', url: 'https://localhost' }, []).ok, false);
  const a = buildSource({ name: 'آهن‌ساز', url: 'https://www.Ahan-saz.ir/prices' }, []);
  assert.ok(a.ok && a.source.id === 'custom-ahan-saz-ir' && a.source.market === 'iran' && a.source.custom === true);
  const b = buildSource({ name: 'دوم', url: 'https://ahan-saz.ir/x' }, ['custom-ahan-saz-ir']);
  assert.ok(b.ok && b.source.id === 'custom-ahan-saz-ir-2');
});
test('allSources merges defaults first', () => {
  const c = buildSource({ name: 'x1', url: 'https://x.ir' }, []);
  assert.ok(c.ok);
  const all = allSources(DEFAULT_SOURCES, c.ok ? [c.source] : []);
  assert.equal(all.length, DEFAULT_SOURCES.length + 1);
  assert.equal(all[0].id, DEFAULT_SOURCES[0].id);
  assert.equal(allSources(DEFAULT_SOURCES, undefined).length, DEFAULT_SOURCES.length);
});
