import { activityHeatmap, groupShare, type Pt, type Product } from "../lib/store.ts";
import { faDay, faNum } from "../lib/format.ts";

export function Sparkline({ pts, width = 96, height = 26 }: { pts: Pt[]; width?: number; height?: number }) {
  if (pts.length < 2) return <span className="gh-muted">—</span>;
  const vs = pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const t0 = pts[0].t, tSpan = pts[pts.length - 1].t - t0 || 1;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${(((p.t - t0) / tSpan) * (width - 2) + 1).toFixed(1)},${(height - 2 - ((p.v - lo) / span) * (height - 4)).toFixed(1)}`).join("");
  const up = vs[vs.length - 1] >= vs[0];
  return <svg width={width} height={height} role="img" aria-label="روند قیمت"><path d={d} fill="none" stroke={up ? "var(--gh-up)" : "var(--gh-down)"} strokeWidth="1.6" /></svg>;
}

export function LineChart({ pts, band, height = 220 }: { pts: Pt[]; band?: { t: number; lo: number; hi: number; v: number }; height?: number }) {
  if (pts.length < 2) return <div className="gh-empty-sm">برای رسم نمودار حداقل دو مشاهده لازم است.</div>;
  const W = 720, H = height, P = 34;
  const all = [...pts.map((p) => p.v), ...(band ? [band.lo, band.hi] : [])];
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, band?.t ?? 0), tSpan = t1 - t0 || 1;
  const x = (t: number) => P + ((t - t0) / tSpan) * (W - P - 8);
  const y = (v: number) => H - 22 - ((v - lo) / span) * (H - 36);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="gh-chart" role="img" aria-label="نمودار قیمت">
      {[0, 0.5, 1].map((f) => <g key={f}><line x1={P} x2={W - 8} y1={y(lo + span * f)} y2={y(lo + span * f)} className="gh-grid" /><text x={P - 4} y={y(lo + span * f) + 4} textAnchor="end" className="gh-axis">{faNum(Math.round(lo + span * f))}</text></g>)}
      <text x={x(t0)} y={H - 4} className="gh-axis" textAnchor="start">{faDay(t0)}</text>
      <text x={x(t1)} y={H - 4} className="gh-axis" textAnchor="end">{faDay(t1)}</text>
      {band && <>
        <polygon points={`${x(last.t)},${y(last.v)} ${x(band.t)},${y(band.hi)} ${x(band.t)},${y(band.lo)}`} className="gh-band" />
        <line x1={x(last.t)} y1={y(last.v)} x2={x(band.t)} y2={y(band.v)} className="gh-forecast" />
      </>}
      <path d={d} fill="none" className="gh-line" />
      <circle cx={x(last.t)} cy={y(last.v)} r="3.5" className="gh-dot" />
    </svg>
  );
}

export function Heatmap({ products, weeks = 20 }: { products: Product[]; weeks?: number }) {
  const cells = activityHeatmap(products, weeks);
  const total = cells.reduce((a, c) => a + c.count, 0);
  return (
    <div>
      <div className="gh-heat" style={{ gridTemplateRows: "repeat(7, 11px)" }} role="img" aria-label={`${faNum(total)} مشاهده در ${faNum(weeks)} هفته`}>
        {cells.map((c) => <i key={c.day} className={"lv" + c.level} title={`${faDay(c.day)}: ${faNum(c.count)} مشاهده`} />)}
      </div>
      <div className="gh-muted gh-small">{faNum(total)} مشاهدهٔ قیمت در {faNum(weeks)} هفتهٔ اخیر</div>
    </div>
  );
}

const COLORS = ["#0969da", "#1a7f37", "#bf8700", "#8250df", "#cf222e", "#6e7781"];
export function GroupBar({ products }: { products: Product[] }) {
  const g = groupShare(products);
  if (!g.length) return <div className="gh-muted gh-small">محصولی ثبت نشده است.</div>;
  return (
    <div>
      <div className="gh-bar" role="img" aria-label="سهم گروه‌ها">{g.map((x, i) => <i key={x.name} style={{ width: x.pct + "%", background: COLORS[i % COLORS.length] }} title={x.name} />)}</div>
      <ul className="gh-legend">{g.map((x, i) => <li key={x.name}><i style={{ background: COLORS[i % COLORS.length] }} />{x.name} <span className="gh-muted">{faNum(x.pct, 1)}٪</span></li>)}</ul>
    </div>
  );
}
