#!/usr/bin/env node
// «پزشک + راه‌انداز» خط لولهٔ قیمت بورس کالا.
//  ۱) سلامت API  ۲) اعتبار توکن ingest (بدون نوشتن)  ۳) دریافت فهرست نمادها (مستقیم از IME یا از تابع Sakoo)
//  ۴) ثبت نمادهای مطابق کاتالوگ (مگر --dry-run)  ۵) اجرای همگام‌سازی Sakoo  ۶) گزارش نهایی و اقدام بعدی
// ورودی‌ها از محیط: FOOLADB_API_URL، FOOLADB_IME_INGEST_TOKEN، SAKOO_IME_SYNC_URL. توکن هرگز چاپ نمی‌شود.
import { appendFileSync, readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
const { robustFetch } = createRequire(import.meta.url)("./curl-fetch.cjs");
import "../core/market-identity.js";
import "../core/ime-catalog.js";
import { planRegistrations, rowsFromImeResponse } from "./ime-bootstrap-lib.mjs";

// تابع Sakoo یک اسکریپت کلاسیک است (نه ماژول)؛ مثل تست خودش در یک sandbox بارگذاری می‌شود.
const sandbox = { module: { exports: {} }, exports: {}, Response, URL, Intl, Date, Math, Map, Number, String, Object, Array, Set, JSON, RegExp, Error, AbortController, setTimeout, clearTimeout, fetch };
vm.runInNewContext(readFileSync(new URL("../deploy/sakoo/ime-sync-function.js", import.meta.url), "utf8"), sandbox);
const sakoo = sandbox.module.exports;
const API = (process.env.FOOLADB_API_URL || "https://fooladban-steel-api.n-razaniemail.workers.dev").replace(/\/+$/, "");
const TOKEN_RAW = process.env.FOOLADB_IME_INGEST_TOKEN || "";
const TOKEN = /^[\x21-\x7e]{24,}$/.test(TOKEN_RAW) ? TOKEN_RAW : ""; // توکن واقعی ASCII و حداقل ۲۴ نویسه؛ مقدار نمونه/فارسی نادیده گرفته می‌شود
const SAKOO = (process.env.SAKOO_IME_SYNC_URL || "").replace(/\/+$/, "");
const DRY = process.argv.includes("--dry-run");
const _di = process.argv.indexOf("--days");
const DAYS = Math.max(1, Math.min(45, Number(_di >= 0 ? process.argv[_di + 1] : 0) || 30)); // نمادهای کم‌معامله (مثل مبارکه) ممکن است در ۱۴ روز اخیر معامله نداشته باشند
const lines = [];
const say = (s) => { lines.push(s); console.log(s); };
const todo = [];

async function http(url, init = {}, ms = 30000) {
  // خطای شبکه (status 0) در Termux گذراست؛ تا ۳ بار با fetch→curl دوباره تلاش می‌شود. خطای HTTP (۴xx/۵xx) تکرار نمی‌شود.
  let r;
  for (let i = 0; i < 3; i++) {
    r = await http1(url, init, ms);
    if (r.status !== 0) return r;
    await new Promise((res) => setTimeout(res, 1200 * (i + 1)));
  }
  return r;
}
async function http1(url, init = {}, ms = 30000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await robustFetch(url, { ...init, signal: c.signal });
    let body = null;
    try { body = await r.json(); } catch { /* empty */ }
    return { ok: r.ok, status: r.status, body };
  } catch (e) {
    return { ok: false, status: 0, body: null, error: String(e?.cause?.code || e?.message || e).slice(0, 120) };
  } finally { clearTimeout(t); }
}
const auth = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };

