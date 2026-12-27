(function(root,factory){root.FooladbanScience=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';
/* Market-science toolkit: data engineering, time-series forecasting, market intelligence and decision support.
   Pure functions, no DOM, no network. Series are arrays of {t:ms, v:number}.
   Method ideas (independently re-implemented, no third-party code or data bundled):
   - hyunwoomoon1990/steel-scrap-price-prediction (MIT): direction forecasting evaluated at fixed horizons with
     moving-block bootstrap significance and a random-timing control for decision simulations.
   - triciabeaudreau/steel-price-history-analysis: biweekly benchmark price tables, cross-market spreads, scrap as leading indicator.
   - YingXu-swim/TimeSeries_steelPrice_Prediction: PCA of steel series, robust anomaly detection, seasonal/ARIMA-style forecasting. */
const DAY=864e5,WEEK=7*DAY;
const sum=a=>a.reduce((x,y)=>x+y,0),mean=a=>a.length?sum(a)/a.length:NaN;
const median=a=>{if(!a.length)return NaN;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const std=a=>{if(a.length<2)return NaN;const m=mean(a);return Math.sqrt(sum(a.map(x=>(x-m)**2))/(a.length-1))};
function rng(seed=12345){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}

/* ---------- Data engineering ---------- */
function clean(points,{madK=6}={}){
 const rep={input:(points||[]).length,invalid:0,duplicates:0,outliers:[],kept:0};
 let p=(points||[]).filter(x=>x&&Number.isFinite(+x.t)&&Number.isFinite(+x.v)&&+x.v>0&&+x.t>0?true:(rep.invalid++,false)).map(x=>({t:+x.t,v:+x.v})).sort((a,b)=>a.t-b.t);
 const byDay=new Map();for(const x of p){const k=Math.floor(x.t/DAY);if(byDay.has(k))rep.duplicates++;byDay.set(k,x)}p=[...byDay.values()];
 if(p.length>=8){const r=[];for(let i=1;i<p.length;i++)r.push(Math.log(p[i].v/p[i-1].v));const m=median(r),mad=median(r.map(x=>Math.abs(x-m)))*1.4826||1e-9;
  p.forEach((x,i)=>{if(i>0&&Math.abs(Math.log(x.v/p[i-1].v)-m)/mad>madK)x.outlier=true});
  // a lone spike that returns to level is an outlier; a level shift is not
  for(let i=1;i<p.length-1;i++)if(p[i].outlier&&p[i+1].outlier&&Math.abs(Math.log(p[i+1].v/p[i-1].v))<Math.abs(Math.log(p[i].v/p[i-1].v))/2)rep.outliers.push(p[i].t);
  else if(p[i].outlier&&!p[i+1]?.outlier){p[i].outlier=false}
  const bad=new Set(rep.outliers);p=p.filter(x=>!bad.has(x.t));p.forEach(x=>delete x.outlier)}
 rep.kept=p.length;return{points:p,report:rep}}
function resample(points,step=WEEK){
 if(points.length<2)return{points:points.slice(),filled:0};
 const t0=Math.ceil(points[0].t/step)*step,out=[];let j=0,filled=0;
 for(let t=t0;t<=points.at(-1).t;t+=step){while(j+1<points.length&&points[j+1].t<=t)j++;const lag=t-points[j].t;if(lag>0)filled++;out.push({t,v:points[j].v,filled:lag>0&&lag>=step})}
 return{points:out,filled}}
const logRet=p=>{const r=[];for(let i=1;i<p.length;i++)r.push(Math.log(p[i].v/p[i-1].v));return r};

/* ---------- Time series: forecasting ---------- */
function ols(X,y){ // normal equations, small k
 const k=X[0].length,A=Array.from({length:k},()=>Array(k+1).fill(0));
 for(let i=0;i<X.length;i++)for(let a=0;a<k;a++){for(let b=0;b<k;b++)A[a][b]+=X[i][a]*X[i][b];A[a][k]+=X[i][a]*y[i]}
 for(let c=0;c<k;c++){let m=c;for(let r=c+1;r<k;r++)if(Math.abs(A[r][c])>Math.abs(A[m][c]))m=r;[A[c],A[m]]=[A[m],A[c]];if(Math.abs(A[c][c])<1e-12)return null;
  for(let r=0;r<k;r++)if(r!==c){const f=A[r][c]/A[c][c];for(let q=c;q<=k;q++)A[r][q]-=f*A[c][q]}}
 return A.map((row,i)=>row[k]/row[i])}
const MODELS={
 naive:(y,h)=>y.at(-1),
 drift:(y,h)=>y.at(-1)+h*(y.at(-1)-y[0])/(y.length-1),
 ar1:(y,h)=>{const d=y.slice(1).map((v,i)=>v-y[i]);if(d.length<6)return y.at(-1);const b=ols(d.slice(0,-1).map(x=>[1,x]),d.slice(1));if(!b)return y.at(-1);
  let last=d.at(-1),acc=y.at(-1);const phi=Math.max(-.95,Math.min(.95,b[1]));for(let i=0;i<h;i++){last=b[0]+phi*last;acc+=last}return acc},
 holt:(y,h)=>{let best=null;for(const a of[.2,.5,.8])for(const be of[.05,.2])for(const phi of[.85,.95]){
   let l=y[0],b=y[1]-y[0],sse=0;for(let i=1;i<y.length;i++){const f=l+phi*b;sse+=(y[i]-f)**2;const nl=a*y[i]+(1-a)*f;b=be*(nl-l)+(1-be)*phi*b;l=nl}
   if(!best||sse<best.sse)best={sse,l,b,phi}}
  let damp=0,p=1;for(let i=1;i<=h;i++){p*=best.phi;damp+=p}return best.l+damp*best.b}};
function forecast(points,h=4,{minTrain=16,origins=24}={}){
 const y=points.map(p=>Math.log(p.v)),n=y.length;
 if(n<minTrain+h+4)return{ok:false,reason:'سابقهٔ قیمت برای پیش‌بینی کافی نیست',need:minTrain+h+4,have:n};
 const first=Math.max(minTrain,n-h-origins),errs={};
 for(const [name,f] of Object.entries(MODELS)){errs[name]=[];for(let o=first;o<=n-h;o++){const pred=f(y.slice(0,o),h);errs[name].push(y[o-1+h]-pred)}}
 const mae=e=>mean(e.map(Math.abs)),score=Object.fromEntries(Object.keys(MODELS).map(k=>[k,mae(errs[k])]));
 const best=Object.keys(score).sort((a,b)=>score[a]-score[b])[0],sd=std(errs[best])||score[best]||0.01,pt=MODELS[best](y,h),z=1.645;
 const bias=mean(errs[best]);
 return{ok:true,model:best,h,point:Math.exp(pt),lo:Math.exp(pt-z*Math.hypot(sd,bias)),hi:Math.exp(pt+z*Math.hypot(sd,bias)),last:points.at(-1).v,changePct:(Math.exp(pt)/points.at(-1).v-1)*100,
  backtest:{origins:errs[best].length,mae:score,naiveMae:score.naive,beatsNaive:score[best]<score.naive*0.98}}}

/* Direction skill: does the model call up/down better than a coin flip? Moving-block bootstrap for the CI. */
function directionSkill(points,h=4,{origins=40,minTrain=16,block=4,boots=1000,seed=7}={}){
 const y=points.map(p=>Math.log(p.v)),n=y.length,hits=[];
 if(n<minTrain+h+8)return{ok:false,reason:'داده کافی نیست',have:n};
 for(let o=Math.max(minTrain,n-h-origins);o<=n-h;o++){const tr=y.slice(0,o),act=y[o-1+h]-tr.at(-1);if(act===0)continue;
  const sig=[MODELS.drift,MODELS.ar1,MODELS.holt].map(f=>f(tr,h)-tr.at(-1)),vote=sig.filter(s=>s>0).length>=2?1:-1;hits.push(vote===Math.sign(act)?1:0)}
 const m=hits.length;if(m<12)return{ok:false,reason:'نمونهٔ ارزیابی کم است',have:m};
 const R=rng(seed),rate=mean(hits),bs=[];
 for(let b=0;b<boots;b++){const s=[];while(s.length<m){const st=Math.floor(R()*m);for(let k=0;k<block&&s.length<m;k++)s.push(hits[(st+k)%m])}bs.push(mean(s))}
 bs.sort((a,b)=>a-b);const lo=bs[Math.floor(boots*.05)],hi=bs[Math.floor(boots*.95)];
 return{ok:true,h,n:m,hitRate:rate,lo,hi,beatsCoin:lo>0.5,pValue:bs.filter(x=>x<=.5).length/boots}}

/* ---------- Market intelligence ---------- */
function anomalies(points,{z=3.5}={}){
 const r=logRet(points);if(r.length<10)return[];const m=median(r),mad=median(r.map(x=>Math.abs(x-m)))*1.4826||1e-9,out=[];
 r.forEach((x,i)=>{const s=(x-m)/mad;if(Math.abs(s)>=z)out.push({t:points[i+1].t,v:points[i+1].v,returnPct:(Math.exp(x)-1)*100,z:s,kind:s>0?'jump':'drop'})});return out}
function alignWeekly(map){
 const names=Object.keys(map);if(names.length<2)return null;const rs=names.map(k=>resample(map[k]).points);if(rs.some(r=>r.length<2))return null;
 const lo=Math.max(...rs.map(r=>r[0].t)),hi=Math.min(...rs.map(r=>r.at(-1).t));if(hi-lo<8*WEEK)return null;
 return{names,times:rs[0].filter(x=>x.t>=lo&&x.t<=hi).map(x=>x.t),series:rs.map(r=>r.filter(x=>x.t>=lo&&x.t<=hi))}}
function marketFactor(map){
 const al=alignWeekly(map);if(!al||al.names.length<2)return{ok:false,reason:'دست‌کم دو سری هم‌پوشان به‌مدت ۸ هفته لازم است'};
 const R=al.series.map(s=>logRet(s)),T=R[0].length,k=R.length;
 const Z=R.map(r=>{const m=mean(r),s=std(r)||1e-9;return r.map(x=>(x-m)/s)});
 const C=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>sum(Z[i].map((x,t)=>x*Z[j][t]))/(T-1)));
 let v=Array(k).fill(1/Math.sqrt(k)),lam=0;for(let it=0;it<200;it++){const w=C.map(row=>sum(row.map((c,j)=>c*v[j]))),nrm=Math.hypot(...w)||1;const nv=w.map(x=>x/nrm);lam=nrm;if(Math.hypot(...nv.map((x,i)=>x-v[i]))<1e-10){v=nv;break}v=nv}
 if(sum(v)<0)v=v.map(x=>-x);
 return{ok:true,weeks:T,explained:lam/k,loadings:Object.fromEntries(al.names.map((nm,i)=>[nm,v[i]])),
  factor:al.times.slice(1).map((t,i)=>({t,v:sum(v.map((l,j)=>l*Z[j][i]))})),
  outliers:al.names.filter((nm,i)=>Math.abs(v[i])<0.25).map(nm=>nm)}}
function leadLag(a,b,{maxLag=8}={}){
 const al=alignWeekly({a,b});if(!al)return{ok:false,reason:'هم‌پوشانی کافی نیست'};
 const x=logRet(al.series[0]),y=logRet(al.series[1]),corr=(p,q)=>{const mp=mean(p),mq=mean(q);let sxy=0,sxx=0,syy=0;for(let i=0;i<p.length;i++){sxy+=(p[i]-mp)*(q[i]-mq);sxx+=(p[i]-mp)**2;syy+=(q[i]-mq)**2}return sxy/Math.sqrt(sxx*syy||1e-18)};
 const res=[];for(let L=-maxLag;L<=maxLag;L++){const p=[],q=[];for(let i=0;i<x.length;i++){const j=i+L;if(j>=0&&j<y.length){p.push(x[i]);q.push(y[j])}}if(p.length>=12)res.push({lag:L,r:corr(p,q),n:p.length})}
 if(!res.length)return{ok:false,reason:'نمونه کم است'};
 const best=res.reduce((m,c)=>Math.abs(c.r)>Math.abs(m.r)?c:m),thr=2/Math.sqrt(best.n);
 return{ok:true,lag:best.lag,r:best.r,threshold:thr,significant:Math.abs(best.r)>thr,aLeads:best.lag>0,table:res}}
function spreadStats(a,b){
 const al=alignWeekly({a,b});if(!al)return{ok:false};const s=al.series[0].map((p,i)=>({t:p.t,v:p.v/al.series[1][i].v})),v=s.map(x=>x.v),m=mean(v),sd=std(v);
 return{ok:true,series:s,mean:m,sd,last:v.at(-1),z:sd?(v.at(-1)-m)/sd:0}}

/* ---------- Optimisation / decision support ---------- */
function timingBacktest(points,{h=4,win=12,zBuy=-1,sims=2000,seed=11}={}){
 const n=points.length;if(n<win+h+20)return{ok:false,reason:'سابقه برای بازآزمایی کافی نیست'};
 const v=points.map(p=>p.v),fwd=[],sig=[];
 for(let i=win;i+h<n;i++){const w=v.slice(i-win,i),z=(v[i]-mean(w))/(std(w)||1e-9);fwd.push(v[i+h]/v[i]-1);if(z<=zBuy)sig.push(fwd.length-1)}
 if(sig.length<5)return{ok:false,reason:'سیگنال خرید کافی ایجاد نشد',signals:sig.length};
 const obs=mean(sig.map(i=>fwd[i])),R=rng(seed);let ge=0;
 for(let s=0;s<sims;s++){let t=0;for(let k=0;k<sig.length;k++)t+=fwd[Math.floor(R()*fwd.length)];if(t/sig.length>=obs)ge++}
 return{ok:true,h,signals:sig.length,avgForwardPct:obs*100,baselinePct:mean(fwd)*100,pValue:(ge+1)/(sims+1),beatsRandom:(ge+1)/(sims+1)<.1&&obs>mean(fwd)}}
function advice(points,{h=4}={}){
 const c=clean(points).points,w=resample(c).points;
 if(w.length<30)return{action:'insufficient',text:'داده برای پیشنهاد قابل‌اتکا کافی نیست (دست‌کم ۳۰ هفته سابقه لازم است).',reasons:[`${w.length} هفته در دسترس`],evidence:{}};
 const f=forecast(w,h),d=directionSkill(w,h),t=timingBacktest(w,{h}),rs=[];
 const skilled=d.ok&&d.beatsCoin&&d.hitRate>=0.62&&d.n>=25&&f.ok&&f.backtest.beatsNaive;
 if(f.ok)rs.push(`پیش‌بینی ${h} هفتهٔ آینده: ${f.changePct>=0?'+':''}${f.changePct.toFixed(1)}٪ (مدل ${f.model}، بازهٔ ۹۰٪: ${Math.round(f.lo)}–${Math.round(f.hi)})`);
 if(d.ok)rs.push(`نرخ تشخیص جهت در بازآزمایی: ${(d.hitRate*100).toFixed(0)}٪ (بازهٔ ${(d.lo*100).toFixed(0)}–${(d.hi*100).toFixed(0)}٪)`);
 if(t.ok)rs.push(`سیگنال خرید در افت قیمتی: میانگین بازدهٔ ${h} هفته ${t.avgForwardPct.toFixed(1)}٪ در برابر ${t.baselinePct.toFixed(1)}٪ پایه (p=${t.pValue.toFixed(2)})`);
 if(!skilled)return{action:'insufficient',text:'مدل‌ها در بازآزمایی از حدس تصادفی/روش ساده بهتر نبودند؛ پیشنهاد خرید یا فروش ارائه نمی‌شود.',reasons:rs,evidence:{f,d,t}};
 const up=f.changePct>1.5,down=f.changePct<-1.5;
 const action=up?'buy':down?'wait':'hold';
 const text=up?'روند پیش‌بینی‌شده صعودی و مدل در بازآزمایی معتبر است؛ خرید زودتر مناسب‌تر است.':down?'روند پیش‌بینی‌شده نزولی است؛ خرید را به تعویق بیندازید یا مرحله‌ای انجام دهید.':'تغییر معناداری پیش‌بینی نمی‌شود؛ خرید بر پایهٔ نیاز عملیاتی انجام شود.';
 return{action,text:text+' این خروجی توصیهٔ مالی نیست.',reasons:rs,evidence:{f,d,t}}}

/* ---------- Import: benchmark-style CSV (Date,Region,Product,Currency,Unit,Price) ---------- */
function parseCsv(text){const rows=[];let cur=[],f='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'&&text[i+1]==='"'){f+='"';i++}else if(c==='"')q=false;else f+=c}else if(c==='"')q=true;else if(c===','){cur.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;cur.push(f);f='';if(cur.some(x=>x!==''))rows.push(cur);cur=[]}else f+=c}cur.push(f);if(cur.some(x=>x!==''))rows.push(cur);return rows}
function importBenchmarkCsv(text){
 const rows=parseCsv(String(text||'').replace(/^\uFEFF/,''));if(rows.length<2)return{ok:false,reason:'فایل خالی است'};
 const head=rows[0].map(x=>x.trim().toLowerCase()),ix=k=>head.indexOf(k);
 const need=['date','price'],miss=need.filter(k=>ix(k)<0);if(miss.length)return{ok:false,reason:'ستون‌های لازم یافت نشد: '+miss.join(', ')};
 const groups=new Map(),bad=[];
 rows.slice(1).forEach((r,i)=>{const t=Date.parse(r[ix('date')]),v=parseFloat(String(r[ix('price')]).replace(/[,\s$]/g,''));
  if(!Number.isFinite(t)||!(v>0)){bad.push(i+2);return}
  const key=[r[ix('region')]||'',r[ix('product')]||'سری',r[ix('currency')]||'',r[ix('unit')]||''].map(x=>String(x).trim());
  const k=key.join('|');if(!groups.has(k))groups.set(k,{region:key[0],product:key[1],currency:key[2],unit:key[3],points:[]});groups.get(k).points.push({t,v})});
 const series=[...groups.values()].map(g=>{const c=clean(g.points);return{...g,points:c.points,report:c.report}});
 return{ok:series.length>0,series,badRows:bad,reason:series.length?'':'هیچ ردیف معتبری یافت نشد'}}

return{clean,resample,logRet,forecast,directionSkill,anomalies,marketFactor,leadLag,spreadStats,timingBacktest,advice,parseCsv,importBenchmarkCsv,MODELS,rng,_:{mean,median,std,ols}}});
