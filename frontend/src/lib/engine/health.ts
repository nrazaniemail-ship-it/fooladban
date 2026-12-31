export type Health = 'healthy' | 'watch' | 'degraded' | 'insufficient';
export const HEALTH_FA: Record<Health, string> = { healthy: 'سالم', watch: 'زیر نظر', degraded: 'افت عملکرد', insufficient: 'نمونهٔ واقعی ناکافی' };
/** Closed-loop drift check: realised error of matured forecasts vs the error promised by the walk-forward test. */
export function healthOf(realised: { n: number; mape: number } | undefined, expectedMape: number | null): Health {
  if (!realised || realised.n < 5 || expectedMape == null) return 'insufficient';
  const r = realised.mape / Math.max(expectedMape, 0.5);
  if (r > 1.5 && realised.mape > 5) return 'degraded';
  if (r > 1.2) return 'watch';
  return 'healthy';
}
