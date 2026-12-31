export interface Edge { from: string; to: string; type?: string; lag?: number }
export interface GNode { id: string; lag: number; path: string[]; types: (string | undefined)[] }
/** Multi-hop neighbourhood. Each node enters once (no double counting) with the cumulative lag of its shortest path. */
export function neighborhood(edges: Edge[], target: string, maxDepth = 3): GNode[] {
  const seen = new Map<string, GNode>([[target, { id: target, lag: 0, path: [target], types: [] }]]);
  let frontier = [seen.get(target)!];
  for (let d = 0; d < maxDepth; d++) {
    const next: GNode[] = [];
    for (const node of frontier) for (const e of edges.filter((x) => x.to === node.id)) {
      if (seen.has(e.from)) continue;
      const n: GNode = { id: e.from, lag: node.lag + (e.lag || 0), path: [e.from, ...node.path], types: [e.type, ...node.types] };
      seen.set(e.from, n); next.push(n);
    }
    frontier = next;
  }
  seen.delete(target);
  return [...seen.values()];
}
export interface Route { source?: string; inputs: Record<string, number>; other_costs_per_unit?: number }
/** Cost-based fair value; never computed without a sourced coefficient. */
export function structuralCost(route: Route | undefined, prices: Record<string, number | undefined>) {
  if (!route) return null;
  if (!route.source) return { value: null, reason: 'منبع ضرایب مصرف ثبت نشده' };
  let value = route.other_costs_per_unit || 0;
  for (const [id, a] of Object.entries(route.inputs)) {
    const p = prices[id];
    if (!(p !== undefined && p > 0)) return { value: null, reason: `قیمت ${id} موجود نیست` };
    value += a * p;
  }
  return { value, source: route.source, note: 'ارزش هزینه‌ای است، نه پیش‌بینی بازار؛ حاشیه بازار لحاظ نشده' };
}
