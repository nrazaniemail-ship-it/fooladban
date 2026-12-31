'use strict';
// داده کاملاً مصنوعی فقط برای آزمون کد؛ هیچ ارتباطی با قیمت بازار ندارد.
function make(n = 220, seed = 11) {
  let s = seed;
  const u = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const ids = ['usd', 'iron_ore', 'pellet', 'dri', 'billet', 'rebar'];
  const level = { usd: 600000, iron_ore: 30000, pellet: 60000, dri: 140000, billet: 300000, rebar: 350000 };
  const hist = Object.fromEntries(ids.map(i => [i, [0, 0]]));
  const rows = ['series_id,date,available_at,value,currency,unit'];
  for (let t = 0; t < n; t++) {
    const lag = (id, k) => hist[id][hist[id].length - k];
    const r = {
      usd: 0.002 + 0.012 * g(),
      iron_ore: 0.5 * lag('usd', 1) + 0.012 * g(),
      pellet: 0.6 * lag('iron_ore', 1) + 0.008 * g(),
      dri: 0.6 * lag('pellet', 1) + 0.008 * g(),
      billet: 0.6 * lag('dri', 1) + 0.3 * lag('usd', 1) + 0.007 * g(),
      rebar: 0.7 * lag('billet', 1) + 0.007 * g(),
    };
    const date = new Date(Date.UTC(2022, 9, 3) + t * 7 * 86400000).toISOString().slice(0, 10);
    for (const id of ids) {
      hist[id].push(r[id]);
      level[id] *= Math.exp(r[id]);
      rows.push(`${id},${date},${date},${level[id].toFixed(0)},IRR,${id === 'usd' ? 'USD' : 'kg'}`);
    }
  }
  return rows.join('\n') + '\n';
}
module.exports = { make };
if (require.main === module) require('fs').writeFileSync(__dirname + '/synthetic.csv', make());
