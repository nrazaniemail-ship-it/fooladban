// fetch با بازگشت به curl: در Termux اتصال Node (undici) به IME گاهی UND_ERR_CONNECT_TIMEOUT می‌دهد،
// ولی curl -4 همان لحظه وصل می‌شود. این تابع ابتدا fetch را امتحان می‌کند و در خطای شبکه با curl تلاش می‌کند.
const { spawn } = require('node:child_process');

function curlRequest(url, init = {}, timeoutSec = 45) {
  return new Promise((resolve, reject) => {
    const args = ['-4', '-sS', '-L', '-m', String(timeoutSec), '-X', init.method || 'GET', '-w', '\n%{http_code}'];
    for (const [k, v] of Object.entries(init.headers || {})) args.push('-H', `${k}: ${v}`);
    if (init.body != null) args.push('--data-binary', '@-');
    args.push(url);
    const p = spawn('curl', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => reject(Object.assign(new Error('curl_unavailable'), { cause: e })));
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error('upstream_network_error:curl_' + code + (err ? ':' + err.trim().slice(0, 60) : '')));
      const i = out.lastIndexOf('\n'), status = Number(out.slice(i + 1)), body = out.slice(0, i);
      resolve({ ok: status >= 200 && status < 300, status, text: async () => body, json: async () => JSON.parse(body) });
    });
    if (init.body != null) p.stdin.end(init.body); else p.stdin.end();
  });
}
/** همان امضای fetch؛ ابتدا fetch، سپس curl. */
function robustFetch(url, init = {}) {
  return fetch(url, init).catch((e) => {
    if (e && e.name === 'AbortError') throw e;
    return curlRequest(String(url), init).catch((e2) => { throw e2.message === 'curl_unavailable' ? e : e2; });
  });
}
module.exports = { robustFetch, curlRequest };
