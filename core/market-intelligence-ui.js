(function(root,factory){root.FooladbanMarketIntelligenceUI=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';
const ACTIONS={
 buy:{label:'فرصت خرید',tone:'buy'},sell:{label:'فرصت فروش',tone:'sell'},hold:{label:'نگهداری / انتظار',tone:'hold'},
 buy_now:{label:'زمان مناسب تأمین',tone:'buy'},wait:{label:'تعویق خرید',tone:'hold'},plan:{label:'برنامه‌ریزی تأمین',tone:'hold'},
 defer_sale:{label:'تعویق فروش',tone:'hold'},sell_now:{label:'زمان مناسب فروش',tone:'sell'},hold_quote:{label:'حفظ قیمت پیشنهادی',tone:'hold'},
 insufficient:{label:'عدم پیشنهاد',tone:'none'}
};
function toInstrument(product,now,domain,fxRates){
 const history=(Array.isArray(product?.history)?product.history:[]).filter(x=>x&&Number.isFinite(Number(x.time))&&Number(x.time)>0)
 .map(x=>{
  let normalized=Number(x.irrPerKg);
  if(!(normalized>0)&&domain?.normalizePrice){const n=domain.normalizePrice({price:x.price,currency:product.currency,measureUnit:product.measureUnit,unit:product.unit},fxRates||{});if(n?.ok)normalized=n.irrPerKg}
  return{normalizedPrice:normalized,observedAt:Number(x.time),fetchedAt:Number(product.lastSuccessAt||product.checkedAt||x.time),sourceQuality:.5,sourceId:product.sourceRef||product.sourceKind||'local'};
 }).filter(x=>x.normalizedPrice>0);
 return{instrument:{id:product.id,name:product.name,productKey:product.productKey||''},observations:history,drivers:[],events:[]};
}
function build(instruments,profile,now){return instruments.map(x=>({instrumentId:x.instrument?.id||null,name:x.instrument?.name||'کالای بدون نام',productKey:x.instrument?.productKey||'',result:globalThis.FooladbanMarketIntelligence.evaluateInstrument({...x,profile,now})})).sort((a,b)=>{const rank=x=>x.result.action==='insufficient'?-1:Math.abs(x.result.score||0)*x.result.confidence;return rank(b)-rank(a)})}
function init(){
 const root=globalThis,engine=root.FooladbanMarketIntelligence,layers=root.FooladbanLayers;
 if(!engine||!layers?.node)return false;
 const host=layers.node('dashboard');if(!host||host.querySelector('#fbOpportunityRadar'))return false;
 const style=document.createElement('style');style.textContent=`
 #fbOpportunityRadar{margin:0 0 16px;padding:15px;border:1px solid var(--line);border-radius:16px;background:linear-gradient(145deg,var(--panel),var(--panel2));}
 #fbOpportunityRadar .fb-radar-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
 #fbOpportunityRadar h2{margin:0;font-size:1.02rem}
 #fbOpportunityRadar .fb-radar-sub{margin:5px 0 0;color:var(--muted);font-size:.73rem;line-height:1.8}
 #fbOpportunityRadar .fb-radar-controls{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
 #fbOpportunityRadar select{width:auto;min-width:130px;padding:8px;font-size:.75rem}
 #fbOpportunityRadar .fb-radar-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:13px 0}
 #fbOpportunityRadar .fb-radar-metric{padding:9px;border:1px solid var(--line);border-radius:10px;background:var(--panel2)}
 #fbOpportunityRadar .fb-radar-metric small{display:block;color:var(--muted);font-size:.67rem}
 #fbOpportunityRadar .fb-radar-metric b{display:block;font-size:1.05rem;margin-top:3px}
 #fbOpportunityRadar .fb-radar-list{display:grid;gap:8px}
 #fbOpportunityRadar .fb-radar-card{padding:11px;border:1px solid var(--line);border-radius:11px;background:var(--panel2)}
 #fbOpportunityRadar .fb-radar-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:9px}
 #fbOpportunityRadar .fb-radar-card h3{margin:0;font-size:.84rem;line-height:1.7}
 #fbOpportunityRadar .fb-radar-status{font-size:.68rem;font-weight:800;border-radius:20px;padding:4px 8px;white-space:nowrap;border:1px solid var(--line)}
 #fbOpportunityRadar .fb-radar-status.buy{color:var(--green);border-color:color-mix(in srgb,var(--green) 42%,var(--line))}
 #fbOpportunityRadar .fb-radar-status.sell{color:var(--red);border-color:color-mix(in srgb,var(--red) 42%,var(--line))}
 #fbOpportunityRadar .fb-radar-status.hold,#fbOpportunityRadar .fb-radar-status.none{color:var(--muted)}
 #fbOpportunityRadar .fb-radar-meta{display:flex;gap:12px;flex-wrap:wrap;margin-top:7px;color:var(--muted);font-size:.69rem}
 #fbOpportunityRadar .fb-radar-reason{font-size:.72rem;line-height:1.8;margin:7px 0 0;color:var(--text)}
 #fbOpportunityRadar .fb-radar-warning{margin-top:11px;padding:10px;border:1px solid color-mix(in srgb,var(--gold) 38%,var(--line));border-radius:10px;background:#fbf6ed;color:var(--text);font-size:.72rem;line-height:1.9}
 #fbOpportunityRadar .fb-radar-foot{margin-top:10px;color:var(--muted);font-size:.66rem;line-height:1.8}
 @media(max-width:440px){#fbOpportunityRadar{padding:11px}#fbOpportunityRadar .fb-radar-counts{gap:5px}#fbOpportunityRadar .fb-radar-metric{padding:7px}}
 `;document.head.append(style);
 const panel=document.createElement('section');panel.id='fbOpportunityRadar';panel.setAttribute('aria-labelledby','fbOpportunityRadarTitle');
 const header=document.createElement('div');header.className='fb-radar-head';
 const title=document.createElement('div'),h=document.createElement('h2'),sub=document.createElement('p');h.id='fbOpportunityRadarTitle';h.textContent='رادار هوشمند فرصت‌های بازار';sub.className='fb-radar-sub';sub.textContent='اولویت: کشف فرصت خرید و فروش؛ تحلیل تأمین و فروش صنعتی نیز از همین موتور پشتیبانی می‌شود.';title.append(h,sub);
 const controls=document.createElement('div');controls.className='fb-radar-controls';
 const profile=document.createElement('select');profile.setAttribute('aria-label','پروفایل تحلیل');[['trader','معامله‌گری'],['procurement','تأمین صنعتی'],['industrial_sales','فروش صنعتی']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;profile.append(o)});
 const recalc=document.createElement('button');recalc.type='button';recalc.className='btn';recalc.textContent='محاسبه مجدد';controls.append(profile,recalc);header.append(title,controls);
 const counts=document.createElement('div');counts.className='fb-radar-counts';
 const list=document.createElement('div');list.className='fb-radar-list';
 const warning=document.createElement('div');warning.className='fb-radar-warning';
 const foot=document.createElement('div');foot.className='fb-radar-foot';panel.append(header,counts,list,warning,foot);
 const refreshButton=host.querySelector('#fbDashboardRefresh');if(refreshButton)refreshButton.after(panel);else host.prepend(panel);
 function metric(label,value){const d=document.createElement('div');d.className='fb-radar-metric';const s=document.createElement('small'),b=document.createElement('b');s.textContent=label;b.textContent=String(value);d.append(s,b);return d}
 function render(){
  const now=Date.now(),app=root.FooladbanApp,products=app?.products?.()||[];
  const enabled=products.filter(p=>!p.disabled),inputs=enabled.map(p=>({p,input:toInstrument(p,now,root.FooladbanDomain,(()=>{try{return JSON.parse(localStorage.getItem('fooladban.v1')||'{}').settings?.fxRates||{}}catch{return{}}})())}));
  const ranked=build(inputs.map(x=>({...x.input,instrument:{...x.input.instrument,name:x.p.name}})),profile.value,now);
  const byId=new Map(inputs.map(x=>[x.p.id,x.p])),valid=ranked.filter(x=>x.result.action!=='insufficient'),buys=ranked.filter(x=>['buy','buy_now','defer_sale'].includes(x.result.action)),sells=ranked.filter(x=>['sell','sell_now','wait'].includes(x.result.action)),signals=ranked.filter(x=>x.result.action==='insufficient');
  counts.replaceChildren(metric('کالاهای پایش‌شده',enabled.length),metric('فرصت‌های قابل ارزیابی',valid.length),metric('بدون سیگنال معتبر',signals.length));
  list.replaceChildren();
  if(!ranked.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='هنوز کالایی برای تحلیل ثبت نشده است. ابتدا محصولات و منابع قیمت را در سبد محصولات تعریف کنید.';list.append(empty)}
  ranked.forEach(item=>{
   const p=byId.get(item.instrumentId),r=item.result,a=ACTIONS[r.action]||ACTIONS.insufficient,card=document.createElement('article');card.className='fb-radar-card';
   const head=document.createElement('div');head.className='fb-radar-card-head';const name=document.createElement('h3');name.textContent=item.name;
   const status=document.createElement('span');status.className='fb-radar-status '+a.tone;status.textContent=a.label;head.append(name,status);
   const meta=document.createElement('div');meta.className='fb-radar-meta';
   const latest=p?.history?.filter(x=>Number(x.irrPerKg)>0).at(-1),price=document.createElement('span');price.textContent=latest?'آخرین قیمت نرمال‌شده: '+Number(latest.irrPerKg).toLocaleString('fa-IR',{maximumFractionDigits:0})+' ریال/کیلوگرم':'قیمت نرمال‌شده: موجود نیست';meta.append(price);
   const hist=document.createElement('span');hist.textContent='مشاهدات معتبر: '+r.quality.observations.toLocaleString('fa-IR');meta.append(hist);
   if(r.score!==null){const confidence=document.createElement('span');confidence.textContent='اطمینان آزمایشی مدل: '+Math.round(r.confidence*100).toLocaleString('fa-IR')+'٪';meta.append(confidence)}
   const reason=document.createElement('p');reason.className='fb-radar-reason';reason.textContent=r.reasons[0]||'شواهد کافی برای نتیجه‌گیری وجود ندارد.';
   card.append(head,meta,reason);if(r.reasons.length>1){const extra=document.createElement('p');extra.className='fb-radar-reason';extra.textContent=r.reasons.slice(1).join(' ');card.append(extra)}list.append(card);
  });
  const missingDrivers=ranked.some(x=>x.result.reasons.some(y=>y.includes('محرک‌های بیرونی'))),missingEvents=ranked.some(x=>x.result.reasons.some(y=>y.includes('رخداد تأییدشده')));
  warning.textContent=enabled.length?(buys.length||sells.length?'سیگنال‌های زیر فقط تصمیم‌یار هستند؛ پیش از معامله، نقدشوندگی، هزینه حمل، مالیات، حجم قابل معامله و شرایط تحویل را بررسی کنید.':'در حال حاضر سیگنال خرید/فروش قابل اتکا صادر نمی‌شود. موتور عمداً در نبود داده کافی از پیشنهاد معامله خودداری می‌کند. '+(missingDrivers?'داده‌های بنیادی مستقل شامل عرضه‌وتقاضا، مواد اولیه، انرژی، ارز و حمل هنوز به موتور متصل نشده‌اند. ':'')+(missingEvents?'رخدادهای تأییدشده زنجیره تأمین و سیاست‌گذاری نیز هنوز به موتور متصل نشده‌اند.':'')):'برای آغاز رادار، حداقل یک محصول با تاریخچه قیمت ثبت کنید.';
  foot.textContent='زمان محاسبه: '+new Date(now).toLocaleString('fa-IR')+' · داده‌های قیمت از سوابق ثبت‌شده برنامه خوانده می‌شوند. این نسخه هنوز خوراک بنیادی زنده، خبر/رخداد تأییدشده یا مدل پیش‌بینی اعتبارسنجی‌شده را ادعا نمی‌کند.';
 }
 profile.addEventListener('change',render);recalc.addEventListener('click',render);
 root.addEventListener('fooladban:product-updated',render);root.addEventListener('fooladban:refresh-complete',render);
 window.addEventListener('fooladban:product-updated',render);window.addEventListener('fooladban:refresh-complete',render);window.addEventListener('storage',render);
 render();return true;
}
return{toInstrument,build,init};
});
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.FooladbanMarketIntelligenceUI;
if(typeof document!=='undefined'){const start=()=>{try{globalThis.FooladbanMarketIntelligenceUI?.init()}catch(e){console.error('Fooladban intelligence UI:',e)}};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();}
