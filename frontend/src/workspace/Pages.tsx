import { useMemo, useState } from "react";
import { Link, Navigate, Outlet, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BackupPanel } from "../components/BackupPanel.tsx";
import { Alert, Button, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Switch, Table, Tag, Upload, message } from "antd";
import { useList, useCreate, useUpdate, useDelete } from "@refinedev/core";
import { useWorkspace, type ThemePref } from "./state.tsx";
import { useSession } from "./useSession.ts";
import { can, DEFAULT_API } from "../lib/api.ts";
import { productStatus, series, STATUS_LABEL, type Product } from "../lib/store.ts";
import { DEFAULT_SOURCES, MARKET_LABELS } from "../lib/catalog.ts";
import { allSources, buildSource } from "../lib/sources.ts";
import { LEVEL_LABEL, levelOf, scoreOf, sourceScores } from "../lib/credibility.ts";
import { imeHealth } from "../lib/server.ts";
import { analyze, science, type Point } from "../lib/science.ts";
import { faDate, faNum, faPct, relativeTime } from "../lib/format.ts";
import { LineChart } from "../components/Charts.tsx";
import { OpportunityBoard } from "../components/OpportunityBoard";
import { apiGet, type EvidenceRow, type MarketRow, type SourceRow } from "../data/market-api";

/* ───────── فرصت‌ها (موتور چندعاملی موجود) ───────── */
export function Opportunities() {
  const market = useQuery({ queryKey: ["public", "market"], queryFn: ({ signal }) => apiGet<MarketRow[]>("/public/market", signal), staleTime: 30_000, retry: 1 });
  const evidence = useQuery({ queryKey: ["public", "evidence"], queryFn: ({ signal }) => apiGet<EvidenceRow[]>("/public/evidence?limit=200", signal), staleTime: 60_000, retry: 1 });
  const qc = useQueryClient();
  if (market.isError) return <Alert type="error" showIcon message="دریافت دادهٔ بازار از سرویس ناموفق بود." description="اتصال اینترنت و نشانی سرویس را در تنظیمات بررسی کنید." action={<Button size="small" onClick={() => void market.refetch()}>تلاش دوباره</Button>} />;
  return <OpportunityBoard market={market.data ?? []} evidence={evidence.data ?? []} loading={market.isLoading} onRefresh={() => void qc.invalidateQueries({ queryKey: ["public"] })} />;
}

