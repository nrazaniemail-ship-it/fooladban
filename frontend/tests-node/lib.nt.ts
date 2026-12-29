import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeText, relativeTime, faPct } from '../src/lib/format.ts';
import { parseQuery, applyQuery, toggleToken } from '../src/lib/query.ts';
import { rank } from '../src/lib/palette.ts';
import { lastChange, loadLocal, saveLocal, series, pctChange, productStatus, activityHeatmap, groupShare, STORE_KEY } from '../src/lib/store.ts';
import type { Product } from '../src/lib/store.ts';
import { checkProduct } from '../src/lib/pricing.ts';
import { PRODUCT_OPTIONS, DEFAULT_SOURCES } from '../src/lib/catalog.ts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const D = 864e5;
const mk = (id: string, over: Partial<Product> = {}): Product => ({ id, name: 'محصول ' + id, group: 'مقاطع طولی', market: 'iran', history: [], ...over });

test('normalizeText unifies Arabic/Persian letters and digits', () => {
  assert.equal(normalizeText('كيلو ۱۲٣'), 'کیلو 123');
  assert.equal(normalizeText('می‌لگرد'), 'میلگرد');
});
test('relativeTime and faPct', () => {
  const now = 1e12;
  assert.equal(relativeTime(now - 10_000, now), 'همین الان');
  assert.match(relativeTime(now - 3 * 3600e3, now), /ساعت پیش/);
  assert.equal(relativeTime(null), 'هرگز');
  assert.equal(faPct(null), '—');
  assert.match(faPct(2.5), /^\+/);
});

test('parseQuery: tokens, negation, quotes, sort and free text', () => {
  const q = parseQuery('is:active -market:global group:"مقاطع طولی" sort:change7-asc میلگرد ۱۲');
  assert.deepEqual(q.tokens.map((t) => [t.key, t.value, t.negate]), [['is', 'active', false], ['market', 'global', true], ['group', 'مقاطع طولی', false]]);
  assert.equal(q.text, 'میلگرد ۱۲');
  assert.deepEqual(q.sort, { field: 'change7', order: 'asc' });
  assert.deepEqual(parseQuery('abc:').tokens, []); // incomplete token stays free text
});
test('applyQuery filters, negates, sorts and rejects unknown keys', () => {
  const rows = [
    { name: 'میلگرد ۱۲', group: 'طولی', state: 'active', d7: 3 },
    { name: 'ورق گرم', group: 'تخت', state: 'disabled', d7: -2 },
    { name: 'میلگرد ۱۶', group: 'طولی', state: 'active', d7: 8 },
  ];
  const acc = { is: (r: (typeof rows)[0]) => r.state, group: (r: (typeof rows)[0]) => r.group, change7: (r: (typeof rows)[0]) => r.d7 };
  const hay = (r: (typeof rows)[0]) => r.name;
  assert.equal(applyQuery(rows, parseQuery('is:active'), acc, hay).length, 2);
  assert.equal(applyQuery(rows, parseQuery('-is:active'), acc, hay).length, 1);
  assert.deepEqual(applyQuery(rows, parseQuery('group:طولی sort:change7-desc'), acc, hay).map((r) => r.d7), [8, 3]);
  assert.equal(applyQuery(rows, parseQuery('میلگرد 16'), acc, hay).length, 1);
  assert.equal(applyQuery(rows, parseQuery('bogus:x'), acc, hay).length, 0);
});
test('applyQuery supports numeric comparisons', () => {
  const rows = [{ d: 5 }, { d: -1 }, { d: null as number | null }];
  const acc = { change: (r: { d: number | null }) => r.d };
  const h = () => '';
  assert.equal(applyQuery(rows, parseQuery('change:>3'), acc, h).length, 1);
  assert.equal(applyQuery(rows, parseQuery('change:<=-1'), acc, h).length, 1);
  assert.equal(applyQuery(rows, parseQuery('-change:>3'), acc, h).length, 2);
});
test('toggleToken adds and removes a label token', () => {
  const a = toggleToken('is:active', 'group', 'مقاطع طولی');
  assert.equal(a, 'is:active group:"مقاطع طولی"');
  assert.equal(toggleToken(a, 'group', 'مقاطع طولی'), 'is:active');
});

