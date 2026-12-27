(function(root){'use strict';
/* Analysis dashboard (Ant Design Pro "analysis" page): KPI cards with sparklines, a rebased price index,
   group share, 7-day movers, volatility radar and source-health bars. Reads the local product store. */
const doc=root.document,UI=root.FooladbanUI,h=UI.h,fa=UI.fa,DAY=864e5;
const host=root.FooladbanLayers?.node('dashboard');if(!host||doc.getElementById('fbkDash'))return;
const pts=p=>(p.history||[]).map(x=>({t:+x.time,v:x.irrPerKg>0?x.irrPerKg:x.price})).filter(x=>x.t>0&&x.v>0).sort((a,b)=>a.t-b.t);
const at=(arr,t)=>{let r=null;for(const x of arr){if(x.t<=t)r=x;else break}return r};
function pctChange(arr,days,now=Date.now()){if(arr.length<2)return null;const last=arr.at(-1),base=at(arr,last.t-days*DAY)||arr[0];return base&&base.t<last.t&&base.v>0?(last.v-base.v)/base.v*100:null}
function vol(arr,days=30){const cut=arr.at(-1)?.t-days*DAY,r=[];for(let i=1;i<arr.length;i++)if(arr[i].t>=cut)r.push(Math.log(arr[i].v/arr[i-1].v));if(r.length<3)return null;const m=r.reduce((a,b)=>a+b,0)/r.length;return Math.sqrt(r.reduce((a,b)=>a+(b-m)**2,0)/(r.length-1))*100}
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function health(p,now){if(p.disabled)return'off';if(p.error)return'error';return now-(p.checkedAt||0)>48*36e5?'stale':'ok'}
function model(range,now=Date.now()){
 const all=(root.FooladbanApp?.products?.()||[]).filter(p=>!p.disabled),withData=all.map(p=>({p,s:pts(p)})).filter(x=>x.s.length>=2);
 const day=withData.map(x=>pctChange(x.s,1)).filter(Number.isFinite),week=withData.map(x=>({name:x.p.name,v:pctChange(x.s,7)})).filter(x=>Number.isFinite(x.v));
 const groups={};for(const x of all)groups[x.group||'سایر']=(groups[x.group||'سایر']||0)+1;
 const gv={};for(const x of withData){const v=vol(x.s);if(v!=null)(gv[x.p.group||'سایر']??=[]).push(v)}
 const hs={};for(const x of all){const k=x.sourceKind||'other',s=health(x,now);(hs[k]??={ok:0,stale:0,error:0})[s]=(hs[k][s]||0)+1}
 const cutoff=range==='all'?0:now-range*DAY;
 const idx=withData.slice().sort((a,b)=>b.s.length-a.s.length).slice(0,5).map(x=>{const arr=x.s.filter(q=>q.t>=cutoff);if(arr.length<2)return{name:x.p.name,data:[]};const b=arr[0].v;return{name:x.p.name,data:arr.map(q=>[q.t,q.v/b*100])}});
 const healthy=all.filter(p=>health(p,now)==='ok').length,events=(root.FooladbanApp?.events?.()||[]).filter(e=>now-(e.time||e.at||0)<DAY).length;
 const spark=withData.length?withData[0].s.slice(-24).map(q=>q.v):[];
 return{all,withData,avgDay:mean(day),avgWeek:mean(week.map(x=>x.v)),movers:week.sort((a,b)=>Math.abs(b.v)-Math.abs(a.v)).slice(0,8),groups,gv,hs,idx,healthPct:all.length?healthy/all.length*100:null,events,spark};
}
const wrap=h('section',{id:'fbkDash','aria-label':'داشبورد تحلیلی'});let range=30,timer=0;
const refreshBtn=host.querySelector('#fbDashboardRefresh');refreshBtn?refreshBtn.after(wrap):host.prepend(wrap);
function render(){
 const m=model(range);wrap.replaceChildren();
 if(!m.all.length){wrap.append(h('div',{class:'fbk-card fbk-empty',text:'هنوز محصولی تعریف نشده است؛ پس از افزودن کالا، شاخص‌ها و نمودارها اینجا نمایش داده می‌شوند.'}));return}
 wrap.append(h('div',{class:'fbk-row c4'},
  UI.statCard({title:'محصولات تحت پایش',value:fa(m.all.length),sub:fa(m.withData.length)+' دارای سابقهٔ قیمت',spark:m.spark}),
  UI.statCard({title:'میانگین تغییر ۲۴ ساعت',value:m.avgDay==null?'—':fa(m.avgDay,2)+'٪',delta:m.avgDay??undefined,sub:'محصولات دارای سابقه'}),
  UI.statCard({title:'میانگین تغییر ۷ روز',value:m.avgWeek==null?'—':fa(m.avgWeek,2)+'٪',delta:m.avgWeek??undefined,sub:m.movers[0]?'بیشترین: '+m.movers[0].name:''}),
  UI.statCard({title:'سلامت منابع',value:m.healthPct==null?'—':fa(m.healthPct)+'٪',sub:fa(m.events)+' هشدار در ۲۴ ساعت',color:m.healthPct<60?'#f07878':'#58c69a'})));
 const seg=UI.segmented([['7','۷ روز'],['30','۳۰ روز'],['90','۹۰ روز'],['all','همه']],String(range),v=>{range=v==='all'?'all':+v;render()},'بازهٔ زمانی');
 wrap.append(h('div',{class:'fbk-row c21'},
  h('div',{class:'fbk-card'},h('h3',null,h('span',{text:'شاخص قیمت (مبنا = ۱۰۰)'}),seg),UI.lineChart({series:m.idx.map(s=>({name:s.name,data:s.data})),xFmt:x=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',{month:'short',day:'numeric'}).format(new Date(x)),yFmt:y=>fa(y,0),empty:'برای این بازه دست‌کم دو قیمت ثبت‌شده لازم است'})),
  h('div',{class:'fbk-card'},h('h3',{text:'سهم گروه‌ها'}),UI.donut({items:Object.entries(m.groups).map(([label,value])=>({label,value})),center:{title:'محصول',value:fa(m.all.length)}}))));
 wrap.append(h('div',{class:'fbk-row c3'},
  h('div',{class:'fbk-card'},h('h3',{text:'بیشترین تغییر ۷ روزه (٪)'}),UI.barChart({categories:m.movers.map(x=>x.name),series:[{name:'تغییر ۷ روزه',data:m.movers.map(x=>+x.v.toFixed(2))}],yFmt:y=>fa(y,1),empty:'داده کافی نیست'})),
  h('div',{class:'fbk-card'},h('h3',{text:'نوسان ۳۰ روزه به تفکیک گروه'}),(()=>{const ax=Object.keys(m.gv),vals=ax.map(k=>mean(m.gv[k])),mx=Math.max(...vals,1e-9);return UI.radarChart({axes:ax,series:[{name:'نوسان',data:vals.map(v=>v/mx*100)}],empty:'برای رادار دست‌کم سه گروه دارای سابقه لازم است'})})()),
  h('div',{class:'fbk-card'},h('h3',{text:'وضعیت منابع به تفکیک نوع'}),(()=>{const ks=Object.keys(m.hs);return UI.barChart({categories:ks,stacked:true,series:[{name:'سالم',color:'#58c69a',data:ks.map(k=>m.hs[k].ok||0)},{name:'کهنه',color:'#d9b66c',data:ks.map(k=>m.hs[k].stale||0)},{name:'خطا',color:'#f07878',data:ks.map(k=>m.hs[k].error||0)}],yFmt:y=>Number.isInteger(y)?fa(y):'',empty:'منبعی وجود ندارد'})})())));
}
const later=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(host.classList.contains('active')||!doc.hidden)render()},300)};
root.addEventListener('fooladban:product-updated',later);root.addEventListener('storage',later);root.addEventListener('fooladban:layer',e=>{if(e.detail?.id==='dashboard')render()});
setInterval(()=>{if(host.classList.contains('active'))render()},30000);
render();root.FooladbanDash={model,pctChange,vol,pts};
})(typeof globalThis!=='undefined'?globalThis:this);
