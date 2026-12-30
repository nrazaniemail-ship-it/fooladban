import { Link } from "react-router";
import { Button, Select } from "antd";
import { useWorkspace } from "./state.tsx";
import { useProductActions } from "./actions.ts";
import { lastChange, pctChange, productStatus, series } from "../lib/store.ts";
import { faNum, faPct, relativeTime } from "../lib/format.ts";
import { GroupBar, Heatmap, Sparkline } from "../components/Charts.tsx";

export function Overview() {
  const ws = useWorkspace();
  const actions = useProductActions();
  const { products, events } = ws.state;
  const rows = products.map((p) => ({ p, pts: series(p), d7: pctChange(series(p), 7), st: productStatus(p) }));
  const active = rows.filter((r) => r.st !== "off");
  const movers = rows.filter((r) => r.d7 !== null).sort((a, b) => Math.abs(b.d7 ?? 0) - Math.abs(a.d7 ?? 0)).slice(0, 6);
  const errors = rows.filter((r) => r.st === "error").length;
  const stale = rows.filter((r) => r.st === "stale").length;
  const favs = rows.filter((r) => r.p.favorite);
  const addable = rows.filter((r) => !r.p.favorite).map((r) => ({ value: r.p.id, label: r.p.name }));
  const ups = rows.filter((r) => (r.d7 ?? 0) > 0).length, downs = rows.filter((r) => (r.d7 ?? 0) < 0).length;

  if (!products.length) {
    return (
      <div className="gh-blank">
        <h2>شروع کنید</h2>
        <p>هنوز محصولی برای پایش ثبت نشده است. یک محصول از فهرست استاندارد فولاد اضافه کنید یا دادهٔ نسخهٔ کلاسیک را که در همین مرورگر ذخیره شده بخوانید.</p>
        <Link to="/products?new=1"><Button type="primary">افزودن نخستین محصول</Button></Link>
      </div>
    );
  }
  return (
    <div className="gh-cols">
      <div className="gh-col-main">
        <section className="gh-kpis">
          <div className="gh-kpi"><span>محصول فعال</span><b>{faNum(active.length)}</b></div>
          <div className="gh-kpi"><span>صعودی / نزولی ۷ روز</span><b><span className="gh-up">{faNum(ups)}</span> / <span className="gh-down">{faNum(downs)}</span></b></div>
          <div className="gh-kpi"><span>دارای خطا</span><b className={errors ? "gh-down" : ""}>{faNum(errors)}</b></div>
          <div className="gh-kpi"><span>کهنه (بیش از ۴۸ ساعت)</span><b>{faNum(stale)}</b></div>
        </section>
        <section className="gh-box">
          <header className="gh-box-h"><h3>★ سبد منتخب</h3>
            <Select size="small" showSearch optionFilterProp="label" placeholder="افزودن از فهرست محصولات…" style={{ minWidth: 220 }} value={null} options={addable}
              onChange={(id: string | null) => { const p = products.find((x) => x.id === id); if (p) actions.patch(p.id, { favorite: true }); }} />
          </header>
          {favs.length === 0 && <div className="gh-empty-sm">محصولی در سبد نیست. از فهرست بالا یا با ستاره در صفحهٔ محصولات اضافه کنید.</div>}
          {favs.length > 0 && <div className="gh-fav-head gh-muted gh-small"><span>محصول</span><span>آخرین قیمت</span><span>تغییر نسبت به بروزرسانی قبل</span><span>۷ روز</span><span /></div>}
          {favs.map(({ p, pts, d7 }) => {
            const c = lastChange(pts);
            const cls = !c || c.abs === 0 ? "gh-muted" : c.abs > 0 ? "gh-up" : "gh-down";
            return (
              <div key={p.id} className="gh-row gh-fav-row">
                <Link to={"/products/" + encodeURIComponent(p.id)} className="gh-row-title">{p.name}<small className="gh-muted">{relativeTime(p.checkedAt)}</small></Link>
                <b>{pts.length ? faNum(Math.round(pts[pts.length - 1].v)) : "—"}</b>
                <span className={cls}>{c ? (c.abs > 0 ? "▲ " : c.abs < 0 ? "▼ " : "") + faNum(Math.abs(Math.round(c.abs))) + " (" + faPct(c.pct) + ")" : "—"}</span>
                <span className={(d7 ?? 0) >= 0 ? "gh-up" : "gh-down"}>{faPct(d7)}</span>
                <Button size="small" type="text" aria-label="حذف از سبد" onClick={() => actions.patch(p.id, { favorite: false })}>✕</Button>
              </div>
            );
          })}
        </section>
        <section className="gh-box">
          <header className="gh-box-h"><h3>بیشترین تغییر ۷ روز اخیر</h3><Link to="/products">همه</Link></header>
          {movers.length === 0 && <div className="gh-empty-sm">برای محاسبهٔ تغییر به سابقهٔ دست‌کم دو هفته نیاز است.</div>}
          {movers.map(({ p, pts, d7 }) => (
            <Link key={p.id} to={"/products/" + encodeURIComponent(p.id)} className="gh-row">
              <span className="gh-row-title">{p.name}<small className="gh-muted">{p.group}</small></span>
              <Sparkline pts={pts.slice(-30)} />
              <span className={(d7 ?? 0) >= 0 ? "gh-up" : "gh-down"}>{faPct(d7)}</span>
            </Link>
          ))}
        </section>
        <section className="gh-box">
          <header className="gh-box-h"><h3>فعالیت پایش</h3></header>
          <div className="gh-pad"><Heatmap products={products} /></div>
        </section>
        <section className="gh-box">
          <header className="gh-box-h"><h3>رویدادها</h3></header>
          {events.length === 0 && <div className="gh-empty-sm">رویدادی ثبت نشده است. تغییر بیش از آستانه اینجا نمایش داده می‌شود.</div>}
          <ol className="gh-timeline">
            {events.slice(0, 8).map((e) => (
              <li key={e.id}><span className={"gh-node " + (e.change >= 0 ? "up" : "down")} />
                <Link to={"/products/" + encodeURIComponent(e.productId)}>{e.name}</Link> {e.change >= 0 ? "افزایش" : "کاهش"} <b>{faPct(e.change)}</b>
                <span className="gh-muted"> · {relativeTime(e.time)}</span></li>
            ))}
          </ol>
        </section>
      </div>
      <aside className="gh-col-side">
        <section className="gh-about">
          <h4>دربارهٔ این فضا</h4>
          <p>پایش و ارزیابی بازار زنجیرهٔ فولاد ایران و جهان؛ قیمت، روند، پیش‌بینی و فرصت‌های معامله.</p>
          <div className="gh-muted gh-small">آخرین به‌روزرسانی: {relativeTime(Math.max(0, ...products.map((p) => p.checkedAt ?? 0)) || null)}</div>
          <Button block onClick={() => void ws.refresh()} loading={ws.busy}>به‌روزرسانی قیمت‌ها</Button>
        </section>
        <section className="gh-about"><h4>گروه‌های محصول</h4><GroupBar products={products} /></section>
      </aside>
    </div>
  );
}
