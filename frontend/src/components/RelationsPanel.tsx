import { useMemo, useSyncExternalStore } from "react";
import { Card, Empty, Tag, Typography } from "antd";
import { loadLocal, STORE_KEY, type Product } from "../lib/store.ts";
import { ESTABLISH_MAPE, MIN_DAYS, type Relation } from "../lib/relations.ts";
import { useRelations } from "../workspace/predictions.ts";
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
