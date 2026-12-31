'use strict';
/**
 * همسایگی چندمرحله‌ای کالای هدف. هر گره فقط یک بار وارد می‌شود (جلوگیری از دوباره‌شماری)
 * و تأخیر تجمعی کوتاه‌ترین مسیر را می‌گیرد.
 */
function neighborhood(edges, target, maxDepth = 3) {
  const seen = new Map([[target, { id: target, lag: 0, path: [target], types: [] }]]);
  let frontier = [seen.get(target)];
  for (let d = 0; d < maxDepth; d++) {
    const next = [];
    for (const node of frontier) for (const e of edges.filter(e => e.to === node.id)) {
      if (seen.has(e.from)) continue;
      const n = { id: e.from, lag: node.lag + (e.lag || 0), path: [e.from, ...node.path], types: [e.type, ...node.types] };
      seen.set(e.from, n);
      next.push(n);
    }
    frontier = next;
  }
  seen.delete(target);
  return [...seen.values()];
}

/** ارزش منصفانه هزینه‌ای؛ بدون ضریب منبع‌دار محاسبه نمی‌شود. */
function structuralCost(route, prices) {
  if (!route) return null;
  if (!route.source) return { value: null, reason: 'منبع ضرایب مصرف ثبت نشده' };
  let value = route.other_costs_per_unit || 0;
  for (const [id, a] of Object.entries(route.inputs)) {
    if (!(prices[id] > 0)) return { value: null, reason: `قیمت ${id} موجود نیست` };
    value += a * prices[id];
  }
  return { value, source: route.source, note: 'ارزش هزینه‌ای است، نه پیش‌بینی بازار؛ حاشیه بازار لحاظ نشده' };
}
module.exports = { neighborhood, structuralCost };
