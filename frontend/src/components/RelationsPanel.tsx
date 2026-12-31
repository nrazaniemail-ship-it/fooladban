import { useMemo, useState, useSyncExternalStore } from "react";
import { Button, Card, Empty, Input, Tag, Typography } from "antd";
import { loadLocal, STORE_KEY, type Product } from "../lib/store.ts";
import { ESTABLISH_MAPE, MIN_DAYS, type Relation } from "../lib/relations.ts";
import { useEngine, useImported, useRelations } from "../workspace/predictions.ts";
import { BLOCK_FA, macroStatus } from "../lib/engine/adapt.ts";
import { faDate, faNum } from "../lib/format.ts";

const { Title, Text } = Typography;
const snap = (): string => { try { return window.localStorage.getItem(STORE_KEY) ?? ""; } catch { return ""; } };
const subscribe = (cb: () => void) => { const t = window.setInterval(cb, 5000); window.addEventListener("storage", cb); return () => { window.clearInterval(t); window.removeEventListener("storage", cb); }; };
const noop = { setItem() {}, removeItem() {} };

/** کشف رابطهٔ قیمتی بین محصولات زنجیرهٔ تأمین (اسلب ← ورق، اسلب ← آهن اسفنجی، …) با راستی‌آزمایی گام‌به‌گام. */
export function RelationsPanel() {
  const raw = useSyncExternalStore(subscribe, snap);
  const products = useMemo<Product[]>(() => loadLocal({ getItem: () => raw, ...noop }).products, [raw]);
  const relations = useRelations(products);
  const engines = useEngine(products, relations);
  const { imported, add, clear } = useImported();
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState("");
  const names = new Set(products.map((p) => p.id).concat(products.map((p) => p.productKey ?? "")));
  const macroIds = Object.keys(imported).filter((id) => !names.has(id));
  const name = (id: string) => products.find((p) => p.id === id)?.name ?? id;
  const enough = products.filter((p) => new Set(p.history.map((h) => Math.floor(h.time / 864e5))).size >= MIN_DAYS).length;
  const est = relations.filter((r) => r.status === "established");
  const cand = relations.filter((r) => r.status !== "established").slice(0, 8);
  return (
    <Card className="fb-search-panel" bordered={false} style={{ marginTop: 18 }}>
      <Title level={4} style={{ marginTop: 0 }}>کشف رابطهٔ قیمتی بین محصولات زنجیره</Title>
      <Text type="secondary">
        هر روز رابطهٔ قیمت هر جفت محصول (مثلاً اسلب ← ورق گرم یا اسلب ← آهن اسفنجی) با تأخیرهای ۱ تا ۷ روز برازش و به‌صورت گام‌به‌گام آزمون می‌شود: هر روز آزمون فقط با داده‌های پیش از آن پیش‌بینی می‌شود. رابطه‌ای که خطای آزمونش زیر {faNum(ESTABLISH_MAPE)}٪ باشد، از مبنای ساده (قیمت L روز پیش) بهتر عمل کند و همبستگی تغییرات داشته باشد «تثبیت» می‌شود و در پیش‌بینی همبستگی به‌کار می‌رود. همبستگی به‌معنای علیت نیست.
      </Text>
      <div className="gh-muted gh-small" style={{ margin: "8px 0" }}>محصولات با داده کافی (حداقل {faNum(MIN_DAYS)} روز مشاهده): {faNum(enough)} از {faNum(products.length)}</div>
      {relations.length === 0 && <Empty description="هنوز رابطهٔ قابل‌گزارشی پیدا نشده است. با ادامهٔ دریافت روزانهٔ قیمت‌ها و افزودن محصولات مرتبط (مثلاً اسلب و ورق گرم) رابطه‌ها دقیق‌تر می‌شوند." />}
      {est.length > 0 && <h4>روابط تثبیت‌شده ({faNum(est.length)})</h4>}
      {est.map((r) => <Row key={r.key} r={r} from={name(r.from)} to={name(r.to)} />)}
      {cand.length > 0 && <h4>نامزدهای آزمایشی</h4>}
      {cand.map((r) => <Row key={r.key} r={r} from={name(r.from)} to={name(r.to)} />)}
      <h4 style={{ marginTop: 18 }}>موتور هوشمند تلفیقی (زنجیره + عوامل کلان)</h4>
      <Text type="secondary">
        برای هر محصول چهار ترکیب ورودی آزمون می‌شود: فقط رفتار خود کالا، زنجیره محصولات، عوامل کلان (دلار، نفت، طلا، انرژی)، و ترکیب هر دو. ترکیب برنده با خطای نیمهٔ اول پنجرهٔ آزمون انتخاب و روی ۴۰٪ پایانی (که در انتخاب دیده نشده) گزارش می‌شود؛ عامل کلانی که خطا را کم نکند کنار گذاشته می‌شود. خطای هدف: زیر ۵٪ و بهتر از «قیمت قبلی».
      </Text>
      {engines.size === 0 && <Empty description="هنوز داده کافی نیست (حداقل ۱۲ مشاهده). برای شروع سریع، تاریخچهٔ بورس کالا را وارد کنید." />}
      {[...engines.entries()].map(([id, e]) => {
        const rep = e.reports[0], v = rep?.validation, ho = v?.holdout;
        return (
          <div key={id} style={{ padding: "8px 0", borderBottom: "1px solid var(--fb-line,#DCE4EB)" }}>
            <b>{name(id)}</b> <Tag color={rep?.status === "validated" ? "green" : "default"}>{rep?.status === "validated" ? "معتبر" : rep?.status === "insufficient" ? "داده ناکافی" : rep?.status === "stale" ? "داده کهنه" : "آزمایشی"}</Tag>
            <Tag>{BLOCK_FA[e.block]}</Tag> {v?.meets_target && <Tag color="green">زیر ۵٪</Tag>}
            <div className="gh-muted gh-small">
              {e.frequency === "week" ? "هفتگی" : "روزانه (جلسه‌ای)"} · {v ? <>خطای آزمون {v.ensemble ? faNum(v.ensemble.mape, 1) : "—"}٪ · بهبود نسبت به قیمت قبلی {v.ensemble ? faNum(v.ensemble.skill * 100, 1) : "—"}٪ · سهم زیر ۵٪: {v.ensemble ? faNum(v.ensemble.hit * 100) : "—"}٪ · {faNum(v.origins)} مبدأ آزمون{ho ? <> · خطای بخش دیده‌نشده {faNum(ho.mape, 1)}٪</> : null}</> : "آزمون ناممکن"}
              {rep?.reasons?.length ? <> · {rep.reasons.join("؛ ")}</> : null}
            </div>
            <div className="gh-muted gh-small">ترکیب‌های آزموده: {e.tried.map((t) => `${BLOCK_FA[t.block]} ${t.mae == null ? "—" : faNum(t.mae)}`).join(" | ")}</div>
          </div>
        );
      })}
      <h4 style={{ marginTop: 18 }}>واردکردن تاریخچه و عوامل کلان</h4>
      <Text type="secondary">
        قالب CSV: <code>series_id,date,value</code> با تاریخ میلادی. شناسه‌ای که با شناسه یا productKey یک محصول برابر باشد، تاریخچهٔ همان محصول را تکمیل می‌کند (مثلاً خروجی ime-convert برای بورس کالا)؛ هر شناسهٔ دیگر (مثل <code>usd_irr</code>، <code>brent</code>، <code>gold</code>، <code>gas</code>) عامل کلان محسوب می‌شود. برای هر عامل، نوع نرخ و منبع را ثابت نگه دارید (مثلاً فقط یک نوع دلار).
      </Text>
      <Input.TextArea rows={4} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"series_id,date,value\nusd_irr,2026-12-01,720000"} style={{ direction: "ltr", marginTop: 8 }} />
      <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Button type="primary" disabled={!csv.trim()} onClick={() => { try { const r = add(csv); setMsg(`${faNum(r.rows)} ردیف افزوده شد، ${faNum(r.rejected)} ردیف رد شد`); setCsv(""); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }}>افزودن</Button>
        {Object.keys(imported).length > 0 && <Button danger onClick={() => { clear(); setMsg("تاریخچهٔ واردشده پاک شد"); }}>پاک‌کردن تاریخچهٔ واردشده</Button>}
        <span className="gh-muted gh-small">{msg}</span>
      </div>
      {macroIds.length > 0 && <div className="gh-muted gh-small" style={{ marginTop: 8 }}>عوامل کلان: {macroIds.map((id) => `${id} (${faNum(imported[id].length)} نقطه · ${macroStatus(imported[id], Date.now()) === "fresh" ? "تازه" : "کهنه"})`).join("، ")}</div>}
    </Card>
  );
}
function Row({ r, from, to }: { r: Relation; from: string; to: string }) {
  const first = r.evals[0]?.mape, last = r.evals[r.evals.length - 1]?.mape;
  return (
    <div style={{ padding: "8px 0", borderBottom: "1px solid var(--fb-line,#DCE4EB)" }}>
      <b>{from}</b> ← <b>{to}</b> <Tag color={r.status === "established" ? "green" : "default"}>{r.status === "established" ? "تثبیت‌شده" : "آزمایشی"}</Tag>
      <div className="gh-muted gh-small">
        تأخیر {faNum(r.lag)} روز · ضریب کشش {faNum(r.b, 2)} · خطای آزمون {faNum(r.mape, 1)}٪ (مبنای ساده {faNum(r.naiveMape, 1)}٪) · {faNum(r.tests)} آزمون
        {r.evals.length > 1 && first !== undefined && last !== undefined && <> · روند خطا طی {faNum(r.evals.length)} روز: {faNum(first, 1)}٪ ← {faNum(last, 1)}٪</>}
        {r.since && <> · تثبیت از {faDate(r.since)}</>}
      </div>
    </div>
  );
}