/* ───────── تحلیل بازار ───────── */
export function Analysis() {
  const ws = useWorkspace();
  const usable = ws.state.products.filter((p) => series(p).length >= 2);
  const [id, setId] = useState<string | undefined>(usable[0]?.id);
  const [horizon, setHorizon] = useState(4);
  const [imported, setImported] = useState<Point[] | null>(null);
  const p = usable.find((x) => x.id === id);
  const pts = imported ?? (p ? series(p) : []);
  const a = useMemo(() => analyze(pts, horizon), [pts, horizon]);
  const f = a && a.forecast.ok ? a.forecast : null;
  const onCsv = async (file: File) => {
    const rows = science.parseCsv(await file.text());
    const out: Point[] = [];
    for (const r of rows.slice(1)) { const t = Date.parse(r[0]), v = Number((r[r.length - 1] ?? "").replace(/,/g, "")); if (Number.isFinite(t) && v > 0) out.push({ t, v }); }
    if (out.length < 2) message.error("ردیف معتبر (تاریخ، …، قیمت) یافت نشد"); else { setImported(out.sort((x, y) => x.t - y.t)); message.success(`${faNum(out.length)} ردیف خوانده شد`); }
    return false;
  };
  return (
    <div className="gh-cols">
      <div className="gh-col-main">
        <div className="gh-toolbar">
          <Select value={imported ? "__csv" : id} style={{ minWidth: 240 }} onChange={(v) => { setImported(null); setId(v); }} placeholder="انتخاب محصول"
            options={[...(imported ? [{ value: "__csv", label: "فایل CSV واردشده" }] : []), ...usable.map((x) => ({ value: x.id, label: x.name }))]} />
          <Segmented value={horizon} onChange={(v) => setHorizon(Number(v))} options={[{ value: 2, label: "۲ هفته" }, { value: 4, label: "۴ هفته" }, { value: 8, label: "۸ هفته" }]} />
          <Upload accept=".csv" showUploadList={false} beforeUpload={(f) => onCsv(f)}><Button>ورود CSV (تاریخ،…،قیمت)</Button></Upload>
        </div>
        {!a && <Alert type="info" showIcon message="برای تحلیل، محصولی با حداقل دو مشاهده انتخاب کنید یا فایل CSV وارد کنید." />}
        {a && <>
          <section className="gh-box"><header className="gh-box-h"><h3>سری تمیز‌شده و پیش‌بینی</h3></header>
            <div className="gh-pad"><LineChart pts={a.cleaned} band={f ? { t: (a.cleaned.at(-1)?.t ?? 0) + f.h * 7 * 864e5, lo: f.lo, hi: f.hi, v: f.point } : undefined} /></div></section>
          <section className="gh-box"><header className="gh-box-h"><h3>پیش‌بینی</h3></header><div className="gh-pad">
            {f ? <ul>
              <li>مدل برگزیده: <b>{f.model}</b> · افق {faNum(f.h)} هفته</li>
              <li>تغییر مورد انتظار: <b className={f.changePct >= 0 ? "gh-up" : "gh-down"}>{faPct(f.changePct)}</b> (بازهٔ ۹۰٪: {faNum(Math.round(f.lo))} تا {faNum(Math.round(f.hi))})</li>
              <li>{f.backtest.beatsNaive ? "در بازآزمایی از روش ساده بهتر بود." : "در بازآزمایی از روش ساده بهتر نبود؛ به آن اتکا نکنید."} ({faNum(f.backtest.origins)} نقطهٔ آزمون)</li>
            </ul> : <div className="gh-muted">{a.forecast.ok ? "" : a.forecast.reason}</div>}
          </div></section>
          <section className="gh-box"><header className="gh-box-h"><h3>ناهنجاری‌ها</h3></header>
            {a.anomalies.length === 0 && <div className="gh-empty-sm">جهش یا افت غیرعادی دیده نشد.</div>}
            {a.anomalies.slice(-8).reverse().map((x) => <div key={x.t} className="gh-row"><span>{faDate(x.t)}</span><span className={x.kind === "jump" ? "gh-up" : "gh-down"}>{faPct(x.returnPct)}</span><span className="gh-muted">z={x.z.toFixed(1)}</span></div>)}
          </section>
        </>}
      </div>
      <aside className="gh-col-side"><section className="gh-about"><h4>توصیه</h4>
        {a ? <><p><b>{a.advice.action === "insufficient" ? "پیشنهاد قابل‌اتکا نیست" : a.advice.action === "buy" ? "خرید" : a.advice.action === "wait" ? "تعویق" : "نگه‌داری"}</b></p><p>{a.advice.text}</p></> : <p className="gh-muted">—</p>}
        <p className="gh-muted gh-small">روش‌ها بازسازی مستقل ایدهٔ سه مخزن مرجع هستند؛ کد یا دادهٔ آن‌ها همراه برنامه نیست.</p></section></aside>
    </div>
  );
}

