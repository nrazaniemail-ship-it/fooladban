// Bridges app data (products, imported history, macro series, discovered relations) to the engine.
import { series as productSeries, type Product } from '../store.ts';
import { DAY, type Obs, type SeriesMap } from './data.ts';
import { forecast, type Config, type Report } from './engine.ts';
import type { Edge } from './graph.ts';
import type { Relation } from '../relations.ts';

export const HISTORY_KEY = 'fooladkar.engine.history.v1';
export type Imported = Record<string, [string, number][]>; // id -> [YYYY-MM-DD, value]

/** Structural (technical) chain by productKey: key -> upstream keys. Statistical edges come from discovered relations. */
export const STRUCT: Record<string, { from: string; lag: number }[]> = {
  rebar: [{ from: 'billet-bloom', lag: 0 }, { from: 'sponge-iron', lag: 1 }, { from: 'pellet', lag: 1 }],
  'long-sections': [{ from: 'billet-bloom', lag: 0 }, { from: 'sponge-iron', lag: 1 }],
  'wire-rod': [{ from: 'billet-bloom', lag: 0 }],
  'billet-bloom': [{ from: 'sponge-iron', lag: 1 }, { from: 'pellet', lag: 1 }, { from: 'slab', lag: 0 }],
  'sponge-iron': [{ from: 'pellet', lag: 1 }, { from: 'iron-concentrate', lag: 1 }],
  pellet: [{ from: 'iron-concentrate', lag: 1 }, { from: 'iron-ore-fines', lag: 1 }],
  'hot-rolled': [{ from: 'slab', lag: 0 }],
  'hot-rolled-black-flat': [{ from: 'slab', lag: 0 }],
  'hot-rolled-black-coil': [{ from: 'slab', lag: 0 }],
  'cold-rolled': [{ from: 'hot-rolled', lag: 0 }, { from: 'hot-rolled-black-coil', lag: 0 }],
  galvanized: [{ from: 'cold-rolled', lag: 0 }],
  slab: [{ from: 'sponge-iron', lag: 1 }, { from: 'billet-bloom', lag: 0 }],
};
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function parseImport(text: string): { series: Imported; rows: number; rejected: number } {
  const fa = text.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/^\uFEFF/, '');
  const lines = fa.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const head = lines[0]?.toLowerCase().split(',').map((c) => c.trim()) ?? [];
  const ci = (n: string) => head.indexOf(n);
  const i = { id: ci('series_id'), d: ci('date'), v: ci('value') };
  if (i.id < 0 || i.d < 0 || i.v < 0) throw new Error('ستون‌های series_id,date,value الزامی است');
  const out: Imported = {}; let rows = 0, rejected = 0;
  for (const l of lines.slice(1)) {
    const c = l.split(',').map((x) => x.trim());
    const v = Number(c[i.v]), id = c[i.id], d = c[i.d];
    if (!id || !/^\d{4}-\d\d-\d\d$/.test(d) || !Number.isFinite(Date.parse(d)) || !(v > 0)) { rejected++; continue; }
    (out[id] ||= []).push([d, v]); rows++;
  }
  return { series: out, rows, rejected };
}
export function mergeImported(a: Imported, b: Imported): Imported {
  const out: Imported = { ...a };
  for (const [id, pts] of Object.entries(b)) {
    const m = new Map<string, number>((out[id] ?? []).map(([d, v]) => [d, v]));
    for (const [d, v] of pts) m.set(d, v);
    out[id] = [...m.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  }
  return out;
}
export function loadImported(raw: string | null): Imported {
  try { const v = JSON.parse(raw || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Imported) : {}; } catch { return {}; }
}

export interface Built { series: SeriesMap; macro: string[]; idOf: Map<string, string> }
/** App products + imported history -> engine series. Imported ids matching no product (by id or productKey) are macro/external drivers. */
export function buildSeries(products: Product[], imported: Imported): Built {
  const series: SeriesMap = {}, used = new Set<string>(), idOf = new Map<string, string>();
  for (const p of products) {
    if (p.disabled) continue;
    const m = new Map<number, number>();
    const ext = imported[p.id] ?? (p.productKey ? imported[p.productKey] : undefined);
    if (ext) { used.add(imported[p.id] ? p.id : p.productKey!); for (const [d, v] of ext) m.set(Date.parse(d), v); }
    for (const x of productSeries(p)) m.set(Math.floor(x.t / DAY) * DAY, x.v);
    const obs: Obs[] = [...m.entries()].sort((a, b) => a[0] - b[0]).map(([date, value]) => ({ date, available: date + DAY - 1, value }));
    if (obs.length) series[p.id] = obs;
    idOf.set(p.id, p.id);
  }
  const macro: string[] = [];
  for (const [id, pts] of Object.entries(imported)) {
    if (used.has(id) || series[id]) continue;
    series[id] = pts.map(([d, value]) => ({ date: Date.parse(d), available: Date.parse(d) + DAY - 1, value })).sort((a, b) => a.date - b.date);
    macro.push(id);
  }
  return { series, macro, idOf };
}

export const BLOCKS = ['M0', 'M1', 'M2', 'M4'] as const;
export type Block = (typeof BLOCKS)[number];
export const BLOCK_FA: Record<Block, string> = { M0: 'فقط رفتار خود کالا', M1: 'زنجیره محصولات', M2: 'عوامل کلان', M4: 'زنجیره + کلان' };
export interface EngineResult { block: Block; reports: Report[]; tried: { block: Block; mae: number | null; n: number }[]; sources: string[]; frequency: 'week' | 'day' }

function spanWeeks(s: Obs[]): number { return s.length ? (s[s.length - 1].date - s[0].date) / (7 * DAY) : 0; }

/** Chain edges for a target: structural by productKey + established statistical relations. */
export function chainEdges(target: Product, products: Product[], relations: Relation[], series: SeriesMap): Edge[] {
  const edges: Edge[] = [];
  const pick = (key: string) => products.filter((p) => !p.disabled && p.productKey === key && series[p.id]).sort((a, b) => (series[b.id]?.length ?? 0) - (series[a.id]?.length ?? 0))[0];
  const walk = (p: Product, depth: number, seen: Set<string>) => {
    if (depth > 3) return;
    for (const u of STRUCT[p.productKey ?? ''] ?? []) {
      const up = pick(u.from);
      if (!up || seen.has(up.id)) continue;
      seen.add(up.id); edges.push({ from: up.id, to: p.id, type: 'process_input', lag: u.lag }); walk(up, depth + 1, seen);
    }
  };
  walk(target, 0, new Set([target.id]));
  for (const r of relations) if (r.to === target.id && r.status === 'established' && series[r.from] && !edges.some((e) => e.from === r.from))
    edges.push({ from: r.from, to: target.id, type: 'statistical_lead_lag', lag: r.lag > 3 ? 1 : 0 });
  return edges;
}

/** Runs block variants (ablation) and picks the block by error on the first 60% of the walk-forward window; the hold-out 40% is reported. */
export function runEngine(products: Product[], imported: Imported, relations: Relation[], now: number): Map<string, EngineResult> {
  const { series, macro } = buildSeries(products, imported);
  const out = new Map<string, EngineResult>();
  for (const p of products) {
    const s = series[p.id];
    if (!s || s.length < 12) continue;
    const frequency = spanWeeks(s) >= 100 ? 'week' : 'day';
    const base: Partial<Config> = frequency === 'week' ? { horizons: [1, 2] } : { frequency: 'day', horizons: [1, 5], minTrain: 30, minOrigins: 20, window: 60, maxAgeDays: 10 };
    const prod = chainEdges(p, products, relations, series);
    const mac: Edge[] = macro.filter((id) => series[id]).map((id) => ({ from: id, to: p.id, type: 'macro', lag: 0 }));
    const edgesBy: Record<Block, Edge[]> = { M0: [], M1: prod, M2: mac, M4: [...prod, ...mac] };
    const runs = BLOCKS.filter((b) => b === 'M0' || edgesBy[b].length).map((block) => ({ block, reports: forecast(series, { ...base, target: p.id, edges: edgesBy[block] }, now) }));
    if (!runs.length || !runs[0].reports.length) continue;
    const key = (r: { reports: Report[] }) => r.reports[0]?.validation?.select ?? null;
    const m0 = runs.find((r) => r.block === 'M0')!;
    let best = m0;
    for (const r of runs) { const a = key(r), b = key(best); if (r !== m0 && a && b && a.mae < b.mae * 0.98) best = r; }
    out.set(p.id, { block: best.block, reports: best.reports, frequency,
      tried: runs.map((r) => ({ block: r.block, mae: key(r)?.mae ?? null, n: key(r)?.n ?? 0 })),
      sources: best.reports[0]?.provenance.sources ?? [] });
  }
  return out;
}
export const macroStatus = (pts: [string, number][] | undefined, now: number): 'fresh' | 'stale' | 'unavailable' =>
  !pts?.length ? 'unavailable' : now - Date.parse(pts[pts.length - 1][0]) <= 10 * DAY ? 'fresh' : 'stale';
export { iso };
