import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Alert, Button, Checkbox, Drawer, Form, Input, InputNumber, Popconfirm, Select, Tag, message } from "antd";
import { useList } from "@refinedev/core";
import { useWorkspace } from "./state.tsx";
import { useProductActions } from "./actions.ts";
import { PredictionLine } from "../components/PredictionLine.tsx";
import { usePredictions } from "./predictions.ts";
import { PriceListButton } from "../components/PriceListButton.tsx";
import { RefreshButton } from "../components/RefreshButton.tsx";
import { applyQuery, parseQuery, toggleToken } from "../lib/query.ts";
import { pctChange, productStatus, series, STATUS_LABEL, type Product } from "../lib/store.ts";
import { DEFAULT_SOURCES, MARKET_LABELS, PRODUCT_GROUPS, PRODUCT_OPTIONS, productLabel } from "../lib/catalog.ts";
import { allSources } from "../lib/sources.ts";
import { faDate, faNum, faPct, relativeTime } from "../lib/format.ts";
import { LineChart, Sparkline } from "../components/Charts.tsx";
import { analyze } from "../lib/science.ts";

const STATUS_CLASS = { off: "", error: "gh-danger", stale: "gh-warn", ok: "gh-ok", new: "" } as const;

type Row = { p: Product; pts: ReturnType<typeof series>; d7: number | null; d30: number | null; st: ReturnType<typeof productStatus> };
const ACCESS = {
  is: (r: Row) => (r.st === "off" ? "disabled" : "active"),
  status: (r: Row) => r.st,
  group: (r: Row) => r.p.group,
  market: (r: Row) => r.p.market,
  source: (r: Row) => r.p.sourceName,
  change7: (r: Row) => r.d7,
  change30: (r: Row) => r.d30,
  name: (r: Row) => r.p.name,
  updated: (r: Row) => r.p.checkedAt ?? 0,
};

