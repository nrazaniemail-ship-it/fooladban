'use strict';
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const quantile = (a, q) => {
  const s = [...a].sort((x, y) => x - y), p = (s.length - 1) * q, l = Math.floor(p);
  return s[l] + (s[Math.ceil(p)] - s[l]) * (p - l);
};
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}
/** Ridge افزایشی با فراموشی: هر مشاهده فقط یک بار جمع می‌شود (بدون آموزش دوباره) */
function ridgeState(p, forget) {
  const d = p + 1, S = Array.from({ length: d }, () => Array(d).fill(0)), b = Array(d).fill(0);
  const st = { n: 0,
    add(x, y) {
      const z = [1, ...x]; st.n++;
      for (let i = 0; i < d; i++) { b[i] = forget * b[i] + z[i] * y; for (let j = 0; j < d; j++) S[i][j] = forget * S[i][j] + z[i] * z[j]; }
    },
    predict(x, lambda) {
      // مقیاس هر ویژگی فقط از داده دیده‌شده
      const w = S[0][0], mu = S[0].map(v => v / w);
      const A = [...Array(p)].map((_, i) => [...Array(p)].map((_, j) => S[i + 1][j + 1] - w * mu[i + 1] * mu[j + 1]));
      const c = [...Array(p)].map((_, i) => b[i + 1] - mu[i + 1] * b[0]);
      for (let i = 0; i < p; i++) A[i][i] += lambda * Math.max(A[i][i] / w, 1e-10);
      const beta = solve(A, c);
      return b[0] / w + beta.reduce((s, v, j) => s + v * (x[j] - mu[j + 1]), 0);
    } };
  return st;
}
module.exports = { mean, sd, quantile, ridgeState };
