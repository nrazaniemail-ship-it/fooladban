#!/usr/bin/env node
// همگام‌سازی قیمت بورس کالا از «شبکهٔ ایران» (مثلاً Termux روی گوشی) بدون Sakoo.
// IME فقط از ایران در دسترس است و Sakoo در پلن رایگان فقط ۱۰ ثانیه CPU در ماه دارد؛
// این اسکریپت همان منطق تابع Sakoo را محلی اجرا می‌کند: فهرست نمادهای ثبت‌شده را از Worker می‌گیرد،
// معاملات IME را می‌خواند و با توکن ingest در Worker ثبت می‌کند.
//
//   export FOOLADB_IME_INGEST_TOKEN='...'      # فقط در همان نشست Termux؛ در چت نفرستید
//   node scripts/ime-termux-sync.cjs [--days 7] [--probe]
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'deploy', 'sakoo', 'ime-sync-function.js'), 'utf8');
const mod = { exports: {} };
new Function('module', 'exports', src)(mod, mod.exports);
const { runSync, fetchImeTrades } = mod.exports;
const { robustFetch } = require('./curl-fetch.cjs');
const { partitionFailed } = require('./ime-sync-lib.cjs');

const args = process.argv.slice(2);
const days = Number(args[args.indexOf('--days') + 1]) || 7;
const token = process.env.FOOLADB_IME_INGEST_TOKEN || '';
(async () => {
  if (args.includes('--probe')) {
    const t0 = Date.now();
    const rows = await fetchImeTrades(1, new Date(), robustFetch, 40000);
    console.log(`IME در دسترس است: ${rows.length} ردیف در ${Date.now() - t0}ms`);
    return;
  }
  if (token.length < 24) { console.error('متغیر FOOLADB_IME_INGEST_TOKEN تنظیم نشده یا کوتاه است.'); process.exit(2); }
  const r = await runSync(token, days, new Date(), robustFetch);
  const { hard, idle } = partitionFailed(r.failed);
  console.log(JSON.stringify({ eligible: r.eligible, saved: r.saved, duplicates: r.duplicates, failed: hard, no_recent_trade: idle }));
  if (r.eligible === 0) console.log('هیچ نماد بورس فعال و مطابق شرایط (IRT، kg، ime_trade_price، نماد ثبت‌شده) در سرور نیست.');
  if (idle.length) console.log(`توجه: ${idle.length} نماد در ${days} روز اخیر معامله نداشت (خطا نیست؛ با معاملهٔ بعدی قیمت می‌آید).`);
  if (hard.length) process.exit(1);
})().catch((e) => { console.error('ناموفق:', String(e && e.message || e).slice(0, 200)); process.exit(1); });