test('palette ranking prefers exact/prefix and handles Persian variants', () => {
  const items = [
    { id: 'a', title: 'داشبورد', group: 'صفحه' },
    { id: 'b', title: 'میلگرد ۱۲', group: 'کالا', keywords: 'rebar' },
    { id: 'c', title: 'تحلیل بازار', group: 'صفحه' },
  ];
  assert.equal(rank('میلگرد', items)[0].id, 'b');
  assert.equal(rank('REBAR', items)[0].id, 'b');
  assert.equal(rank('', items).length, 3);
  assert.equal(rank('zzzz', items).length, 0);
});

test('local store round-trips and tolerates corrupt data', () => {
  const s = mem();
  assert.equal(loadLocal(s).products.length, 0);
  s.setItem(STORE_KEY, '{bad');
  assert.equal(loadLocal(s).products.length, 0);
  s.setItem(STORE_KEY, JSON.stringify({ products: [{ id: '1', name: 'x', history: [{ time: 1, price: 5 }, { time: 2, price: 'NaN' }] }, null, { name: 'no id' }], settings: { interval: 30 } }));
  const st = loadLocal(s);
  assert.equal(st.products.length, 1);
  assert.equal(st.products[0].history.length, 1);
  assert.equal(st.settings.interval, 30);
  assert.equal(st.settings.alerts, true);
  saveLocal(s, st);
  assert.equal(loadLocal(s).products[0].id, '1');
});
test('series prefers IRR/kg; pctChange uses the last point and a baseline at least N days back', () => {
  const now = 100 * D;
  const p = mk('1', { history: [{ time: now - 10 * D, price: 100, irrPerKg: 100 }, { time: now - 7 * D, price: 110, irrPerKg: 110 }, { time: now - D, price: 120, irrPerKg: 120 }, { time: now, price: 132, irrPerKg: 132 }] });
  const pts = series(p);
  assert.equal(pts.length, 4);
  assert.equal(Math.round(pctChange(pts, 1)!), 10);
  assert.equal(Math.round(pctChange(pts, 7)!), 20);
  assert.equal(pctChange([{ t: 1, v: 1 }], 7), null);
});
test('productStatus', () => {
  const now = 1e12;
  assert.equal(productStatus(mk('a', { disabled: true }), now), 'off');
  assert.equal(productStatus(mk('a', { error: 'x' }), now), 'error');
  assert.equal(productStatus(mk('a'), now), 'new');
  assert.equal(productStatus(mk('a', { history: [{ time: now - 100 * 36e5, price: 1 }] }), now), 'stale');
  assert.equal(productStatus(mk('a', { history: [{ time: now - 3600e3, price: 1 }] }), now), 'ok');
});
test('activity heatmap buckets observations per day into 0-4 levels', () => {
  const now = 200 * D + 5;
  const p = mk('1', { history: [{ time: now, price: 1 }, { time: now - 2, price: 1 }, { time: now - 3 * D, price: 1 }, { time: now - 500 * D, price: 1 }] });
  const cells = activityHeatmap([p], 4, now);
  assert.equal(cells.length, 28);
  assert.equal(cells.at(-1)!.level, 4);
  assert.equal(cells.at(-4)!.level, 2);
  assert.equal(cells.filter((c) => c.count > 0).length, 2);
});
test('groupShare sums to 100', () => {
  const g = groupShare([mk('1'), mk('2'), mk('3', { group: 'تخت' })]);
  assert.equal(g[0].name, 'مقاطع طولی');
  assert.ok(Math.abs(g.reduce((a, x) => a + x.pct, 0) - 100) < 1e-9);
});