export function ProductForm({ open, initial, onClose }: { open: boolean; initial?: Product; onClose: () => void }) {
  const ws = useWorkspace();
  const actions = useProductActions();
  const [form] = Form.useForm();
  useEffect(() => {
    if (open) form.setFieldsValue(initial ?? { market: "iran", threshold: 2, mode: "auto", sourceKind: "web" });
  }, [open, initial, form]);
  const save = (v: Partial<Product> & { catalogId?: string }) => {
    const opt = PRODUCT_OPTIONS.find((o) => o.id === v.catalogId);
    const p: Product = {
      ...(initial ?? { id: crypto.randomUUID(), history: [] }),
      ...v,
      name: (v.name ?? "").trim() || opt?.label || "محصول جدید",
      group: opt?.group ?? v.group ?? initial?.group,
      productKey: v.catalogId ?? initial?.productKey,
    };
    if (initial) actions.patch(p.id, p); else actions.create(p);
    message.success("ذخیره شد");
    onClose();
    if (!initial && p.url) setTimeout(() => void ws.refresh([p.id]), 80);
  };
  return (
    <Drawer open={open} onClose={onClose} width={440} title={initial ? "ویرایش محصول" : "محصول جدید"} destroyOnClose>
      <Form form={form} layout="vertical" onFinish={save} requiredMark={false}>
        <Form.Item name="catalogId" label="نوع محصول (فهرست استاندارد)">
          <Select showSearch allowClear optionFilterProp="label" placeholder="جستجو در فهرست…"
            options={PRODUCT_GROUPS.map(([g, items]) => ({ label: g, options: items.map(([id, label]) => ({ value: id, label })) }))} />
        </Form.Item>
        <Form.Item name="name" label="عنوان نمایشی" rules={[{ required: true, message: "عنوان لازم است" }]}><Input /></Form.Item>
        <Form.Item name="market" label="بازار"><Select options={Object.entries(MARKET_LABELS).map(([value, label]) => ({ value, label }))} /></Form.Item>
        <Form.Item label="منبع قیمت (فهرست منابع)">
          <Select showSearch allowClear optionFilterProp="label" placeholder="انتخاب از منابع تعریف‌شده…"
            options={allSources(DEFAULT_SOURCES, ws.state.settings.customSources).map((x) => ({ value: x.id, label: x.name }))}
            onChange={(id?: string) => { const src = allSources(DEFAULT_SOURCES, ws.state.settings.customSources).find((x) => x.id === id); if (src) form.setFieldsValue({ sourceName: src.name, sourceRef: src.id, market: src.market, ...(form.getFieldValue("url") ? {} : { url: src.url }) }); }} />
        </Form.Item>
        <Form.Item name="sourceRef" hidden><Input /></Form.Item>
        <Form.Item name="sourceName" label="نام منبع"><Input placeholder="مثلاً آهن‌آنلاین" /></Form.Item>
        <Form.Item name="url" label="نشانی صفحهٔ قیمت (HTTPS)" rules={[{ pattern: /^https:\/\//i, message: "نشانی باید با https شروع شود" }]}><Input dir="ltr" placeholder="https://…" /></Form.Item>
        <Form.Item name="mode" label="روش استخراج">
          <Select options={[{ value: "auto", label: "خودکار" }, { value: "selector", label: "انتخابگر CSS" }, { value: "regex", label: "عبارت منظم" }, { value: "json", label: "مسیر JSON" }]} />
        </Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.mode !== b.mode}>
          {({ getFieldValue }) => {
            const m = getFieldValue("mode");
            return m === "selector" ? <Form.Item name="selector" label="انتخابگر CSS"><Input dir="ltr" /></Form.Item>
              : m === "regex" ? <Form.Item name="regex" label="عبارت منظم"><Input dir="ltr" /></Form.Item>
              : m === "json" ? <Form.Item name="jsonPath" label="مسیر JSON"><Input dir="ltr" placeholder="data.price" /></Form.Item> : null;
          }}
        </Form.Item>
        <Form.Item name="currency" label="ارز"><Select allowClear options={["IRR", "IRT", "USD", "AED", "EUR", "CNY", "INR", "TRY", "GBP"].map((v) => ({ value: v, label: v }))} /></Form.Item>
        <Form.Item name="measureUnit" label="واحد"><Select allowClear options={[{ value: "kg", label: "کیلوگرم" }, { value: "ton", label: "تن" }]} /></Form.Item>
        <Form.Item name="threshold" label="آستانهٔ هشدار تغییر (٪)"><InputNumber min={0.1} max={50} step={0.5} style={{ width: "100%" }} /></Form.Item>
        <Form.Item name="disabled" valuePropName="checked"><Checkbox>غیرفعال (بررسی نشود)</Checkbox></Form.Item>
        <Button type="primary" htmlType="submit" block>ذخیره</Button>
      </Form>
    </Drawer>
  );
}

export function ProductList() {
  const ws = useWorkspace();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState("is:active");
  const [sel, setSel] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(sp.get("new") === "1");
  const actions = useProductActions();
  const listed = useList({ resource: "products", dataProviderName: "local", pagination: { mode: "off" } });
  const products = (listed.result?.data as unknown as Product[] | undefined) ?? ws.state.products;
  const now = Date.now();
  const preds = usePredictions(ws.state.products);
  const rows = useMemo<Row[]>(() => products.map((p) => { const pts = series(p); return { p, pts, d7: pctChange(pts, 7), d30: pctChange(pts, 30), st: productStatus(p, now) }; }), [products, now]);
  const parsed = useMemo(() => parseQuery(q), [q]);
  const shown = useMemo(() => applyQuery(rows, parsed, ACCESS, (r) => [r.p.name, r.p.group, r.p.sourceName, r.p.market].join(" ")), [rows, parsed]);
  const openCount = rows.filter((r) => r.st !== "off").length, offCount = rows.length - openCount;
  const groups = [...new Set(rows.map((r) => r.p.group).filter(Boolean))] as string[];
  const toggleSel = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const closeForm = () => { setFormOpen(false); if (sp.has("new")) { sp.delete("new"); setSp(sp, { replace: true }); } };

  return (
    <>
      <div className="gh-toolbar">
        <Input allowClear value={q} onChange={(e) => setQ(e.target.value)} placeholder='is:active group:"مقاطع طولی" change7:>3 sort:change7-desc' dir="auto" aria-label="فیلتر محصولات" className="gh-queryinput" />
        <Button type="primary" onClick={() => setFormOpen(true)}>محصول جدید</Button>
      </div>
      <section className="gh-box">
        <header className="gh-box-h gh-tabsbar">
          <button className={"gh-state" + (q.includes("is:active") ? " on" : "")} onClick={() => setQ(toggleToken(q.replace(/(^|\s)-?is:\S+/g, "").trim(), "is", "active"))}>● {faNum(openCount)} فعال</button>
          <button className={"gh-state" + (q.includes("is:disabled") ? " on" : "")} onClick={() => setQ(toggleToken(q.replace(/(^|\s)-?is:\S+/g, "").trim(), "is", "disabled"))}>✓ {faNum(offCount)} غیرفعال</button>
          <span className="gh-spacer" />
          <Select size="small" placeholder="گروه" allowClear style={{ minWidth: 120 }} value={undefined} options={groups.map((g) => ({ value: g, label: g }))} onChange={(v) => v && setQ(toggleToken(q, "group", v))} />
          <Select size="small" placeholder="وضعیت" allowClear style={{ minWidth: 100 }} value={undefined} options={(["ok", "stale", "error", "new"] as const).map((v) => ({ value: v, label: STATUS_LABEL[v] }))} onChange={(v) => v && setQ(toggleToken(q, "status", v))} />
          <Select size="small" placeholder="مرتب‌سازی" style={{ minWidth: 130 }} value={undefined} options={[{ value: "change7-desc", label: "بیشترین رشد ۷ روز" }, { value: "change7-asc", label: "بیشترین افت ۷ روز" }, { value: "updated-desc", label: "تازه‌ترین" }, { value: "name-asc", label: "نام" }]} onChange={(v) => setQ(q.replace(/\s*sort:\S+/, "") + " sort:" + v)} />
        </header>
        {shown.length > 0 && (
          <div className="gh-selectall">
            <Checkbox checked={shown.every((r) => sel.includes(r.p.id))} indeterminate={sel.length > 0 && !shown.every((r) => sel.includes(r.p.id))}
              onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...shown.map((r) => r.p.id)])] : sel.filter((id) => !shown.some((r) => r.p.id === id)))}>انتخاب همه ({faNum(shown.length)})</Checkbox>
          </div>
        )}
        {sel.length > 0 && (
          <div className="gh-bulk">
            <b>{faNum(sel.length)} انتخاب</b>
            <Button size="small" onClick={() => void ws.refresh(sel).then((r) => message.info(`${faNum(r.ok)} موفق، ${faNum(r.failed)} ناموفق`))} loading={ws.busy}>به‌روزرسانی</Button>
            <Button size="small" onClick={() => { sel.forEach((id) => { const p = products.find((x) => x.id === id); if (p) actions.patch(id, { disabled: !p.disabled }); }); setSel([]); }}>تغییر فعال/غیرفعال</Button>
            <Popconfirm title={`حذف ${faNum(sel.length)} محصول؟`} okText="حذف" cancelText="انصراف" onConfirm={() => { sel.forEach((id) => actions.remove(id)); setSel([]); }}><Button size="small" danger>حذف</Button></Popconfirm>
          </div>
        )}
        {shown.length === 0 && <div className="gh-empty-sm">{rows.length ? "هیچ محصولی با این فیلتر نمی‌خواند." : "محصولی ثبت نشده است."}</div>}
        {shown.map((r) => (
          <div key={r.p.id} className="gh-row gh-product-row">
            <button className={"gh-star" + (r.p.favorite ? " on" : "")} aria-pressed={!!r.p.favorite} aria-label={r.p.favorite ? "حذف از سبد منتخب" : "افزودن به سبد منتخب"} onClick={() => actions.patch(r.p.id, { favorite: !r.p.favorite })}>{r.p.favorite ? "★" : "☆"}</button>
            <Checkbox checked={sel.includes(r.p.id)} onChange={() => toggleSel(r.p.id)} aria-label={"انتخاب " + r.p.name} />
            <button className="gh-row-title gh-linkbtn" onClick={() => nav("/products/" + encodeURIComponent(r.p.id))}>
              {r.p.name}
              <span className="gh-labels">
                {r.p.group && <Tag onClick={(e) => { e.stopPropagation(); setQ(toggleToken(q, "group", r.p.group!)); }} color="blue">{r.p.group}</Tag>}
                {r.p.market && <Tag>{MARKET_LABELS[r.p.market] ?? r.p.market}</Tag>}
                {r.st !== "ok" && <span className={"gh-status " + STATUS_CLASS[r.st]}>{STATUS_LABEL[r.st]}</span>}
              </span>
            </button>
            <Sparkline pts={r.pts.slice(-30)} />
            <span className={(r.d7 ?? 0) >= 0 ? "gh-up" : "gh-down"}>{faPct(r.d7)}</span>
            <span className="gh-muted gh-small">{relativeTime(r.p.checkedAt)}</span>
            <PriceListButton product={r.p} />
            <div className="gh-pred gh-small"><PredictionLine pred={preds.get(r.p.id)} /></div>
          </div>
        ))}
      </section>
      <ProductForm open={formOpen} onClose={closeForm} />
    </>
  );
}

