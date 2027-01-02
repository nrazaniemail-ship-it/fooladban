// راه‌اندازی خودکار نمادهای بورس کالا: ردیف‌های معاملات IME → نمادهای دارای مشخصات کامل → درخواست‌های ثبت در Worker.
// بدون شبکه و بدون وابستگی به DOM؛ تست‌پذیر.
import { createHash } from "node:crypto";

export const TAX_BASIS = "ime_trade_price";
const first = (row, ...keys) => { for (const k of keys) if (row?.[k] != null && String(row[k]).trim()) return String(row[k]).trim(); return ""; };
const num = (v) => { const n = Number(String(v ?? "").replace(/[٬, ]/g, "")); return Number.isFinite(n) ? n : 0; };

export function sourceId(productKey, symbol) {
  const h = createHash("sha1").update(String(symbol)).digest("hex").slice(0, 10);
  return `ime-${productKey}-${h}`.replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 120);
}

/** برای هر نماد آخرین ردیف (برای مشخصات) و «حجم کل بازه» (برای رتبه‌بندی) را نگه می‌دارد. حجم آخرین روز معیار مناسبی نیست: نماد بزرگی مثل مبارکه ممکن است همان روز حجم کمی داشته باشد. */
export function latestPerSymbol(rows) {
  const by = new Map();
  for (const r of rows) {
    const symbol = first(r, "Symbol", "symbol");
    if (!symbol) continue;
    const date = first(r, "date", "Date", "TradeDate");
    const q = num(first(r, "Quantity", "traded_volume", "traded_tons"));
    const old = by.get(symbol);
    if (!old) { by.set(symbol, { row: r, date, last: q, vol: q }); continue; }
    old.vol += q;
    if (date > old.date || (date === old.date && q > old.last)) { old.row = r; old.date = date; old.last = q; }
  }
  return [...by.entries()].map(([symbol, v]) => ({ symbol, row: v.row, date: v.date, vol: v.vol }));
}

/**
 * @param rows  ردیف‌های معاملات خام IME (یا نرمال‌شدهٔ پل)
 * @param catalog  FooladbanIMECatalog (resolve)
 * @param opts  { perProduct: حداکثر نماد برای هر کالا، max: سقف کل }
 */
export function planRegistrations(rows, catalog, { perProduct = 3, max = 60, perProducer = 1 } = {}) {
  const accepted = [];
  const skipped = { unmatched: 0, incomplete: 0 };
  for (const item of latestPerSymbol(rows.filter((r) => !("Price" in r || "price" in r) || num(first(r, "Price", "price")) > 0))) {
    const found = catalog.resolve(item.row);
    if (!found?.matched) { skipped.unmatched++; continue; }
    if (!found.fullySpecified) { skipped.incomplete++; continue; }
    accepted.push({ ...item, found });
  }
  const counts = new Map();
  const seenProducer = new Map();
  const plan = [];
  for (const x of accepted.sort((a, b) => b.vol - a.vol)) {
    const n = counts.get(x.found.key) ?? 0;
    if (n >= perProduct || plan.length >= max) continue;
    const a = x.found.attributes ?? {};
    const pk = x.found.key + "\u0000" + (a.producer || x.symbol);
    const pn = seenProducer.get(pk) ?? 0;
    if (pn >= perProducer) continue;
    seenProducer.set(pk, pn + 1);
    counts.set(x.found.key, n + 1);
    plan.push({
      id: sourceId(x.found.key, x.symbol),
      product_key: x.found.key,
      product_name: [x.found.marketName, a.producer].filter(Boolean).join(" · ").slice(0, 150) || x.found.key,
      specification: ([a.grade, a.dimensions, a.diameter && "قطر " + a.diameter, a.thickness && "ضخامت " + a.thickness, a.width && "عرض " + a.width, a.length && "طول " + a.length].filter(Boolean).join(" · ") || [a.commodity, a.packet].filter(Boolean).join(" · ")).slice(0, 480),
      delivery: String(a.delivery ?? "").slice(0, 150),
      symbol: x.symbol,
      tax_basis: TAX_BASIS,
    });
  }
  return { plan, skipped, candidates: accepted.length };
}

/** استخراج ردیف‌ها از پاسخ asmx: ‎{d: [...]}‎ یا آرایهٔ مستقیم یا رشتهٔ JSON. */
export function rowsFromImeResponse(body) {
  let v = body;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return []; } }
  if (v && typeof v === "object" && "d" in v) v = v.d;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return []; } }
  return Array.isArray(v) ? v : [];
}
