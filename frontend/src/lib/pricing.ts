// Price retrieval for one product, independent of the DOM so it can be tested. The extractor and unit normaliser are
// injected (in the app they are the shared core/extractor.js and core/price-domain.js modules).
import type { PriceEvent, Product, Settings } from './store.ts';

export interface PricingDeps {
  fetchImpl: typeof fetch;
  extract: (a: { body: string; mode: string; selector: string; regex: string; jsonPath: string }) => number;
  normalize: (a: { price: number; currency?: string; measureUnit?: string; unit?: string }, fx: Record<string, number>) => { ok?: boolean; irrPerKg?: number } | null | undefined;
  now?: () => number;
  uuid?: () => string;
}
export interface CheckResult {
  product: Product;
  event: PriceEvent | null;
}

export async function retrievePrice(p: Product, settings: Settings, deps: PricingDeps): Promise<number> {
  const url = String(p.url ?? '').trim();
  if (!url) throw new Error('نشانی منبع قیمت تنظیم نشده است');
  if (!/^https:\/\//i.test(url)) throw new Error('نشانی منبع باید HTTPS باشد');
  const target = settings.proxy ? settings.proxy.replace(/\/$/, '') + '/fetch?url=' + encodeURIComponent(url) : url;
  const res = await deps.fetchImpl(target, { cache: 'no-store', headers: { Accept: 'text/html,application/json,text/plain,*/*' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const body = await res.text();
  return deps.extract({ body, mode: p.mode || 'auto', selector: p.selector || '', regex: p.regex || '', jsonPath: p.jsonPath || 'price' });
}

/** Fetch a price and return the updated product (new object) plus a change event when the move exceeds the threshold. */
export async function checkProduct(p: Product, settings: Settings, deps: PricingDeps): Promise<CheckResult> {
  const now = (deps.now ?? Date.now)();
  const next: Product = { ...p, history: [...(p.history ?? [])], lastAttemptAt: now, error: '' };
  if (p.sourceKind === 'ime' || p.sourceKind === 'api') {
    next.error = 'این نوع منبع فعلاً فقط در نسخهٔ کلاسیک بررسی می‌شود.';
    return { product: next, event: null };
  }
  try {
    const price = await retrievePrice(p, settings, deps);
    if (!Number.isFinite(price) || price <= 0) throw new Error('قیمت دریافت‌شده نامعتبر است');
    const norm = deps.normalize({ price, currency: p.currency, measureUnit: p.measureUnit, unit: p.unit }, settings.fxRates || {});
    const irrPerKg = norm?.ok && norm.irrPerKg && norm.irrPerKg > 0 ? norm.irrPerKg : null;
    const last = next.history[next.history.length - 1];
    let event: PriceEvent | null = null;
    if (last && last.price > 0 && last.price !== price) {
      const change = ((price - last.price) / last.price) * 100;
      if (Math.abs(change) >= (Number(p.threshold) || 0)) {
        event = { id: (deps.uuid ?? (() => crypto.randomUUID()))(), productId: p.id, name: p.name, old: last.price, price, change, time: now };
      }
    }
    next.history.push({ time: now, price, irrPerKg });
    next.history = next.history.slice(-500);
    next.checkedAt = now;
    return { product: next, event };
  } catch (e) {
    next.error = e instanceof Error ? e.message : 'استعلام قیمت ناموفق بود';
    return { product: next, event: null };
  }
}