test('checkProduct: success records history and a threshold-gated event', async () => {
  const body = '{"price": 120}';
  const deps = {
    fetchImpl: (async () => ({ ok: true, status: 200, text: async () => body })) as unknown as typeof fetch,
    extract: () => 120,
    normalize: () => ({ ok: true, irrPerKg: 120 }),
    now: () => 5000,
    uuid: () => 'ev1',
  };
  const p = mk('1', { url: 'https://x.test/p', threshold: 5, history: [{ time: 1, price: 100 }] });
  const r = await checkProduct(p, { interval: 15, auto: true, alerts: true, proxy: '', apiUrl: '', fxRates: {} }, deps);
  assert.equal(r.product.history.length, 2);
  assert.equal(r.event?.change, 20);
  assert.equal(p.history.length, 1, 'input product is not mutated');
  const small = await checkProduct(mk('2', { url: 'https://x.test/p', threshold: 50, history: [{ time: 1, price: 100 }] }), { interval: 15, auto: true, alerts: true, proxy: '', apiUrl: '', fxRates: {} }, deps);
  assert.equal(small.event, null);
});
test('checkProduct: failures are recorded, never thrown or stored as prices', async () => {
  const base = { interval: 15, auto: true, alerts: true, proxy: '', apiUrl: '', fxRates: {} };
  const mkDeps = (over: object) => ({ fetchImpl: (async () => ({ ok: true, status: 200, text: async () => '' })) as unknown as typeof fetch, extract: () => 1, normalize: () => null, ...over });
  assert.match((await checkProduct(mk('1', { url: '' }), base, mkDeps({}))).product.error ?? '', /نشانی/);
  assert.match((await checkProduct(mk('1', { url: 'http://insecure.test' }), base, mkDeps({}))).product.error ?? '', /HTTPS/);
  const notOk = mkDeps({ fetchImpl: (async () => ({ ok: false, status: 503, text: async () => '' })) as unknown as typeof fetch });
  assert.match((await checkProduct(mk('1', { url: 'https://x.test' }), base, notOk)).product.error ?? '', /503/);
  const bad = mkDeps({ extract: () => -4 });
  const r = await checkProduct(mk('1', { url: 'https://x.test' }), base, bad);
  assert.equal(r.product.history.length, 0);
  assert.match(r.product.error ?? '', /نامعتبر/);
  assert.match((await checkProduct(mk('1', { sourceKind: 'ime' }), base, mkDeps({}))).product.error ?? '', /کلاسیک/);
  const proxied = [] as string[];
  const px = mkDeps({ fetchImpl: (async (u: string) => (proxied.push(u), { ok: true, status: 200, text: async () => '' })) as unknown as typeof fetch });
  await checkProduct(mk('1', { url: 'https://x.test/a b' }), { ...base, proxy: 'https://proxy.test/' }, px);
  assert.match(proxied[0], /^https:\/\/proxy\.test\/fetch\?url=https%3A%2F%2Fx\.test/);
});

test('catalog stays in sync with core/market-config.js', () => {
  const src = readFileSync(new URL('../../core/market-config.js', import.meta.url), 'utf8');
  for (const o of PRODUCT_OPTIONS) assert.ok(src.includes(`['${o.id}','${o.label}']`), 'missing in core: ' + o.id);
  for (const s of DEFAULT_SOURCES) assert.ok(src.includes(`id:'${s.id}'`), 'missing source: ' + s.id);
  assert.ok(PRODUCT_OPTIONS.length >= 20);
});

test('lastChange compares the last two observations and keeps favorites on load', () => {
  assert.equal(lastChange([{ t: 1, v: 100 }]), null);
  const c = lastChange([{ t: 1, v: 100 }, { t: 2, v: 110 }])!;
  assert.equal(c.abs, 10);
  assert.equal(c.pct, 10);
  const s = mem();
  s.setItem(STORE_KEY, JSON.stringify({ products: [{ id: '1', name: 'x', favorite: true, history: [] }] }));
  assert.equal(loadLocal(s).products[0].favorite, true);
});
