// پل نوع‌دار به ماژول خالص core/market-science.js (بدون DOM و شبکه).
import "../../../core/market-science.js";

export type Point = { t: number; v: number };
export type Forecast =
  | { ok: false; reason: string; need?: number; have?: number }
  | { ok: true; model: string; h: number; point: number; lo: number; hi: number; last: number; changePct: number; backtest: { origins: number; beatsNaive: boolean; naiveMae: number } };
export type Advice = { action: "buy" | "wait" | "hold" | "insufficient"; text: string; reasons: string[] };
export type Anomaly = { t: number; v: number; returnPct: number; z: number; kind: "jump" | "drop" };
export type CleanResult = { points: Point[]; removed?: unknown[] };
export type Science = {
  clean(p: Point[]): CleanResult;
  resample(p: Point[]): { points: Point[] };
  forecast(p: Point[], h?: number): Forecast;
  anomalies(p: Point[], o?: { z?: number }): Anomaly[];
  advice(p: Point[], o?: { h?: number }): Advice;
  parseCsv(text: string): string[][];
};
export const science = (globalThis as unknown as { FooladbanScience: Science }).FooladbanScience;

/** سری تمیز + هفتگی برای تحلیل؛ کمتر از حداقل نقطه → null. */
export function analyze(points: Point[], horizon = 4) {
  if (points.length < 2) return null;
  const cleaned = science.clean(points).points;
  const weekly = science.resample(cleaned).points;
  return { cleaned, weekly, forecast: science.forecast(weekly, horizon), anomalies: science.anomalies(cleaned), advice: science.advice(points, { h: horizon }) };
}
