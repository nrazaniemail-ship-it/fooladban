const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('Pivan quotes are stored as Toman (IRT), not Rial (IRR)', () => {
  const workflow = fs.readFileSync('.github/workflows/deploy-api.yml', 'utf8');
  const migration = workflow.split('name: Migrate Pivan sheet source registry to verified identities')[1]
    .split('name: Verify live D1 write, read and cleanup')[0];
  assert.equal((migration.match(/currency:"IRT"/g) || []).length, 2);
  assert.doesNotMatch(migration, /currency:"IRR"/);
  assert.match(migration, /s\.currency!==source\.currency/);

  const worker = fs.readFileSync('workers/steel-api.js', 'utf8');
  const legacyFix = "CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN 'IRT'";
  assert.equal(worker.split(legacyFix).length - 1, 4);
  assert.equal((worker.match(/THEN o\.raw_price\*10 ELSE o\.irr_per_kg END AS irr_per_kg/g) || []).length, 3);

  const liveCheck = workflow.split('name: Verify live Pivan refresh is recorded in D1')[1]
    .split('name: Verify live Pages CORS origin')[0];
  assert.match(liveCheck, /s\.currency==="IRT"/);
});
