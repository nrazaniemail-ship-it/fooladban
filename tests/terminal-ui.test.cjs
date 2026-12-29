const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const source = readFileSync(require('node:path').join(__dirname, '../core/terminal-ui.js'), 'utf8');

test('terminal UI is a standalone browser module and guards duplicate initialization', () => {
  assert.match(source, /\(\(\)=>\{'use strict';/);
  assert.match(source, /classList\.contains\('fb-terminal'\)/);
  assert.match(source, /FooladbanLayers/);
});

test('desktop terminal navigation becomes a right-side rail and mobile navigation remains bottom anchored', () => {
  assert.match(source, /#fbLayerNav\{position:fixed/);
  assert.match(source, /inset:0 0 0 auto/);
  assert.match(source, /@media\(max-width:820px\)/);
  assert.match(source, /inset:auto 0 0 0/);
});

test('Trader Desk presents evidence-aware live metrics and preserves refresh action', () => {
  assert.match(source, /FOOLADBAN \/ STEEL MARKET INTELLIGENCE/);
  assert.match(source, /محصولات پایش‌شده/);
  assert.match(source, /دارای سابقه قیمت/);
  assert.match(source, /به‌روزرسانی ۲۴ ساعت اخیر/);
  assert.match(source, /fbDashboardRefresh/);
});

test('product registration is moved into the Products workspace, not the Trader Desk', () => {
  assert.match(source, /const add=\$\('addPanel'\)/);
  assert.match(source, /if\(add&&!products\.contains\(add\)\)products\.append\(add\)/);
  assert.match(source, /api\.navigate\('products'\)/);
});

test('market configuration and selected basket surfaces are forced into the light palette', () => {
  assert.match(source, /body\.fb-terminal \.market-config-panel[^\n]*background:#fff!important/);
  assert.match(source, /body\.fb-terminal \.mc-dashboard-card[^\n]*background:#f5f8fa!important/);
  assert.match(source, /body\.fb-terminal \.mc-dashboard-watch-toggle[^\n]*background:#eaf4fc!important/);
  assert.match(source, /body\.fb-terminal \.mc-form input[^\n]*background:#fbfcfd!important/);
});
