(function(root,factory){root.FooladbanAgentNetworkUI=factory(root)})(typeof globalThis!=='undefined'?globalThis:this,function(root){'use strict';
const LABELS={market_context:'هماهنگ‌کننده بازار',supply:'تحلیل‌گر عرضه',demand:'تحلیل‌گر تقاضا',cost:'تحلیل‌گر هزینه',cross_commodity:'تحلیل‌گر کامودیتی',event:'هوش رویداد',fundamental_valuation:'ارزش‌گذاری بنیادی',forecast_scenario:'پیش‌بینی و سناریو',quality_gate:'دروازه شواهد و ریسک',trading_opportunity:'استراتژی معامله‌گر',procurement_strategy:'استراتژی تأمین',industrial_sales_strategy:'استراتژی فروش صنعتی'};
const STATE={completed:'آماده',unavailable:'منبع متصل نیست',failed:'خطا',blocked:'متوقف'};
function observations(product,now){
 const domain=root.FooladbanDomain,fx=(()=>{try{return JSON.parse(localStorage.getItem('fooladban.v1')||'{}').settings?.fxRates||{}}catch{return{}}})();
 return(Array.isArray(product.history)?product.history:[]).map(row=>{
  let price=Number(row.irrPerKg);
  if(!(price>0)&&domain?.normalizePrice){const n=domain.normalizePrice({price:row.price,currency:product.currency,measureUnit:product.measureUnit,unit:product.unit},fx);if(n?.ok)price=n.irrPerKg}
  return{normalizedPrice:price,observedAt:Number(row.time),fetchedAt:Number(product.lastSuccessAt||product.checkedAt||row.time),sourceQuality:Number(row.sourceQuality)||.5,sourceId:String(row.sourceId||product.sourceRef||product.sourceKind||product.id),sourceUrl:row.sourceUrl||product.url||''};
 }).filter(x=>x.normalizedPrice>0&&Number.isFinite(x.observedAt)&&x.observedAt>0&&x.observedAt<=now);
}
function specialistPacket(product,id){
 const supplied=product.agentInputs&&product.agentInputs[id];
 if(supplied&&typeof supplied==='object')return supplied;
 const registry=root.FooladbanAgentInputs;
 if(registry&&typeof registry[id]==='function'){const result=registry[id](product);if(result&&typeof result==='object')return result}
 return null;
}
async function runProduct(product,profile,now){
 const network=root.FooladbanAgentNetwork;if(!network?.run)throw new Error('agent_network_not_loaded');
 const productKey=String(product.productKey||product.catalogId||'').trim(),rows=observations(product,now);
 const confirmedEvents=Array.isArray(product.confirmedEvents)?product.confirmedEvents:[];
 const inputs={productId:product.id,productName:product.name,productKey,market:product.market,profile,observations:rows,confirmedEvents,agentInputs:product.agentInputs||{}};
 const agents={
  market_context:async()=>({productId:product.id,productKey,market:product.market,asOf:now,priceObservationCount:rows.length}),
  event:async()=>{const result=root.FooladbanEventIntelligence?.aggregate?.(confirmedEvents,productKey,now)||{evidence:[],count:0};return{count:result.count||0,evidence:(result.evidence||[]).map(e=>({sourceId:e.sourceUrl,observedAt:e.publishedAt,sourceUrl:e.sourceUrl,title:e.title}))}}
 };
 for(const id of ['supply','demand','cost','cross_commodity']){
  const packet=specialistPacket(product,id);if(packet)agents[id]=async()=>packet;
 }
 agents.fundamental_valuation=async context=>{
  const drivers=['supply','demand','cost','cross_commodity'].flatMap(id=>context.results[id]?.output?.drivers||[]);
  const result=root.FooladbanMarketIntelligence?.evaluateInstrument?.({instrument:{id:product.id,productKey},profile,now,observations:rows,drivers,events:confirmedEvents,validation:product.modelValidation||null})||{action:'insufficient',reasons:['موتور ارزش‌گذاری در دسترس نیست']};
  const evidence=rows.filter(x=>x.sourceId&&x.observedAt).map(x=>({sourceId:x.sourceId,observedAt:x.observedAt,sourceUrl:x.sourceUrl,kind:'price_observation'}));
  return{result,evidence};
 };
 agents.forecast_scenario=async()=>{
  const science=root.FooladbanScience,points=rows.map(x=>({t:x.observedAt,v:x.normalizedPrice}));
  const forecast=science?.forecast?.(points,4)||{ok:false,reason:'موتور پیش‌بینی در دسترس نیست'};
  return{forecast,evidence:[]};
 };
 agents.quality_gate=async context=>{
  const ids=['supply','demand','cost','cross_commodity','event','fundamental_valuation','forecast_scenario'];
  const missing=ids.filter(id=>!context.results[id]||context.results[id].status!=='completed');
  const specialistEvidence=ids.slice(0,5).every(id=>(context.results[id]?.output?.evidence||[]).length>0);
  const sources=new Set(ids.flatMap(id=>(context.results[id]?.output?.evidence||[]).map(e=>e.sourceId).filter(Boolean)));
  const passed=!missing.length&&specialistEvidence&&sources.size>=2;
  return{passed,reason:passed?'شواهد تخصصی و منابع مستقل کافی است':'داده یک یا چند حوزه تخصصی یا منابع مستقل کافی نیست',missing,specialistEvidence,independentSources:sources.size};
 };
 const actionFromValuation=context=>{const action=context.results.fundamental_valuation?.output?.result?.action;return{action:action&&action!=='insufficient'?action.toUpperCase():'NO_SIGNAL'}};
 agents.trading_opportunity=async context=>actionFromValuation(context);
 agents.procurement_strategy=async context=>actionFromValuation(context);
 agents.industrial_sales_strategy=async context=>actionFromValuation(context);
 return network.run({profile,now,input:inputs,agents,minIndependentSources:2,maxEvidenceAgeMs:7*864e5});
}
function init(){
 const network=root.FooladbanAgentNetwork,layers=root.FooladbanLayers;if(!network?.run||!layers?.node)return false;
 const host=layers.node('dashboard');if(!host||host.querySelector('#fbAgentNetworkPanel'))return false;
 const style=document.createElement('style');style.textContent=`
 #fbAgentNetworkPanel{margin:0 0 16px;padding:15px;border:1px solid var(--line);border-radius:15px;background:#fff;box-shadow:0 5px 18px rgba(31,57,75,.065)}
 #fbAgentNetworkPanel .fb-agent-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
 #fbAgentNetworkPanel h2{margin:0;font-size:1rem;color:var(--text)}
 #fbAgentNetworkPanel .fb-agent-note{font-size:.73rem;color:var(--muted);line-height:1.9;margin:7px 0 12px}
 #fbAgentNetworkPanel .fb-agent-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
 #fbAgentNetworkPanel select{width:auto;min-width:145px;padding:8px}
 #fbAgentNetworkPanel .fb-agent-output{display:grid;gap:7px;margin-top:12px}
 #fbAgentNetworkPanel .fb-agent-row{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;padding:9px 10px;border:1px solid var(--line);border-radius:9px;background:#f6f9fb;font-size:.74rem}
 #fbAgentNetworkPanel .fb-agent-row small{color:var(--muted)}
 #fbAgentNetworkPanel .fb-agent-state{white-space:nowrap;font-weight:700;color:#667987}
 #fbAgentNetworkPanel .fb-agent-state.ready{color:#16845f}
 #fbAgentNetworkPanel .fb-agent-state.blocked{color:#a46b2e}
 #fbAgentNetworkPanel .fb-agent-run{min-height:39px}
 `;document.head.append(style);
 const panel=document.createElement('section');panel.id='fbAgentNetworkPanel';panel.setAttribute('aria-labelledby','fbAgentNetworkTitle');
 const header=document.createElement('div');header.className='fb-agent-head';const title=document.createElement('h2');title.id='fbAgentNetworkTitle';title.textContent='شبکه همکاری عامل‌های هوشمند';
 const controls=document.createElement('div');controls.className='fb-agent-controls';
 const profile=document.createElement('select');profile.setAttribute('aria-label','مسیر تصمیم شبکه عامل‌ها');[['trader','معامله‌گر'],['procurement','تأمین صنعتی'],['industrial_sales','فروش صنعتی']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;profile.append(o)});
 const run=document.createElement('button');run.type='button';run.className='btn primary fb-agent-run';run.textContent='اجرای شبکه عامل‌ها';controls.append(profile,run);header.append(title,controls);
 const note=document.createElement('p');note.className='fb-agent-note';note.textContent='عامل‌های عرضه، تقاضا، هزینه و کامودیتی فقط پس از اتصال خوراک داده معتبر فعال می‌شوند. تا آن زمان شبکه از صدور سیگنال معامله خودداری می‌کند.';
 const summary=document.createElement('div');summary.className='fb-agent-note';summary.setAttribute('role','status');summary.textContent='برای اجرای ردیابی و بررسی آمادگی عامل‌ها، دکمه اجرای شبکه را انتخاب کنید.';
 const output=document.createElement('div');output.className='fb-agent-output';panel.append(header,note,summary,output);
 const radar=host.querySelector('#fbOpportunityRadar');if(radar)radar.after(panel);else{const refresh=host.querySelector('#fbDashboardRefresh');if(refresh)refresh.after(panel);else host.prepend(panel)}
 run.addEventListener('click',async()=>{
  const app=root.FooladbanApp,products=(app?.products?.()||[]).filter(p=>!p.disabled);
  if(!products.length){summary.textContent='محصول فعالی برای تحلیل وجود ندارد.';return}
  run.disabled=true;run.textContent='در حال اجرای عامل‌ها…';summary.textContent='در حال اجرای شبکه برای '+products.length.toLocaleString('fa-IR')+' محصول؛ زمان مرجع در همه عامل‌ها یکسان است.';output.replaceChildren();
  try{
   const now=Date.now(),results=await Promise.all(products.slice(0,30).map(async p=>({product:p,result:await runProduct(p,profile.value,now)})));
   const ready=results.filter(x=>x.result.status==='decision_ready').length,blocked=results.length-ready;
   summary.textContent='نتیجه: '+ready.toLocaleString('fa-IR')+' تصمیم آماده · '+blocked.toLocaleString('fa-IR')+' مورد بدون سیگنال · '+new Date(now).toLocaleString('fa-IR');
   for(const item of results){
    const row=document.createElement('div');row.className='fb-agent-row';const left=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('small');name.textContent=item.product.name;detail.textContent=item.result.gate.passed?'دروازه شواهد تأیید شد':'کمبود: '+(item.result.gate.missingAgents||[]).map(x=>LABELS[x]||x).join('، ');left.append(name,document.createElement('br'),detail);
    const state=document.createElement('span');state.className='fb-agent-state '+(item.result.status==='decision_ready'?'ready':'blocked');state.textContent=item.result.status==='decision_ready'?item.result.action:'بدون سیگنال';row.append(left,state);output.append(row);
    const trace=document.createElement('details');trace.className='fb-agent-row';const summaryNode=document.createElement('summary');summaryNode.textContent='ردیابی عامل‌ها · '+item.product.name;const body=document.createElement('div');body.style.cssText='display:grid;gap:5px;margin-top:8px';for(const t of item.result.trace){const line=document.createElement('small');line.textContent=(LABELS[t.agent]||t.agent)+' — '+(STATE[t.status]||t.status);body.append(line)}const gate=document.createElement('small');gate.textContent='دروازه کیفیت: '+(item.result.gate.passed?'تأیید':'رد')+' · منابع مستقل: '+item.result.gate.independentSources;body.append(gate);trace.append(summaryNode,body);output.append(trace);
   }
  }catch(error){summary.textContent='اجرای شبکه با خطا متوقف شد: '+String(error?.message||error)}
  finally{run.disabled=false;run.textContent='اجرای مجدد شبکه'}
 });
 return true;
}
return{init,runProduct,observations};
});
if(typeof document!=='undefined'){const start=()=>{try{globalThis.FooladbanAgentNetworkUI?.init()}catch(e){console.error('Fooladban agent network UI:',e)}};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()}
