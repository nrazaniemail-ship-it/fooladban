#!/usr/bin/env node
'use strict';
const fs = require('fs');
const { parseCsv, loadSeries } = require('./core/forecasting/data');
const { forecast } = require('./core/forecasting/engine');
const ledger = require('./core/forecasting/ledger');

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean)
  .map(s => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ') || true]; }));
if (!args.data || !args.config) {
  console.error('node cli.js --data prices.csv --config config.json [--asof 2026-12-30] [--ledger ledger.jsonl] [--json out.json]');
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(args.config, 'utf8'));
const { series, rejected } = loadSeries(parseCsv(fs.readFileSync(args.data, 'utf8')));
const asOf = args.asof ? Date.parse(args.asof + 'T23:59:59Z') : Date.now();
if (args.ledger) console.log('ارزیابی‌های جدید:', ledger.evaluate(args.ledger, series, config.frequency || 'week').length);
const reports = forecast(series, config, asOf);
if (args.ledger) ledger.record(args.ledger, reports);
if (args.json) fs.writeFileSync(args.json, JSON.stringify(reports, null, 2));
const n = v => v == null ? '—' : Math.round(v).toLocaleString('en-US');
console.log(`ردیف ردشده: ${rejected}`);
for (const r of reports) {
  console.log(`\n${r.product_key} | افق ${r.horizon.steps} | ${r.status} | ${r.decision}`);
  if (r.forecast) console.log(`  مبنا ${n(r.forecast.base_price)} → ${n(r.forecast.point)}  بدبینانه ${n(r.forecast.pessimistic)} | شدید ${n(r.forecast.severe)}  [p10 ${n(r.forecast.p10)} , p90 ${n(r.forecast.p90)}]`);
  if (r.validation?.ensemble) console.log(`  skill=${r.validation.ensemble.skill.toFixed(3)} coverage80=${r.validation.coverage80?.toFixed(2)} n=${r.validation.origins} weights=${JSON.stringify(r.ensemble_weights)}`);
  for (const x of r.reasons || []) console.log('  - ' + x);
}