export function ProductDetail() {
  const { id = "" } = useParams();
  const ws = useWorkspace();
  const nav = useNavigate();
  const actions = useProductActions();
  const [edit, setEdit] = useState(false);
  const p = ws.state.products.find((x) => x.id === decodeURIComponent(id));
  const pts = useMemo(() => (p ? series(p) : []), [p]);
  const a = useMemo(() => (p ? analyze(pts) : null), [p, pts]);
  if (!p) return <Alert type="warning" showIcon message="این محصول پیدا نشد." action={<Link to="/products">بازگشت به فهرست</Link>} />;
  const st = productStatus(p);
  const f = a && a.forecast.ok ? a.forecast : null;
  const evs = ws.state.events.filter((e) => e.productId === p.id).slice(0, 10);
  return (
    <div className="gh-cols">
      <div className="gh-col-main">
        <h2 className="gh-issue-title">{p.name} <span className={"gh-status " + STATUS_CLASS[st]}>{STATUS_LABEL[st]}</span></h2>
        <div className="gh-muted gh-small">{p.group} · {MARKET_LABELS[p.market ?? ""] ?? p.market} · {productLabel(p.productKey)}</div>
        {p.error && <Alert type="error" showIcon style={{ margin: "12px 0" }} message={p.error} />}
        <section className="gh-box"><header className="gh-box-h"><h3>روند قیمت</h3><span className="gh-muted gh-small">{faNum(pts.length)} مشاهده</span></header>
          <div className="gh-pad"><LineChart pts={pts} band={f ? { t: (pts.at(-1)?.t ?? 0) + f.h * 7 * 864e5, lo: f.lo, hi: f.hi, v: f.point } : undefined} /></div></section>
        {a && <section className="gh-box"><header className="gh-box-h"><h3>پیشنهاد زمان خرید</h3></header>
          <div className="gh-pad">
            <p><b>{a.advice.action === "insufficient" ? "فعلاً پیشنهادی وجود ندارد" : a.advice.action === "buy" ? "خرید زودتر مناسب‌تر است" : a.advice.action === "wait" ? "خرید را به تعویق بیندازید" : "بر پایهٔ نیاز عملیاتی"}</b></p>
            <p>{a.advice.text}</p>
            <ul>{a.advice.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            {!f && !a.forecast.ok && <div className="gh-muted gh-small">{a.forecast.reason}</div>}
          </div></section>}
        <section className="gh-box"><header className="gh-box-h"><h3>تاریخچه و رویدادها</h3></header>
          {evs.length === 0 && <div className="gh-empty-sm">هنوز تغییر معناداری ثبت نشده است.</div>}
          <ol className="gh-timeline">{evs.map((e) => <li key={e.id}><span className={"gh-node " + (e.change >= 0 ? "up" : "down")} />{faPct(e.change)} · {faNum(Math.round(e.old))} ← {faNum(Math.round(e.price))}<span className="gh-muted"> · {faDate(e.time)}</span></li>)}</ol>
        </section>
      </div>
      <aside className="gh-col-side">
        <section className="gh-about">
          <h4>جزئیات</h4>
          <dl className="gh-dl"><dt>منبع</dt><dd>{p.sourceName || "—"}</dd><dt>آخرین بررسی</dt><dd>{relativeTime(p.checkedAt)}</dd><dt>آستانهٔ هشدار</dt><dd>{faNum(p.threshold ?? 2, 1)}٪</dd><dt>آخرین قیمت</dt><dd>{pts.length ? faNum(Math.round(pts[pts.length - 1].v)) : "—"}</dd></dl>
          <RefreshButton block ids={[p.id]} label="بررسی اکنون" />
          <Button block onClick={() => actions.patch(p.id, { favorite: !p.favorite })}>{p.favorite ? "★ حذف از سبد منتخب" : "☆ افزودن به سبد منتخب"}</Button>
          <Button block onClick={() => setEdit(true)}>ویرایش</Button>
          <Button block onClick={() => actions.patch(p.id, { disabled: !p.disabled })}>{p.disabled ? "فعال‌سازی" : "غیرفعال‌سازی"}</Button>
          <Popconfirm title="این محصول حذف شود؟" okText="حذف" cancelText="انصراف" onConfirm={() => { actions.remove(p.id); nav("/products"); }}><Button block danger>حذف</Button></Popconfirm>
        </section>
      </aside>
      <ProductForm open={edit} initial={p} onClose={() => setEdit(false)} />
    </div>
  );
}