async function main() {
  say("## خط لولهٔ بورس کالا");
  // ۱) API
  const h = await http(API + "/health");
  say(`- API: ${h.ok ? "سالم" : "ناسالم"} (${h.status || h.error})`);
  if (!h.ok) todo.push("Worker در دسترس نیست؛ ابتدا گردش‌کار Deploy Fooladban API را بررسی کنید.");
  // ۲) منابع فعلی
  const src0 = await http(API + "/public/sources");
  const ime0 = Array.isArray(src0.body) ? src0.body.filter((s) => s.source_kind === "ime") : [];
  say(`- نمادهای بورس ثبت‌شده قبل از اجرا: ${ime0.length}`);
  // ۳) توکن
  let tokenOk = false;
  if (!TOKEN) { say("- توکن ingest: **تنظیم نشده**"); todo.push("Secret با نام FOOLADB_IME_INGEST_TOKEN را در GitHub (Settings → Secrets → Actions) و همان مقدار را در Cloudflare Worker بگذارید."); }
  else {
    const probe = await http(API + "/integrations/ime/observation", { method: "POST", headers: auth, body: JSON.stringify({ id: "doctor-probe", symbol: "x", trade_date: "1400/01/01", price: 1, observed_at: Date.now() }) });
    tokenOk = probe.status === 404 || probe.status === 400;
    say(`- توکن ingest: ${tokenOk ? "معتبر" : probe.status === 401 ? "**نامعتبر (401)**" : "نامشخص (" + (probe.status || probe.error) + ")"}`);
    if (probe.status === 401) todo.push("توکن ingest با مقدار Worker یکی نیست. مقدار GitHub Secret و Secret پروژهٔ Worker (IME_INGEST_TOKEN) را یکسان کنید و Deploy API را دوباره اجرا کنید.");
  }
  // ۴) فهرست نمادها
  let rows = [], via = "";
  let directErr = null;
  for (let i = 0; i < 4 && !rows.length; i++) { // اتصال موبایل گاهی timeout می‌دهد؛ چند بار تلاش می‌شود
    try { rows = await sakoo.fetchImeTrades(DAYS, new Date(), robustFetch, 45000); via = "direct"; directErr = null; } catch (e) { directErr = e; if (i < 3) await new Promise((r) => setTimeout(r, 2000)); }
  }
  if (directErr) { const e = directErr; say(`- دریافت مستقیم از IME (از GitHub): ناموفق (${String(e.message).slice(0, 60)}) — طبیعی است؛ IME معمولاً فقط از ایران در دسترس است`); }
  if (!rows.length && SAKOO && TOKEN) {
    const r = await http(SAKOO + "/catalog", { method: "POST", headers: auth }, 60000);
    if (r.ok && Array.isArray(r.body?.rows)) { rows = r.body.rows; via = "sakoo"; }
    else {
      const errText = (x) => (x == null ? "" : typeof x === "string" ? x : JSON.stringify(x)).slice(0, 300);
      say(`- فهرست نمادها از تابع Sakoo: ناموفق (${r.status || r.error}${r.body?.error ? " · " + errText(r.body.error) : r.body ? " · " + errText(r.body) : ""})`);
      if (r.status !== 404 && r.status !== 401) {
        const pr = await http(SAKOO + "/probe", { method: "POST", headers: auth }, 60000);
        say(`- آزمایش /probe تابع Sakoo: ${pr.ok && pr.body?.ime_reachable ? "IME در دسترس است (" + pr.body.rows + " ردیف)" : "ناموفق (" + (pr.status || pr.error) + (pr.body ? " · " + errText(pr.body.error ?? pr.body) : "") + ")"}`);
      }
      if (r.status === 404) todo.push("کد تابع Sakoo قدیمی است (مسیر /catalog ندارد). محتوای deploy/sakoo/ime-sync-function.js را دوباره در Sakoo جایگزین و Deploy کنید.");
      else if (r.status === 401) todo.push("توکن برای تابع Sakoo رد شد؛ SAKOO_IME_SYNC_URL و توکن را بررسی کنید.");
      else todo.push("تابع Sakoo به IME نرسید (یا خطا داد). مسیر /probe تابع را آزمایش کنید و محدودیت شبکهٔ خروجی Sakoo را بررسی کنید.");
    }
  } else if (!rows.length && !SAKOO) todo.push("Secret با نام SAKOO_IME_SYNC_URL (نشانی تابع Sakoo) تنظیم نشده است؛ راهنما: deploy/sakoo/README.md");
  say(`- ردیف معاملات دریافت‌شده: ${rows.length}${via ? " (" + via + ")" : ""}`);
  // ۵) برنامهٔ ثبت
  let registered = 0, failed = 0;
  if (rows.length) {
    const { plan, skipped, candidates } = planRegistrations(rows, globalThis.FooladbanIMECatalog);
    say(`- نمادهای قابل ثبت: ${plan.length} (از ${candidates} نمادِ شناسایی‌شده؛ ناشناخته: ${skipped.unmatched}، مشخصات ناقص: ${skipped.incomplete})`);
    if (!plan.length) todo.push("هیچ نمادِ دارای مشخصات کامل پیدا نشد؛ نمونهٔ ردیف‌ها را بفرستید تا قواعد شناسایی کاتالوگ تنظیم شود.");
    for (const p of plan) say(`  - ${p.product_key} · ${p.symbol} · ${p.product_name}`);
    if (!DRY && tokenOk) {
      for (const p of plan) {
        const r = await http(API + "/integrations/ime/register", { method: "POST", headers: auth, body: JSON.stringify(p) });
        if (r.ok) registered++; else { failed++; say(`  ✗ ${p.symbol}: ${r.body?.error || r.status}`); }
      }
      say(`- ثبت در سرور: ${registered} موفق، ${failed} ناموفق`);
    } else if (!DRY) todo.push("ثبت نمادها انجام نشد چون توکن ingest معتبر نیست.");
  }
  // ۶) همگام‌سازی
  if (!DRY && SAKOO && TOKEN) {
    const r = await http(SAKOO + "/sync", { method: "POST", headers: auth }, 120000);
    say(`- همگام‌سازی Sakoo: ${r.ok ? "موفق" : "ناموفق"} — ${JSON.stringify({ eligible: r.body?.eligible, saved: r.body?.saved, duplicates: r.body?.duplicates, failed: r.body?.failed?.length, error: r.body?.error })}`);
    if (!r.ok) todo.push("همگام‌سازی Sakoo خطا داد؛ جزئیات بالا را بفرستید.");
  }
  // ۷) نتیجهٔ نهایی
  const src1 = await http(API + "/public/sources");
  const ime1 = Array.isArray(src1.body) ? src1.body.filter((s) => s.source_kind === "ime") : [];
  const withData = ime1.filter((s) => s.last_success_at).length;
  say(`- **نتیجه:** ${ime1.length} نماد بورس در سرور، ${withData} نماد دارای قیمت`);
  if (ime1.length > 0 && withData === 0) todo.push("نمادها ثبت شده‌اند ولی هنوز قیمتی نیامده؛ همگام‌سازی (گردش‌کار Scheduled IME D1 sync) را یک بار دستی اجرا کنید.");
  if (todo.length) { say("\n### اقدام بعدی"); todo.forEach((t, i) => say(`${i + 1}. ${t}`)); }
  else say("\n✅ خط لولهٔ بورس کالا سالم است.");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  if (!DRY && (ime1.length === 0 || todo.length)) process.exitCode = 1;
}
main().catch((e) => { console.error("doctor_failed:", String(e?.message || e).slice(0, 200)); process.exitCode = 2; });
