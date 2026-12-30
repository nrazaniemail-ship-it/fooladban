// همگام‌سازی با سرور (Cloudflare Worker + D1). قیمت بورس کالا و منابع وب در سرور جمع می‌شوند (مرورگر به‌خاطر CORS و
// محدودیت دسترسی IME نمی‌تواند مستقیم بخواند)؛ برنامه فقط از /public/* می‌خواند و برای منابع وب /public/refresh را صدا می‌زند.
import type { LocalState, PriceEvent, Product } from "./store.ts";

export interface ServerSource {
  id: string; product_key: string; product_name: string; specification?: string; source_kind: string; market?: string;
  currency?: string; measure_unit?: string; delivery?: string; tax_basis?: string; external_symbol?: string | null;
  enabled: boolean | number; last_attempt_at?: number | null; last_success_at?: number | null; last_error?: string | null;
  consecutive_failures?: number; interval_minutes?: number; url?: string;
}
export interface ServerObservation { source_id: string; raw_price: number; observed_at: number; irr_per_kg?: number | null }
export interface ServerEvent { id: string; product_key: string; source_id: string; old_price: number; new_price: number; change_pct: number; created_at: number }
export interface ServerData { sources: ServerSource[]; observations: ServerObservation[]; events: ServerEvent[] }

const MAX_HISTORY = 500;

/** ادغام داده‌های سرور در حالت محلی: محصولات ناموجود ساخته می‌شوند، تاریخچه از سرور معتبر است، رویدادها یکتا اضافه می‌شوند. */
export function mergeServer(state: LocalState, data: ServerData): LocalState {
  const deleted = new Set(state.deletedIds);
  const products = [...state.products];
  const byObs = new Map<string, ServerObservation[]>();
  for (const o of data.observations) {
    const arr = byObs.get(o.source_id) ?? [];
    arr.push(o);
    byObs.set(o.source_id, arr);
  }
  for (const src of data.sources) {
    if (deleted.has(src.id)) continue;
    let i = products.findIndex((x) => x.id === src.id || (src.source_kind === "ime" && x.imeSourceId === src.id));
    if (i < 0) {
      products.push({ id: src.id, name: src.product_name, group: "کالاهای زنجیره فولاد", history: [] });
      i = products.length - 1;
    }
    const cur = products[i];
    const hist = (byObs.get(src.id) ?? [])
      .filter((o) => Number(o.raw_price) > 0 && Number(o.observed_at) > 0)
      .sort((a, b) => a.observed_at - b.observed_at)
      .map((o) => ({ time: Number(o.observed_at), price: Number(o.raw_price), irrPerKg: o.irr_per_kg ?? null }));
    products[i] = {
      ...cur,
      name: src.product_name || cur.name,
      market: src.market ?? cur.market,
      sourceKind: src.source_kind,
      productKey: src.product_key,
      imeSourceId: src.source_kind === "ime" ? src.id : cur.imeSourceId,
      externalSymbol: src.external_symbol || cur.externalSymbol,
      specification: src.specification ?? cur.specification,
      delivery: src.delivery ?? cur.delivery,
      taxBasis: src.tax_basis ?? cur.taxBasis,
      currency: src.currency ?? cur.currency,
      measureUnit: src.measure_unit ?? cur.measureUnit,
      intervalMinutes: src.interval_minutes ?? cur.intervalMinutes,
      lastSuccessAt: src.last_success_at ?? cur.lastSuccessAt,
      lastError: src.last_error ?? null,
      error: src.last_error ?? undefined,
      checkedAt: Number(src.last_attempt_at || src.last_success_at || hist.at(-1)?.time || cur.checkedAt || 0) || undefined,
      disabled: !src.enabled,
      history: hist.length ? hist.slice(-MAX_HISTORY) : cur.history,
    };
  }
  const known = new Set(state.events.map((e) => e.id));
  const names = new Map(data.sources.map((s) => [s.id, s.product_name]));
  const fresh: PriceEvent[] = data.events
    .filter((e) => !known.has(e.id) && !deleted.has(e.source_id))
    .map((e) => ({ id: e.id, productId: e.source_id, name: names.get(e.source_id) ?? e.product_key, old: Number(e.old_price), price: Number(e.new_price), change: Number(e.change_pct), time: Number(e.created_at) }));
  const events = [...fresh, ...state.events].sort((a, b) => b.time - a.time).slice(0, 500);
  return { ...state, products, events };
}

/** بدنهٔ درخواست /public/refresh برای یک محصول (سرور خودش صفحهٔ منبع را می‌خواند و در D1 ثبت می‌کند). */
export function refreshPayload(p: Product, defaultInterval = 15) {
  return {
    id: p.id,
    product_key: p.productKey || p.catalogId || "",
    product_name: p.name,
    specification: [p.productGrade, p.productSize, p.productManufacturer, p.specification].filter(Boolean).join(" · "),
    source_kind: p.sourceKind && ["factory", "ime", "free_market", "export", "other"].includes(p.sourceKind) ? p.sourceKind : "other",
    market: p.market || "Iran",
    url: p.url || "",
    parser_mode: p.mode === "selector" || p.mode === "regex" || p.mode === "json" ? p.mode : "auto",
    selector: p.selector || "",
    regex: p.regex || "",
    json_path: p.jsonPath || "price",
    currency: p.currency || "IRR",
    measure_unit: p.measureUnit || "kg",
    delivery: p.delivery || "",
    tax_basis: p.taxBasis || "",
    interval_minutes: p.intervalMinutes || defaultInterval,
  };
}

/** محصولاتی که باید از مسیر سرور بررسی شوند: وب‌محور (نشانی دارند) و غیر بورس؛ بورس را خود سرور جمع می‌کند. */
export function needsServerRefresh(p: Product): boolean {
  return !p.disabled && p.sourceKind !== "ime" && /^https:\/\//i.test(String(p.url ?? "")) && !!(p.productKey || p.catalogId);
}

export interface RefreshResult { id: string; ok: boolean; price?: number; irr_per_kg?: number | null; observed_at?: number; error?: string }

/** برچسب خوانا برای زمان آخرین دادهٔ بورس کالا (سلامت خط لولهٔ بورس). */
export function imeHealth(sources: ServerSource[], now = Date.now(), staleHours = 36) {
  const ime = sources.filter((s) => s.source_kind === "ime" && s.enabled);
  const latest = Math.max(0, ...ime.map((s) => Number(s.last_success_at || 0)));
  const failing = ime.filter((s) => s.last_error).length;
  return { count: ime.length, latest: latest || null, failing, stale: ime.length > 0 && (!latest || now - latest > staleHours * 36e5) };
}