/* ───────── منابع و سلامت دریافت ───────── */
export function Sources() {
  const ws = useWorkspace();
  const serverSources = useQuery({ queryKey: ["public", "sources"], queryFn: ({ signal }) => apiGet<SourceRow[]>("/public/sources", signal), staleTime: 60_000, retry: 1 });
  const ime = imeHealth(ws.serverSources);
  const [newOpen, setNewOpen] = useState(false);
  const [srcForm] = Form.useForm();
  const bad = ws.state.products.filter((p) => productStatus(p) === "error" || productStatus(p) === "stale");
  return (
    <div className="gh-cols">
      <div className="gh-col-main">
        <section className="gh-box"><header className="gh-box-h"><h3>محصولات نیازمند توجه</h3><span className="gh-muted gh-small">{faNum(bad.length)} مورد</span></header>
          {bad.length === 0 && <div className="gh-empty-sm">همه چیز سالم است.</div>}
          {bad.map((p: Product) => <Link key={p.id} to={"/products/" + encodeURIComponent(p.id)} className="gh-row"><span className="gh-row-title">{p.name}<small className="gh-muted">{p.error ?? "بیش از ۴۸ ساعت از آخرین مشاهده گذشته"}</small></span><span className="gh-status gh-danger">{STATUS_LABEL[productStatus(p)]}</span></Link>)}
        </section>
        <section className="gh-box"><header className="gh-box-h"><h3>بورس کالای ایران</h3><Button size="small" loading={ws.busy} onClick={() => void ws.syncServer().then((r) => (r.ok ? message.success("همگام‌سازی با سرور انجام شد") : message.error("اتصال به سرور برقرار نشد: " + (r.error ?? ""))))}>همگام‌سازی اکنون</Button></header>
          <div className="gh-pad">
            {ime.count === 0 && <Alert type="warning" showIcon message="هنوز هیچ نماد بورس کالا در سرور ثبت نشده است." description="قیمت بورس کالا باید در سرور جمع‌آوری شود (تابع Sakoo یا پل Docker و توکن ingest). پس از ثبت نماد و اجرای همگام‌سازی، قیمت‌ها خودکار در همین برنامه می‌آیند. راهنما: docs و deploy/sakoo/README.md." />}
            {ime.count > 0 && <ul style={{ margin: 0 }}>
              <li>{faNum(ime.count)} نماد بورس فعال در سرور</li>
              <li>آخرین دادهٔ موفق: <b>{ime.latest ? relativeTime(ime.latest) : "هرگز"}</b> {ime.stale && <span className="gh-down">(قدیمی؛ زمان‌بندی جمع‌آوری را بررسی کنید)</span>}</li>
              {ime.failing > 0 && <li className="gh-down">{faNum(ime.failing)} نماد با خطا</li>}
            </ul>}
          </div></section>
        <section className="gh-box"><header className="gh-box-h"><h3>سلامت منابع سرور</h3>{serverSources.isFetching && <span className="gh-muted gh-small">در حال دریافت…</span>}</header>
          {serverSources.isError && <div className="gh-empty-sm">دریافت وضعیت منابع از سرور ناموفق بود.</div>}
          {(serverSources.data ?? []).slice(0, 30).map((s) => (
            <div key={s.id} className="gh-row"><span className="gh-row-title">{s.product_name}<small className="gh-muted">{s.last_error ?? "آخرین موفقیت: " + relativeTime(s.last_success_at ? Number(new Date(s.last_success_at)) : null)}</small></span>
              <span className={"gh-status " + (s.last_error ? "gh-danger" : "gh-ok")}>{s.last_error ? "خطا" : "سالم"}</span></div>
          ))}
        </section>
        <section className="gh-box"><header className="gh-box-h"><h3>منابع قیمت</h3><Button size="small" type="primary" onClick={() => setNewOpen(true)}>＋ منبع جدید</Button></header>
          {allSources(DEFAULT_SOURCES, ws.state.settings.customSources).map((s) => (
            <div key={s.id} className="gh-row"><a href={s.url} target="_blank" rel="noreferrer noopener" className="gh-row-title">{s.name}<small className="gh-muted">{s.type}</small></a>
              <Tag>{MARKET_LABELS[s.market] ?? s.market}</Tag>
              {(() => { const m = sourceScores(ws.state.settings.priceRatings); const a = scoreOf(m, s.id), b = scoreOf(m, s.name), sc = b.count > a.count ? b : a, lv = levelOf(sc); return <Tag color={lv === "poor" ? "red" : lv === "unrated" ? "default" : "blue"}>اعتبار: {LEVEL_LABEL[lv]}{sc.count ? " · " + faNum(sc.score, 1) + " (" + faNum(sc.count) + " رأی)" : ""}</Tag>; })()}
              {"custom" in s && <Popconfirm title="این منبع حذف شود؟" okText="حذف" cancelText="انصراف" onConfirm={() => ws.updateSettings({ customSources: (ws.state.settings.customSources ?? []).filter((x) => x.id !== s.id) })}><Button size="small" danger type="text">حذف</Button></Popconfirm>}
            </div>
          ))}
        </section>
        <Modal open={newOpen} title="تعریف منبع قیمت جدید" okText="ذخیره" cancelText="انصراف" onCancel={() => setNewOpen(false)} onOk={() => srcForm.submit()} destroyOnClose>
          <Form form={srcForm} layout="vertical" requiredMark={false} initialValues={{ market: "iran" }} onFinish={(v: { name: string; url: string; market: string; type?: string }) => {
            const r = buildSource(v, allSources(DEFAULT_SOURCES, ws.state.settings.customSources).map((x) => x.id));
            if (!r.ok) { void message.error(r.error); return; }
            ws.updateSettings({ customSources: [...(ws.state.settings.customSources ?? []), r.source] });
            setNewOpen(false);
            void message.success("منبع جدید ذخیره شد؛ هنگام تعریف محصول می‌توانید آن را انتخاب کنید");
          }}>
            <Form.Item name="name" label="نام منبع" rules={[{ required: true, message: "نام لازم است" }]}><Input placeholder="مثلاً آهن‌ساز" /></Form.Item>
            <Form.Item name="url" label="نشانی صفحهٔ قیمت (HTTPS)" rules={[{ required: true, message: "نشانی لازم است" }, { pattern: /^https:\/\//i, message: "با https شروع شود" }]}><Input dir="ltr" placeholder="https://…" /></Form.Item>
            <Form.Item name="market" label="بازار"><Select options={Object.entries(MARKET_LABELS).map(([value, label]) => ({ value, label }))} /></Form.Item>
            <Form.Item name="type" label="توضیح / نوع منبع"><Input placeholder="مثلاً مرجع خصوصی بازار · فروشنده" /></Form.Item>
          </Form>
        </Modal>
      </div>
      <aside className="gh-col-side"><section className="gh-about"><h4>شواهد بنیادی</h4><p>بررسی و تأیید شواهد عرضه، تقاضا و هزینه در بخش ماژول‌ها است.</p><Link to="/modules/intelligence/evidence"><Button block>بررسی شواهد</Button></Link></section></aside>
    </div>
  );
}

/* ───────── مدیریت کاربران (Refine) ───────── */
type UserRow = { id: string; username: string; display_name?: string; role: string; active?: boolean; last_login_at?: number | null };
export function Admin() {
  const session = useSession();
  const allowed = can(session?.permissions, "users", "list");
  const list = useList<UserRow>({ resource: "users", pagination: { currentPage: 1, pageSize: 50 }, queryOptions: { enabled: allowed } });
  const create = useCreate(); const update = useUpdate(); const del = useDelete();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  if (!session) return <Navigate to="/login" replace />;
  if (!allowed) return <Alert type="warning" showIcon message="دسترسی به مدیریت کاربران ندارید." />;
  return (
    <section className="gh-box">
      <header className="gh-box-h"><h3>کاربران</h3><Button type="primary" onClick={() => setOpen(true)}>کاربر جدید</Button></header>
      {list.query.isError && <Alert type="error" showIcon message="دریافت فهرست ناموفق بود" />}
      <Table<UserRow> rowKey="id" size="small" loading={list.query.isLoading} dataSource={list.result.data} pagination={false} columns={[
        { title: "نام کاربری", dataIndex: "username" },
        { title: "نقش", dataIndex: "role", render: (r: string) => <Tag>{r}</Tag> },
        { title: "فعال", dataIndex: "active", render: (a: boolean | undefined, row) => <Switch checked={a !== false} disabled={row.id === session.user.id} onChange={(v) => update.mutate({ resource: "users", id: row.id, values: { active: v } }, { onSuccess: () => void list.query.refetch() })} /> },
        { title: "آخرین ورود", dataIndex: "last_login_at", render: (t: number | null | undefined) => relativeTime(t) },
        { title: "", render: (_: unknown, row) => row.id === session.user.id ? null : <Popconfirm title="حذف کاربر؟" okText="حذف" cancelText="انصراف" onConfirm={() => del.mutate({ resource: "users", id: row.id }, { onSuccess: () => void list.query.refetch() })}><Button size="small" danger>حذف</Button></Popconfirm> },
      ]} />
      <Modal open={open} title="کاربر جدید (کارشناس)" onCancel={() => setOpen(false)} onOk={() => form.submit()} okText="ایجاد" cancelText="انصراف" destroyOnClose>
        <Form form={form} layout="vertical" initialValues={{ role: "expert", invite: false }} onFinish={(v: { username: string; email?: string; display_name?: string; password?: string; invite: boolean }) => create.mutate({ resource: "users", values: { ...v, role: "expert" } }, { onSuccess: () => { setOpen(false); form.resetFields(); void list.query.refetch(); }, onError: (e) => void message.error(e.message) })}>
          <Form.Item name="username" label="نام کاربری (انگلیسی، ۳ تا ۳۲ نویسه)" rules={[{ required: true, pattern: /^[a-z0-9][a-z0-9._-]{2,31}$/i, message: "حروف انگلیسی، عدد و . _ - (حداقل ۳ نویسه)" }]}><Input dir="ltr" /></Form.Item>
          <Form.Item name="email" label="ایمیل (ورود با ایمیل هم ممکن است)" rules={[{ type: "email", message: "ایمیل معتبر نیست" }]}><Input dir="ltr" /></Form.Item>
          <Form.Item name="display_name" label="نام نمایشی"><Input /></Form.Item>
          <Form.Item name="invite" label="ارسال دعوت‌نامه به ایمیل (کاربر خودش گذرواژه می‌گذارد)" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item noStyle shouldUpdate={(a, b) => a.invite !== b.invite}>
            {({ getFieldValue }) => getFieldValue("invite") ? null : <Form.Item name="password" label="گذرواژه (حداقل ۱۰ نویسه، شامل حرف و عدد)" rules={[{ required: true, min: 10, message: "حداقل ۱۰ نویسه" }, { pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, message: "باید هم حرف و هم عدد داشته باشد" }]}><Input.Password dir="ltr" autoComplete="new-password" /></Form.Item>}
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}

/* ───────── ورود ───────── */
export function Login() {
  const ws = useWorkspace();
  const nav = useNavigate();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="gh-login">
      <h2>ورود به فولادکار</h2>
      <Form layout="vertical" onFinish={async (v: { username: string; password: string }) => {
        setBusy(true); setErr("");
        const r = await ws.providers.authProvider.login(v);
        setBusy(false);
        if (r.success) nav("/"); else setErr((r as { error?: Error }).error?.message ?? "ورود ناموفق بود");
      }}>
        <Form.Item name="username" label="نام کاربری" rules={[{ required: true }]}><Input dir="ltr" autoFocus autoComplete="username" /></Form.Item>
        <Form.Item name="password" label="گذرواژه" rules={[{ required: true }]}><Input.Password dir="ltr" autoComplete="current-password" /></Form.Item>
        {err && <Alert type="error" showIcon message={err} style={{ marginBottom: 12 }} />}
        <Button type="primary" htmlType="submit" block loading={busy}>ورود</Button>
      </Form>
      <p className="gh-muted gh-small">پایش قیمت بدون ورود هم کار می‌کند؛ ورود فقط برای مدیریت کاربران و ممیزی لازم است.</p>
    </div>
  );
}

/* ───────── تنظیمات (ناوبری عمودی چپ‌مانند GitHub) ───────── */
export function SettingsPage() {
  const ws = useWorkspace();
  const [sec, setSec] = useState<"general" | "fx" | "api" | "data" | "backup">("general");
  const s = ws.state.settings;
  const items = [["general", "عمومی"], ["fx", "نرخ ارز"], ["api", "اتصال سرویس"], ["data", "داده‌ها"], ["backup", "امنیت و پشتیبان‌گیری"]] as const;
  return (
    <div className="gh-settings">
      <nav className="gh-sidenav" aria-label="تنظیمات">{items.map(([k, l]) => <button key={k} className={sec === k ? "on" : ""} onClick={() => setSec(k)}>{l}</button>)}</nav>
      <div className="gh-settings-body">
        {sec === "general" && <Form layout="vertical"><h3>عمومی</h3>
          <Form.Item label="بازهٔ بررسی خودکار (دقیقه)"><InputNumber min={5} max={1440} value={s.interval} onChange={(v) => v && ws.updateSettings({ interval: v })} /></Form.Item>
          <Form.Item label="بررسی خودکار"><Switch checked={s.auto} onChange={(v) => ws.updateSettings({ auto: v })} /></Form.Item>
          <Form.Item label="هشدار تغییر قیمت"><Switch checked={s.alerts} onChange={(v) => ws.updateSettings({ alerts: v })} /></Form.Item>
          <Form.Item label="پوسته"><Segmented value={ws.themePref} onChange={(v) => ws.setTheme(v as ThemePref)} options={[{ value: "light", label: "روشن" }, { value: "dark", label: "تیره" }, { value: "auto", label: "خودکار (مطابق دستگاه)" }]} /></Form.Item></Form>}
        {sec === "fx" && <Form layout="vertical"><h3>نرخ ارز به ریال</h3>{Object.keys(s.fxRates).map((k) => <Form.Item key={k} label={k.replace("_", " → ")}><InputNumber style={{ width: 200 }} min={0} value={s.fxRates[k]} onChange={(v) => ws.updateSettings({ fxRates: { ...s.fxRates, [k]: v ?? 0 } })} /></Form.Item>)}</Form>}
        {sec === "api" && <Form layout="vertical"><h3>اتصال سرویس</h3>
          <Form.Item label="نشانی سرویس (HTTPS)" extra="پیش‌فرض: سرویس فولادکار روی Cloudflare"><Input dir="ltr" defaultValue={ws.client.baseUrl()} onBlur={(e) => { try { ws.client.setBaseUrl(e.target.value.trim() || DEFAULT_API); message.success("ذخیره شد"); } catch (er) { message.error((er as Error).message); } }} /></Form.Item>
          <Form.Item label="پروکسی دریافت قیمت (اختیاری)" extra="برای صفحه‌هایی که CORS را مسدود می‌کنند"><Input dir="ltr" value={s.proxy} onChange={(e) => ws.updateSettings({ proxy: e.target.value })} placeholder="https://…" /></Form.Item></Form>}
        {sec === "backup" && <div><h3>امنیت و پشتیبان‌گیری</h3><BackupPanel /></div>}
        {sec === "data" && <div><h3>داده‌ها</h3>
          <p className="gh-muted">داده‌ها در همین مرورگر و با همان کلید نسخهٔ کلاسیک ذخیره می‌شوند؛ هر دو نسخه یک داده را می‌بینند.</p>
          <Button onClick={() => { const blob = new Blob([JSON.stringify(ws.state, null, 1)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "fooladkar-backup.json"; a.click(); URL.revokeObjectURL(a.href); }}>دریافت پشتیبان JSON</Button></div>}
      </div>
    </div>
  );
}

export function ModulesLayout() { return <Outlet />; }
