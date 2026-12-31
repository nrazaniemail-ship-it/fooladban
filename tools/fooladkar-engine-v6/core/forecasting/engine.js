'use strict';
const D = require('./data');
const { mean, quantile, ridgeState } = require('./math');
const { neighborhood, structuralCost } = require('./graph');

const VERSION = 'fk-engine-0.3.0';
const DEFAULTS = { frequency: 'week', maxAgeDays: 21, minTrain: 60, minOrigins: 30, maxDepth: 5, lags: [0, 1],
  forget: 0.995, lambda: 2, eta: 8, window: 104, minSkill: 0.02, stance: 'seller', alpha: 0.2 };

const clamp = (x, l = 0.5) => Math.max(-l, Math.min(l, x));

/** محور زمان: هفته‌ها پیوسته و فقط دوره‌های کامل‌شده */
function axis(obs, frequency, asOf) {
  const e = D.timeline(obs, frequency).sort((a, b) => a - b);
  if (frequency !== 'week') return e.filter(t => t <= asOf);
  const out = [];
  for (let t = e[0]; t <= asOf; t += 7 * D.DAY) out.push(t);
  return out;
}

/** یک بار پیمایش داده به ترتیب انتشار؛ برای هر مبدأ همان چیزی که آن روز معلوم بوده */
function snapshots(obs, ends, cfg, depth) {
  const q = [...obs].sort((a, b) => a.available - b.available || a.date - b.date);
  const slot = []; let p = 0, last = -1;
  return ends.map((end, t) => {
    for (; p < q.length && q[p].available <= end; p++) {
      let lo = 0, hi = ends.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (ends[m] < q[p].date) lo = m + 1; else hi = m; }
      if (lo < ends.length && (!slot[lo] || q[p].date >= slot[lo].date)) slot[lo] = q[p];
      if (lo < ends.length) last = Math.max(last, lo);
    }
    if (last < 0 || end - slot[last].date > cfg.maxAgeDays * D.DAY) return null;
    // مقادیر از آخرین دوره «منتشرشده» به عقب؛ تأخیر انتشار بازده صفر ساختگی نمی‌سازد
    const v = [];
    for (let k = last, val = slot[last].value; k >= 0 && v.length <= depth; k--) { val = slot[k]?.value ?? val; v.push(val); }
    return { v, gap: t - last };
  });
}

const rets = (s, lag) => s && s.v.length > lag + 1 ? Math.log(s.v[lag] / s.v[lag + 1]) : null;

/** ویژگی‌ها در هر مبدأ: مومنتوم خود کالا + محرک‌های زنجیره + فاصله از تعادل نسبی (ECM ساده) */
function features(ctx) {
  const { snaps, nodes, cfg, ends } = ctx, spread = nodes.map(() => null);
  return ends.map((_, t) => {
    const own = snaps[cfg.target][t];
    if (!own) return null;
    const ar = [0, 1, 2].map(k => rets(own, k));
    const chain = [...ar];
    nodes.forEach((n, i) => {
      const d = snaps[n.id][t];
      for (const l of cfg.lags) chain.push(rets(d, n.lag + l));
      if (d && n.lag <= 1) {
        const s = Math.log(own.v[0] / d.v[0]);
        spread[i] = spread[i] == null ? s : 0.97 * spread[i] + 0.03 * s;
        chain.push(s - spread[i]);
      } else if (n.lag <= 1) chain.push(null);
    });
    return { base: own.v[0], ar: ar.includes(null) ? null : ar, chain: nodes.length && !chain.includes(null) ? chain : null };
  });
}

