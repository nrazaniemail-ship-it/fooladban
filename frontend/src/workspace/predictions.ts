import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { analyze } from "../lib/science.ts";
import { series, type Product } from "../lib/store.ts";
import { discover, loadRelStore, predictByRelation, STORE_KEY_REL, dayIndex, type Relation, type RelPrediction } from "../lib/relations.ts";
import { healthOf, type Health } from "../lib/engine/health.ts";
import { HISTORY_KEY, loadImported, mergeImported, parseImport, runEngine, type EngineResult, type Imported, type Block } from "../lib/engine/adapt.ts";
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

const HEV = "fooladkar:history";
const hSnap = (): string => ls()?.getItem(HISTORY_KEY) ?? "";
const hSub = (cb: () => void) => { window.addEventListener("storage", cb); window.addEventListener(HEV, cb); return () => { window.removeEventListener("storage", cb); window.removeEventListener(HEV, cb); }; };
/** تاریخچهٔ واردشده (قیمت بورس/عوامل کلان مثل دلار، نفت، طلا) که با دادهٔ اپ تلفیق می‌شود. */
export function useImported(): { imported: Imported; add: (csv: string) => { rows: number; rejected: number }; clear: () => void } {
  const raw = useSyncExternalStore(hSub, hSnap);
  const imported = useMemo(() => loadImported(raw || null), [raw]);
  const save = (v: Imported) => { try { ls()?.setItem(HISTORY_KEY, JSON.stringify(v)); window.dispatchEvent(new Event(HEV)); } catch { /* quota */ } };
  return { imported, add: (csv) => { const p = parseImport(csv); save(mergeImported(imported, p.series)); return { rows: p.rows, rejected: p.rejected }; }, clear: () => save({}) };
}
/** موتور هوشمند تلفیقی (v6 + زنجیره + عوامل کلان با آزمون ablation) برای هر محصول. */
export function useEngine(products: Product[], relations: Relation[]): Map<string, EngineResult> {
  const { imported } = useImported();
  return useMemo(() => { try { return runEngine(products, imported, relations, Date.now()); } catch { return new Map<string, EngineResult>(); } }, [products, imported, relations]);
}

export interface EngineView { price: number; p10: number | null; p90: number | null; days: number; block: Block; status: string; mape: number | null; hit: number | null; meets: boolean; n: number; acc?: Accuracy; health?: Health }
export interface ProductPrediction {
  eng: EngineView | null;
  rel: (RelPrediction & { fromName: string; acc?: Accuracy }) | null;
  beh: { price: number; days: number; acc?: Accuracy } | null;
}
const BEH_DAYS = 7;

/** پیش‌بینی «همبستگی» (از رابطهٔ کشف‌شده با محصولات دیگر) و «رفتار» (برازش روی تاریخچهٔ خود محصول) برای هر محصول. */
export function usePredictions(products: Product[]): Map<string, ProductPrediction> {
  const relations = useRelations(products);
  const engines = useEngine(products, relations);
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
      let eng: EngineView | null = null;
      const er = engines.get(p.id), rep = er?.reports[0];
      if (er && rep?.forecast) {
        const days = er.frequency === "week" ? 7 * rep.horizon.steps : rep.horizon.steps, v = rep.validation;
        eng = { price: rep.forecast.point, p10: rep.forecast.p10, p90: rep.forecast.p90, days, block: er.block, status: rep.status,
          mape: v?.ensemble?.mape ?? null, hit: v?.ensemble?.hit ?? null, meets: !!v?.meets_target, n: v?.origins ?? 0 };
        ledger = record(ledger, { productId: p.id, kind: "eng", madeDay: today, targetDay: today + days, price: eng.price, established: rep.status === "validated" });
      }
      preds.set(p.id, { eng, rel: r ? { ...r, fromName: products.find((x) => x.id === r.fromId)?.name ?? r.fromId } : null, beh });
    }
    const acc = evaluate(ledger, products, today);
    for (const [id, v] of preds) {
      if (v.rel) v.rel.acc = acc.get(id + "|rel");
      if (v.beh) v.beh.acc = acc.get(id + "|beh");
      if (v.eng) { v.eng.acc = acc.get(id + "|eng"); v.eng.health = healthOf(v.eng.acc, v.eng.mape); }
    }
    ledgerRef.current = ledger;
    return { preds, ledger };
  }, [products, relations, engines]);
  useEffect(() => { try { ls()?.setItem(LEDGER_KEY, JSON.stringify(out.ledger)); } catch { /* quota */ } }, [out]);
  return out.preds;
}
