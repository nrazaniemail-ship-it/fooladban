import { useEffect, useMemo, useRef } from "react";
import { analyze } from "../lib/science.ts";
import { series, type Product } from "../lib/store.ts";
import { discover, loadRelStore, predictByRelation, STORE_KEY_REL, dayIndex, type Relation, type RelPrediction } from "../lib/relations.ts";
import { evaluate, loadLedger, record, LEDGER_KEY, type Accuracy, type Ledger } from "../lib/forecastLedger.ts";

const ls = (): Storage | null => { try { return window.localStorage; } catch { return null; } };

/** کشف روابط قیمتی؛ رابطه‌های تثبیت‌شده و سابقهٔ ارزیابی روزانه در localStorage نگهداری می‌شود. */
export function useRelations(products: Product[]): Relation[] {
  const storeRef = useRef(loadRelStore({ getItem: (k: string) => ls()?.getItem(k) ?? null }));
  const res = useMemo(() => discover(products, storeRef.current, Date.now()), [products]);
  useEffect(() => {
    storeRef.current = res.store;
    try { ls()?.setItem(STORE_KEY_REL, JSON.stringify(res.store)); } catch { /* quota */ }
  }, [res]);
  return res.relations;
}

export interface ProductPrediction {
  rel: (RelPrediction & { fromName: string; acc?: Accuracy }) | null;
  beh: { price: number; days: number; acc?: Accuracy } | null;
}
const BEH_DAYS = 7;

/** پیش‌بینی «همبستگی» (از رابطهٔ کشف‌شده با محصولات دیگر) و «رفتار» (برازش روی تاریخچهٔ خود محصول) برای هر محصول. */
export function usePredictions(products: Product[]): Map<string, ProductPrediction> {
  const relations = useRelations(products);
  const ledgerRef = useRef<Ledger>(loadLedger(ls()?.getItem(LEDGER_KEY) ?? null));
  const out = useMemo(() => {
    const now = Date.now(), today = dayIndex(now);
    let ledger = ledgerRef.current;
    const preds = new Map<string, ProductPrediction>();
    for (const p of products) {
      const r = predictByRelation(p.id, relations, products, now);
      let beh: ProductPrediction["beh"] = null;
      try {
        const pts = series(p);
        const a = pts.length >= 8 ? analyze(pts, 1) : null;
        if (a && a.forecast.ok && a.forecast.point > 0) beh = { price: a.forecast.point, days: BEH_DAYS };
      } catch { /* science engine unavailable (embedded) */ }
      if (r) ledger = record(ledger, { productId: p.id, kind: "rel", madeDay: today, targetDay: today + r.lag, price: r.price, established: r.established });
      if (beh) ledger = record(ledger, { productId: p.id, kind: "beh", madeDay: today, targetDay: today + BEH_DAYS, price: beh.price });
      preds.set(p.id, { rel: r ? { ...r, fromName: products.find((x) => x.id === r.fromId)?.name ?? r.fromId } : null, beh });
    }
    const acc = evaluate(ledger, products, today);
    for (const [id, v] of preds) {
      if (v.rel) v.rel.acc = acc.get(id + "|rel");
      if (v.beh) v.beh.acc = acc.get(id + "|beh");
    }
    ledgerRef.current = ledger;
    return { preds, ledger };
  }, [products, relations]);
  useEffect(() => { try { ls()?.setItem(LEDGER_KEY, JSON.stringify(out.ledger)); } catch { /* quota */ } }, [out]);
  return out.preds;
}