/** آزمون و پیش‌بینی زنده در یک گذر؛ هر دو دقیقاً یک فرمول دارند */
function run(ctx, h) {
  const { F, truth, ends, cfg } = ctx;
  const y = F.map((f, t) => f && truth[t + h] ? Math.log(truth[t + h].value / f.base) : null);
  const learners = {}, loss = {}, rows = [], resid = [];
  let next = 0, level = cfg.alpha, band = 0.1, live = null, vol = null;
  for (let t = 0; t < ends.length; t++) {
    // فقط نتایجی که تا این مبدأ منتشر شده‌اند یاد گرفته می‌شوند
    for (; next + h < ends.length && (!truth[next + h] || truth[next + h].available <= ends[t]) && next + h <= t; next++) {
      if (y[next] == null) continue;
      for (const k of ['ar', 'chain']) if (F[next][k]) (learners[k] ||= ridgeState(F[next][k].length, cfg.forget)).add(F[next][k], y[next]);
      const r = rows.find(r => r.t === next);
      if (!r) continue;
      for (const [k, v] of Object.entries(r.pred)) loss[k] = 0.97 * (loss[k] ?? Math.abs(y[next])) + 0.03 * Math.abs(y[next] - v);
      resid.push((y[next] - r.ens) / r.vol);
      // تنظیم تطبیقی بازه: هر خطای بیرون از بازه آن را پهن‌تر می‌کند
      if (r.p10 != null) band = Math.min(0.2, Math.max(0.01, band + 0.01 * (0.2 - (y[next] < r.p10 || y[next] > r.p90 ? 1 : 0)) / 2));
      if (r.floor != null) {
        const breach = cfg.stance === 'seller' ? y[next] < r.floor : y[next] > r.floor;
        level = Math.min(0.4, Math.max(0.03, level + 0.01 * (cfg.alpha - (breach ? 1 : 0))));
      }
    }
    const f = F[t];
    if (f?.ar) vol = vol == null ? Math.abs(f.ar[0]) : 0.85 * vol + 0.15 * Math.abs(f.ar[0]);
    if (!f || t < 8) continue;
    const scale = Math.max(vol ?? 0, 0.002);
    const pred = { naive: 0 };
    const past = F.slice(Math.max(0, t - 26), t + 1).filter(Boolean);
    pred.drift = clamp(0.5 * h * Math.log(f.base / past[0].base) / Math.max(1, past.length - 1));
    if (f.ar) {
      pred.trend = clamp((0.5 * f.ar[0] + 0.3 * f.ar[1] + 0.2 * f.ar[2]) * Math.min(h, 2) * 0.5);
      if (learners.ar?.n >= 30) pred.ar = clamp(learners.ar.predict(f.ar, cfg.lambda));
    }
    if (f.chain && learners.chain?.n >= Math.max(30, 2 * f.chain.length)) pred.chain = clamp(learners.chain.predict(f.chain, cfg.lambda));
    const ref = loss.naive || 1e-9;
    const raw = Object.keys(pred).map(k => [k, Math.exp(-cfg.eta * ((loss[k] ?? ref) / ref))]);
    const total = raw.reduce((s, [, w]) => s + w, 0);
    const weights = Object.fromEntries(raw.map(([k, w]) => [k, w / total]));
    const ens = raw.reduce((s, [k, w]) => s + w / total * pred[k], 0);
    const res = resid.slice(-cfg.window);
    const q = p => res.length >= 30 ? ens + scale * quantile(res, p) : null;
    const tail = cfg.stance === 'seller' ? level : 1 - level;
    const row = { t, vol: scale, base: f.base, pred, weights, ens, floor: q(tail), p10: q(band), p50: q(0.5), p90: q(1 - band),
      severe: q(cfg.stance === 'seller' ? 0.025 : 0.975), y: y[t], actual: truth[t + h]?.value };
    rows.push(row);
    if (t === ends.length - 1) live = row;
  }
  return { rows, live };
}

function score(rows, get) {
  const u = rows.filter(r => get(r) != null);
  if (!u.length) return null;
  const e = u.map(r => r.actual - r.base * Math.exp(get(r)));
  const mae = mean(e.map(Math.abs)), naive = mean(u.map(r => Math.abs(r.actual - r.base)));
  return { n: u.length, mae, rmse: Math.sqrt(mean(e.map(x => x * x))), bias: mean(e), skill: naive ? 1 - mae / naive : 0 };
}

function pBetter(rows, block) {
  const d = rows.map(r => Math.abs(r.actual - r.base) - Math.abs(r.actual - r.base * Math.exp(r.ens)));
  let seed = 7, wins = 0;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let b = 0; b < 1000; b++) {
    let s = 0;
    for (let n = 0; n < d.length;) for (let i = Math.floor(rnd() * d.length), k = 0; k < block && n < d.length; k++, n++) s += d[(i + k) % d.length];
    if (s > 0) wins++;
  }
  return wins / 1000;
}

