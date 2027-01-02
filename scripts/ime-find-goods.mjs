// تشخیص: ردیف‌های آهن اسفنجی، اسلب و ورق گرم را از معاملات IME می‌خواند و نشان می‌دهد
// کاتالوگ چرا آن‌ها را ثبت نمی‌کند (ناشناخته یا ناقص و چه مشخصه‌ای کم است). فقط می‌خواند؛ چیزی تغییر نمی‌دهد.
//   node scripts/ime-find-goods.mjs [--days 30]
// نیازی به توکن ندارد. خروجی در ~/ime-goods-report.txt هم ذخیره می‌شود.
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
const { robustFetch } = createRequire(import.meta.url)("./curl-fetch.cjs");
import "../core/market-identity.js";
import "../core/ime-catalog.js";

const sandbox = { module: { exports: {} }, exports: {}, Response, URL, Intl, Date, Math, Map, Number, String, Object, Array, Set, JSON, RegExp, Error, AbortController, setTimeout, clearTimeout, fetch };
vm.runInNewContext(readFileSync(new URL("../deploy/sakoo/ime-sync-function.js", import.meta.url), "utf8"), sandbox);
const { fetchImeTrades } = sandbox.module.exports;
const cat = globalThis.FooladbanIMECatalog;
const args = process.argv.slice(2);
const days = Number(args[args.indexOf("--days") + 1]) || 30;

const GROUPS = [
  ["آهن اسفنجی", /اسفنج|\bdri\b|sponge/i],
  ["اسلب", /اسلب|تختال|slab/i],
  ["ورق گرم", /ورق\s*(گرم|سیاه)|hot\s*rolled|کلاف\s*گرم|\bHRC\b/i],
];
const first = (r, ...k) => { for (const x of k) if (r?.[x] != null && String(r[x]).trim()) return String(r[x]).trim(); return ""; };
const out = [];
const say = (s = "") => { out.push(s); console.log(s); };

let rows = [];
for (let i = 1; i <= 4; i++) {
  try { rows = await fetchImeTrades(days, new Date(), robustFetch, 50000); break; }
  catch (e) { say(`تلاش ${i}: ${String(e.message).slice(0, 80)}`); if (i === 4) process.exit(1); await new Promise((r) => setTimeout(r, 1500)); }
}
say(`ردیف دریافتی: ${rows.length} در ${days} روز`);
const sample = rows[0] || {};
say("ستون‌های هر ردیف: " + Object.keys(sample).join(", "));

for (const [label, re] of GROUPS) {
  const hit = rows.filter((r) => re.test([first(r, "commodity", "GoodsName", "product_name"), first(r, "packet", "PacketName"), first(r, "Symbol", "symbol")].join(" ")));
  say(`\n=== ${label}: ${hit.length} ردیف ===`);
  const by = new Map();
  for (const r of hit) {
    const k = first(r, "Symbol", "symbol");
    const v = by.get(k) || { r, n: 0, vol: 0 };
    v.n++; v.vol += Number(String(first(r, "Quantity", "traded_volume")).replace(/[٬, ]/g, "")) || 0;
    by.set(k, v);
  }
  let i = 0;
  for (const [symbol, { r, n, vol }] of [...by].sort((a, b) => b[1].vol - a[1].vol).slice(0, 12)) {
    const f = cat.resolve(r);
    const st = f.matched ? (f.fullySpecified ? "قابل ثبت ✔" : "ناقص: " + (f.missing || []).join("،")) : "ناشناخته: " + (f.reason || "");
    say(`${++i}. ${symbol} | کالا=${first(r, "commodity", "GoodsName", "product_name")} | بسته=${first(r, "packet", "PacketName")} | عرضه‌کننده=${first(r, "producer", "ProducerName")} | قیمت=${first(r, "Price", "price")} | واحد=${first(r, "Unit", "unit")} | ${n} معامله، حجم ${vol}`);
    say(`   → ${f.matched ? "کلید=" + f.key : "بدون کلید"} | ${st}`);
  }
  if (!hit.length) say("هیچ معاملهٔ این کالا در بازهٔ انتخابی نبود (ممکن است عنوان کالا در IME متفاوت باشد؛ گزینهٔ --days 45 را امتحان کنید).");
}
const file = join(homedir(), "ime-goods-report.txt");
writeFileSync(file, out.join("\n"));
console.log(`\nگزارش ذخیره شد: ${file}`);
