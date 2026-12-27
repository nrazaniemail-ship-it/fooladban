const test=require('node:test'),assert=require('node:assert/strict'),S=(require('../core/market-science.js'),globalThis.FooladbanScience);
const W=7*864e5,T0=Date.UTC(2024,0,1),R=S.rng(5);
const gauss=()=>{let u=0;for(let i=0;i<12;i++)u+=R();return u-6};
const walk=(n,drift=0,vol=.01,x0=100)=>{let x=x0;return Array.from({length:n},(_,i)=>({t:T0+i*W,v:(x*=Math.exp(drift+vol*gauss()))}))};
const ar=(n,phi)=>{let x=100,d=0;return Array.from({length:n},(_,i)=>({t:T0+i*W,v:(d=phi*d+.004*gauss()+.002,x*=Math.exp(d))}))};
test('clean drops invalid, dedupes by day and removes lone spikes but keeps level shifts',()=>{
 const p=walk(60);const spike=p.map(x=>({...x}));spike[30].v*=3;
 const c=S.clean([...spike,{t:p[5].t+1000,v:p[5].v},{t:0,v:5},{t:T0,v:-1},{t:T0,v:NaN}]);
 assert.equal(c.report.outliers.length,1);assert.equal(c.report.outliers[0],p[30].t);assert.ok(c.report.invalid>=3);assert.ok(c.report.duplicates>=1);
 const shift=p.map((x,i)=>({t:x.t,v:i>=30?x.v*1.5:x.v}));assert.equal(S.clean(shift).report.outliers.length,0)});
test('resample builds a regular weekly grid and forward-fills gaps',()=>{
 const p=walk(20).filter((_,i)=>i!==7&&i!==8);const r=S.resample(p);assert.ok(r.points.length>=19&&r.points.length<=20);
 assert.ok(r.points.every((x,i)=>i===0||x.t-r.points[i-1].t===W));assert.ok(r.filled>=2)});
test('forecast refuses short history and reports back-test',()=>{
 assert.equal(S.forecast(walk(10)).ok,false);const f=S.forecast(walk(120,.004,.005),4);assert.ok(f.ok);assert.ok(f.lo<f.point&&f.point<f.hi);assert.ok(f.backtest.origins>5)});
test('forecast of a strong trend rises',()=>{const f=S.forecast(walk(120,.01,.002),4);assert.ok(f.changePct>0)});
test('direction skill: a random walk is not significantly predictable, a trend is',()=>{
 const rw=S.directionSkill(walk(200,0,.02),4);assert.ok(rw.ok);assert.ok(rw.lo<.62,'random walk CI should not be far above 0.5');
 const tr=S.directionSkill(walk(200,.01,.003),4);assert.ok(tr.ok&&tr.beatsCoin&&tr.hitRate>.8)});
test('anomalies flag a jump',()=>{const p=walk(80);p.slice(40).forEach(x=>x.v*=1.4);const a=S.anomalies(p);assert.ok(a.some(x=>x.t===p[40].t&&x.kind==='jump'))});
test('marketFactor finds the shared factor and leadLag finds the lead',()=>{
 const common=Array.from({length:130},()=>gauss()*.01);let a=100,b=100,c=100,prev=0;
 const A=[],B=[],C=[];common.forEach((f,i)=>{a*=Math.exp(f+.002*gauss());b*=Math.exp(f+.002*gauss());c*=Math.exp(.01*gauss());A.push({t:T0+i*W,v:a});B.push({t:T0+i*W,v:b});C.push({t:T0+i*W,v:c})});
 const m=S.marketFactor({A,B,C});assert.ok(m.ok);assert.ok(Math.abs(m.loadings.A)>Math.abs(m.loadings.C));assert.ok(m.explained>.4);
 const lead=[],lag=[];let x=100,y=100;const e=Array.from({length:130},()=>.01*gauss());e.forEach((r,i)=>{x*=Math.exp(r);y*=Math.exp(i>=4?e[i-4]:0);lead.push({t:T0+i*W,v:x});lag.push({t:T0+i*W,v:y})});
 const l=S.leadLag(lead,lag);assert.ok(l.ok&&l.significant&&l.lag===4&&l.aLeads)});
test('timingBacktest runs and is deterministic',()=>{const p=walk(160,0,.02);const a=S.timingBacktest(p),b=S.timingBacktest(p);assert.deepEqual(a,b);if(a.ok){assert.ok(a.pValue>0&&a.pValue<=1)}});
test('advice refuses without evidence and never invents a recommendation',()=>{
 assert.equal(S.advice(walk(12)).action,'insufficient');
 const r=S.advice(walk(200,0,.03));assert.ok(['insufficient','buy','wait','hold'].includes(r.action));if(r.action!=='insufficient')assert.ok(r.evidence.d.beatsCoin)});
test('advice on a persistent uptrend recommends buying',()=>{const r=S.advice(walk(200,.01,.003));assert.equal(r.action,'buy');assert.ok(r.reasons.length>=2)});
test('csv importer handles quotes, BOM, bad rows and groups series',()=>{
 const csv='\uFEFFDate,Region,Product,Currency,Unit,Price\n2024-01-01,"USA",HRC,USD,ton,"1,000.5"\n2024-01-15,USA,HRC,USD,ton,1010\nbad,USA,HRC,USD,ton,5\n2024-01-01,China,HRC,USD,ton,500\n';
 const r=S.importBenchmarkCsv(csv);assert.ok(r.ok);assert.equal(r.series.length,2);assert.equal(r.badRows.length,1);assert.equal(r.series.find(s=>s.region==='USA').points[0].v,1000.5);
 assert.equal(S.importBenchmarkCsv('a,b\n1,2').ok,false)});
test('marketFactor/leadLag tolerate empty or single-series input',()=>{assert.equal(S.marketFactor({}).ok,false);assert.equal(S.marketFactor({a:walk(30)}).ok,false);assert.equal(S.leadLag([],[]).ok,false)});
