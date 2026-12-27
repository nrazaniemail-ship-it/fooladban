(function(root){'use strict';
/* "Market science" card: data quality, forecast with back-tested honesty, anomalies, cross-product factor and lead-lag,
   timing back-test and decision support. Uses core/market-science.js. Analysis only, not financial advice. */
const doc=root.document,UI=root.FooladbanUI,S=root.FooladbanScience,D=root.FooladbanDash,h=UI.h,fa=UI.fa;
const host=root.FooladbanLayers?.node('analysis'),App=root.FooladbanApp;
if(!host||!UI||!S||!D||doc.getElementById('fbkScience'))return;
const wrap=h('section',{id:'fbkScience',class:'fbk-card','aria-label':'علم داده بازار'});host.prepend(wrap);
let imported=[],sel='',horizon=4;
const catalog=()=>[...(App.products()||[]).filter(p=>!p.disabled).map(p=>({key:'p:'+p.id,name:p.name,points:D.pts(p)})),...imported.map((s,i)=>({key:'i:'+i,name:`${s.product} · ${s.region||'—'} (فایل)`,points:s.points}))].filter(x=>x.points.length>=2);
const ACTION={buy:['خرید زودتر','green'],wait:['صبر / خرید مرحله‌ای','gold'],hold:['بدون تغییر معنادار',''],insufficient:['پیشنهاد قابل‌اتکا نیست','red']};
const money=v=>fa(Math.round(v));
function render(){
 const cat=catalog();if(!cat.some(x=>x.key===sel))sel=cat[0]?.key||'';
 wrap.replaceChildren(h('h3',null,h('span',{text:'علم داده بازار: پیش‌بینی، ناهنجاری و زمان‌بندی'}),h('span',{class:'fbk-tag',text:'آزمایشی'})),
  h('p',{class:'fbk-sub',text:'هر خروجی با بازآزمایی روی داده‌های گذشته سنجیده می‌شود؛ اگر مدل از حدس تصادفی بهتر نباشد، پیشنهادی ارائه نمی‌شود.'}));
 const imp=h('input',{type:'file',accept:'.csv,text/csv',hidden:true,onchange:async e=>{const f=e.target.files[0];if(!f)return;const r=S.importBenchmarkCsv(await f.text());
   if(!r.ok){UI.banner?.(r.reason);wrap.append(h('div',{class:'fbk-banner',role:'alert',text:r.reason}));return}
   imported=r.series.filter(s=>s.points.length>=2);render();wrap.prepend(h('div',{class:'fbk-banner',role:'status',text:`${fa(imported.length)} سری از فایل خوانده شد${r.badRows.length?`؛ ${fa(r.badRows.length)} ردیف نامعتبر نادیده گرفته شد`:''}.`}))}});
 const picker=h('select',{class:'fbk-in',style:{width:'auto',minWidth:'180px'},'aria-label':'سری قیمت',onchange:e=>{sel=e.target.value;render()}},cat.map(x=>h('option',{value:x.key,selected:x.key===sel,text:x.name})));
 const hz=h('select',{class:'fbk-in',style:{width:'auto'},'aria-label':'افق پیش‌بینی',onchange:e=>{horizon=+e.target.value;render()}},[2,4,8].map(n=>h('option',{value:n,selected:n===horizon,text:fa(n)+' هفته'})));
 wrap.append(h('div',{style:{display:'flex',gap:'8px',flexWrap:'wrap',margin:'8px 0 14px'}},picker,hz,h('button',{type:'button',class:'fbk-btn',text:'⬆ ورود CSV (Date,Region,Product,Currency,Unit,Price)',onclick:()=>imp.click()}),imp));
 const cur=cat.find(x=>x.key===sel);if(!cur){wrap.append(h('div',{class:'fbk-empty',text:'برای تحلیل، دست‌کم یک سری با دو نقطهٔ قیمت لازم است.'}));return}
 const c=S.clean(cur.points),w=S.resample(c.points).points,adv=S.advice(cur.points,{h:horizon}),f=adv.evidence?.f||S.forecast(w,horizon);
 const a=ACTION[adv.action];
 wrap.append(h('div',{class:'fbk-row c2'},
  h('div',null,h('div',{style:{display:'flex',gap:'8px',alignItems:'center',margin:'0 0 8px'}},h('b',{text:'تصمیم‌یار'}),UI.tag(a[0],a[1])),h('p',{text:adv.text}),h('ul',{class:'fbk-list'},adv.reasons.map(r=>h('li',{text:r})))),
  UI.descriptions([['نقطهٔ خام',fa(c.report.input)],['حذف‌شده نامعتبر/تکراری',fa(c.report.invalid+c.report.duplicates)],['نقاط پرت حذف‌شده',fa(c.report.outliers.length)],['هفته‌های پس از یکنواخت‌سازی',fa(w.length)]])));
 const hist=w.slice(-60).map(p=>[p.t,p.v]),series=[{name:'قیمت هفتگی',data:hist}];
 if(f?.ok&&hist.length){const t=hist.at(-1)[0],t2=t+horizon*6048e5;series.push({name:'پیش‌بینی',data:[[t,hist.at(-1)[1]],[t2,f.point]]},{name:'کران بالا (۹۰٪)',data:[[t,hist.at(-1)[1]],[t2,f.hi]]},{name:'کران پایین (۹۰٪)',data:[[t,hist.at(-1)[1]],[t2,f.lo]]})}
 wrap.append(UI.lineChart({series,xFmt:x=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'short',day:'numeric'}).format(new Date(x)),yFmt:y=>money(y),empty:'داده برای نمودار کافی نیست'}));
 if(f?.ok)wrap.append(UI.descriptions([['مدل برگزیده',f.model],['خطای مطلق میانگین (لگاریتمی)',fa(f.backtest.mae[f.model],4)],['روش ساده (ناپیوسته)',fa(f.backtest.naiveMae,4)],['از روش ساده بهتر؟',f.backtest.beatsNaive?'بله':'خیر']]));
 else if(f)wrap.append(h('div',{class:'fbk-banner',role:'status',text:f.reason+(f.need?` (${fa(f.have)} از ${fa(f.need)} هفته)`:'')}));
 const an=S.anomalies(w).slice(-6);
 wrap.append(h('h4',{text:'ناهنجاری‌های قیمتی (z مقاوم)'}),an.length?UI.descriptions(an.map(x=>[UI.fmtDate(x.t),`${x.kind==='jump'?'جهش':'افت'} ${fa(x.returnPct,1)}٪`])):h('div',{class:'fbk-empty',text:'ناهنجاری معناداری یافت نشد.'}));
 const map=Object.fromEntries(cat.filter(x=>x.points.length>=20).slice(0,8).map(x=>[x.name,x.points])),mf=S.marketFactor(map);
 wrap.append(h('h4',{text:'عامل مشترک بازار (PCA) و رابطهٔ پیشرو–پیرو'}));
 if(mf.ok){wrap.append(h('p',{text:`عامل اول ${fa(mf.explained*100,0)}٪ از تغییرات هفتگی را توضیح می‌دهد (${fa(mf.weeks)} هفته).`}),UI.barChart({categories:Object.keys(mf.loadings),series:[{name:'بار عامل',data:Object.values(mf.loadings).map(v=>+v.toFixed(2))}],yFmt:y=>fa(y,1)}));
  const names=Object.keys(map);if(names.length>=2){const best=[];for(let i=0;i<names.length;i++)for(let j=0;j<names.length;j++)if(i!==j){const l=S.leadLag(map[names[i]],map[names[j]]);if(l.ok&&l.significant&&l.lag>0)best.push({a:names[i],b:names[j],l})}
   best.sort((x,y)=>Math.abs(y.l.r)-Math.abs(x.l.r));wrap.append(best.length?UI.descriptions(best.slice(0,4).map(x=>[`${x.a} → ${x.b}`,`${fa(x.l.lag)} هفته جلوتر، r=${fa(x.l.r,2)}`])):h('div',{class:'fbk-empty',text:'رابطهٔ پیشرو–پیرو معناداری یافت نشد.'}))}}
 else wrap.append(h('div',{class:'fbk-empty',text:mf.reason}));
 wrap.append(h('p',{class:'fbk-sub',text:'یادداشت روش: آزمون معناداری با بوت‌استرپ بلوکی و مقایسه با زمان‌بندی تصادفی انجام می‌شود. در شبیه‌سازی گام تصادفی، حدود ۱۴٪ سری‌ها هنوز پیشنهاد می‌گیرند؛ خروجی را راهنما بدانید نه توصیهٔ مالی.'}));
}
const later=(()=>{let t=0;return()=>{clearTimeout(t);t=setTimeout(()=>{if(host.classList.contains('active'))render()},300)}})();
root.addEventListener('fooladban:product-updated',later);root.addEventListener('fooladban:layer',e=>{if(e.detail?.id==='analysis')render()});
render();
})(typeof globalThis!=='undefined'?globalThis:this);