function forecast(series, config, asOfTime = Date.now()) {
  const cfg = { ...DEFAULTS, ...config }, target = cfg.target;
  if (!['seller', 'buyer'].includes(cfg.stance)) throw new Error('stance باید seller یا buyer باشد');
  if (!series[target]) throw new Error(`سری هدف پیدا نشد: ${target}`);
  const visible = Object.fromEntries(Object.entries(series)
    .map(([k, s]) => [k, s.filter(o => o.available <= asOfTime && o.date <= asOfTime)]).filter(([, s]) => s.length));
  if (!visible[target]) throw new Error('تا این تاریخ داده‌ای برای هدف منتشر نشده');
  const ends = axis(visible[target], cfg.frequency, asOfTime);
  const all = neighborhood(cfg.edges || [], target, cfg.maxDepth);
  const nodes = all.filter(n => visible[n.id]);
  const reachable = neighborhood(cfg.edges || [], target, 50);
  const snaps = Object.fromEntries([target, ...nodes.map(n => n.id)]
    .map(id => [id, snapshots(visible[id], ends, cfg, 2 + cfg.maxDepth * 3)]));
  const ctx = { cfg, ends, nodes, snaps, truth: D.actuals(visible[target], ends, cfg.frequency) };
  ctx.F = features(ctx);
  const lastObs = Math.max(...visible[target].map(o => o.date));
  const stale = asOfTime - lastObs > cfg.maxAgeDays * D.DAY;

  return (cfg.horizons || [1]).map(h => {
    const { rows, live } = run(ctx, h);
    const report = { product_key: target, horizon: { steps: h, frequency: cfg.frequency }, model_version: VERSION,
      provenance: { data_cutoff: new Date(ends.at(-1) ?? asOfTime).toISOString(), last_target_date: new Date(lastObs).toISOString(), sources: [target, ...nodes.map(n => n.id)] },
      missing_drivers: reachable.filter(n => !nodes.some(x => x.id === n.id)).map(n => n.id) };
    const test = rows.filter(r => r.actual != null && r.floor != null && r.t >= cfg.minTrain + 10);
    if (!live) return { ...report, status: stale ? 'stale' : 'insufficient', decision: 'NO_SIGNAL', forecast: null, reasons: ['داده کافی یا تازه نیست'] };
    const price = x => x == null ? null : live.base * Math.exp(x);
    const ensemble = score(test, r => r.ens);
    const half = test.length >> 1;
    const stable = test.length >= 4 && [test.slice(0, half), test.slice(half)].every(p => score(p, r => r.ens).skill > 0);
    const p = test.length ? pBetter(test, Math.max(h, 4)) : 0;
    const coverage80 = test.length ? mean(test.map(r => +(r.y >= r.p10 && r.y <= r.p90))) : null;
    const breach = test.length ? mean(test.map(r => +(cfg.stance === 'seller' ? r.y < r.floor : r.y > r.floor))) : null;
    const reasons = [];
    if (test.length < cfg.minOrigins) reasons.push(`مبدأ آزمون ناکافی (${test.length}<${cfg.minOrigins})`);
    if (!ensemble || ensemble.skill <= cfg.minSkill) reasons.push('برتری کافی نسبت به Naive ندارد');
    if (p < 0.95) reasons.push('برتری از نظر آماری تأیید نشد');
    if (!stable) reasons.push('در دو نیمه آزمون پایدار نیست');
    if (coverage80 == null || coverage80 < 0.7 || coverage80 > 0.92) reasons.push('بازه ۸۰٪ کالیبره نیست');
    if (breach == null || breach > cfg.alpha + 0.08) reasons.push('کف/سقف بدبینانه بیش از حد شکسته شده');
    if (stale) reasons.push('داده هدف کهنه است');
    const status = stale ? 'stale' : test.length < cfg.minOrigins ? 'insufficient' : reasons.length ? 'experimental' : 'validated';
    const sell = cfg.stance === 'seller';
    const worst = x => x == null ? null : price(sell ? Math.min(x, live.ens) : Math.max(x, live.ens));
    return { ...report, status, reasons, decision: status === 'validated' ? 'USABLE' : 'NO_SIGNAL',
      forecast: { base_price: live.base, point: price(live.ens), pessimistic: worst(live.floor), severe: worst(live.severe),
        stance: cfg.stance, p10: price(live.p10), p50: price(live.p50), p90: price(live.p90) },
      ensemble_weights: live.weights,
      validation: { ensemble, coverage80, breach_rate: breach, origins: test.length, p_beats_naive: p, stable },
      structural: structuralCost(cfg.route, Object.fromEntries(Object.keys(cfg.route?.inputs || {}).map(id => [id, snaps[id]?.at(-1)?.v[0]]))) };
  });
}
module.exports = { forecast, VERSION };
