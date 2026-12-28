const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const api=fs.readFileSync('workers/steel-api.js','utf8');
const bridge=fs.readFileSync('bridge/ime_bridge.py','utf8');
const board=fs.readFileSync('core/ime-board.js','utf8');
const index=fs.readFileSync('index.html','utf8');

test('IME D1 writes require a dedicated server-side ingest token',()=>{
  assert.match(api,/env\.IME_INGEST_TOKEN/);
  assert.match(api,/\/integrations\/ime\/register/);
  assert.match(api,/\/integrations\/ime\/observation/);
  assert.match(api,/source_kind='ime' AND selector=\?/);
  assert.match(bridge,/FOOLADB_IME_TOKEN/);
  assert.match(bridge,/Authorization.*Bearer/);
  assert.doesNotMatch(board,/IME_INGEST_TOKEN|FOOLADB_IME_TOKEN/);
});

test('IME registrations are restricted to canonical product keys and explicit trade basis',()=>{
  assert.match(api,/hot-rolled-black-flat/);
  assert.match(api,/taxBasis!=='ime_trade_price'/);
  assert.match(api,/selector=excluded\.selector/);
  assert.match(board,/FooladbanIMECatalog\.mapSymbol/);
  assert.match(board,/FooladbanIME\.register\(product\)/);
  assert.match(board,/id:p\.imeSourceId/);
  assert.match(index,/x\.imeSourceId===src\.id/);
});

test('IME observations preserve the trade date and are stored as IRT per kg',()=>{
  assert.match(bridge,/jalali_timestamp\(trade_date\)/);
  assert.match(bridge,/raw_price \/ 10/);
  assert.match(api,/responseHash='ime:'\+symbol\+':'\+tradeDate/);
  assert.match(api,/source\.currency!=='IRT'\|\|source\.measure_unit!=='kg'/);
  assert.match(api,/source_kind!='ime'/);
  assert.match(index,/quote\.d1_saved!==true/);
  assert.match(index,/externalSymbol:src\.external_symbol/);
  assert.match(api,/AS external_symbol/);
});
