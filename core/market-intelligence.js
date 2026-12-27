(function(root,factory){root.FooladbanMarketIntelligence=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';
/* Evidence-first, profile-aware steel market decision engine.
   This module is deliberately pure: ingestion, persistence and UI remain separate.
   Positive score means an upward price bias; negative score means a downward price bias.
   It never turns an unsupported estimate into a trade instruction. */
const DAY=864e5;
const clamp=(x,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,x));
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const finite=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
const timestamp=x=>{const n=Number(x);return Number.isFinite(n)&&n>0?n:NaN};
const PROFILES={
 trader:{buy:'buy',sell:'sell',neutral:'hold',label:'معامله‌گر'},
 procurement:{buy:'buy_now',sell:'wait',neutral:'plan',label:'تأمین'},
 industrial_sales:{buy:'defer_sale',sell:'sell_now',neutral:'hold_quote',label:'فروش صنعتی'}
};
const DEFAULTS={minObservations:8,minHistoryDays:21,maxPriceAgeMs:48*3600e3,maxDriverAgeMs:7*DAY,maxValidationAgeMs:30*DAY,minBacktestSamples:30,minHitRate:.55,maxDrawdownPct:25,minConfidence:.55,minEvidenceCoverage:.70,signalThreshold:.22};
function cleanPrices(rows,now=Date.now()){
 return (Array.isArray(rows)?rows:[]).filter(x=>x&&finite(x.normalizedPrice)&&Number(x.normalizedPrice)>0&&timestamp(x.observedAt))
 .map(x=>({...x,normalizedPrice:Number(x.normalizedPrice),observedAt:timestamp(x.observedAt),fetchedAt:timestamp(x.fetchedAt)||timestamp(x.observedAt),sourceQuality:finite(x.sourceQuality)?clamp(Number(x.sourceQuality),0,1):.5}))
 .filter(x=>x.observedAt<=now&&x.fetchedAt<=now)
 .sort((a,b)=>a.observedAt-b.observedAt);
}
function changePct(a,b){return a>0&&b>0?(b/a-1)*100:null}
function atOrBefore(rows,cutoff){for(let i=rows.length-1;i>=0;i--)if(rows[i].observedAt<=cutoff)return rows[i];return null}
function weighted(items){const valid=items.filter(x=>x&&finite(x.value)&&finite(x.weight)&&Number(x.weight)>0);const w=valid.reduce((s,x)=>s+Number(x.weight),0);return w?{value:valid.reduce((s,x)=>s+Number(x.value)*Number(x.weight),0)/w,weight:w}:null}
function driverFactor(drivers,now,policy){
 const rows=(Array.isArray(drivers)?drivers:[]).filter(d=>d&&finite(d.changePct)&&finite(d.sensitivity)&&timestamp(d.observedAt)&&now-timestamp(d.observedAt)<=policy.maxDriverAgeMs&&now>=timestamp(d.observedAt));
 const parts=rows.map(d=>({value:clamp(Number(d.changePct)*clamp(Number(d.sensitivity),-1,1)/15),weight:clamp(finite(d.quality)?Number(d.quality):.5,0,1)})).filter(x=>x.weight>0);
 const w=weighted(parts);return w?{value:clamp(w.value),count:parts.length,quality:mean(parts.map(x=>x.weight))}:{value:null,count:0,quality:null};
}
function eventFactor(events,now,policy,productKey){
 const engine=globalThis.FooladbanEventIntelligence;
 if(!engine?.aggregate||!productKey)return{value:null,count:0,quality:null,evidence:[],reason:'event_engine_or_product_key_missing'};
 const result=engine.aggregate(events,productKey,now,{maxAgeMs:policy.maxDriverAgeMs});
 return{value:result.value,count:result.count,quality:result.quality,evidence:result.evidence||[],reason:result.reason||null};
}
function validationPasses(v,now,policy){
 if(!v||v.passed!==true||!String(v.modelVersion||'').trim()||!finite(v.sampleSize)||Number(v.sampleSize)<policy.minBacktestSamples||v.beatsBaseline!==true||!finite(v.hitRate)||Number(v.hitRate)<policy.minHitRate||!finite(v.maxDrawdownPct)||Number(v.maxDrawdownPct)>policy.maxDrawdownPct||!timestamp(v.testedAt))return false;
 const testedAt=timestamp(v.testedAt);
 return testedAt<=now&&now-testedAt<=policy.maxValidationAgeMs;
}
function evaluateInstrument(input={}){
 const now=timestamp(input.now)||Date.now(),cfg={...DEFAULTS,...(input.policy||{})},profile=PROFILES[input.profile||'trader'];
 if(!profile)throw new Error('unsupported_profile');
 const rows=cleanPrices(input.observations,now),last=rows.at(-1),first=rows[0],age=last?Math.max(0,now-last.fetchedAt):Infinity,spanDays=first&&last?(last.observedAt-first.observedAt)/DAY:0;
 const base={instrumentId:input.instrument?.id||input.instrumentId||null,profile:input.profile||'trader',asOf:now,action:'insufficient',score:null,confidence:0,reasons:[],factors:{},quality:{observations:rows.length,historyDays:spanDays,priceAgeMs:age},evidence:[]};
 if(!last){base.reasons.push('هیچ مشاهده قیمت معتبر و هم‌مبنایی در دسترس نیست.');return base}
 if(age>cfg.maxPriceAgeMs){base.reasons.push('آخرین قیمت از آستانه تازگی داده عبور کرده است؛ سیگنال صادر نمی‌شود.');return base}
 if(rows.length<cfg.minObservations||spanDays<cfg.minHistoryDays){base.reasons.push('تاریخچه قیمت برای ارزیابی روند و بازآزمایی اولیه کافی نیست.');return base}
 const p=last.normalizedPrice,medianPrice=median(rows.map(x=>x.normalizedPrice));
 const p30=atOrBefore(rows,now-30*DAY)||atOrBefore(rows,last.observedAt-21*DAY);
 const p90=atOrBefore(rows,now-90*DAY);
 const momentum30=p30?clamp((changePct(p30.normalizedPrice,p)/12)):null;
 const momentum90=p90?clamp((changePct(p90.normalizedPrice,p)/20)):null;
 const valuation=medianPrice?clamp((medianPrice-p)/medianPrice*6):null;
 const drivers=driverFactor(input.drivers,now,cfg),events=eventFactor(input.events,now,cfg,input.instrument?.productKey||input.productKey);
 const raw=[
  {name:'momentum30',value:momentum30,weight:.25,label:'روند قیمت اخیر'},
  {name:'momentum90',value:momentum90,weight:.15,label:'روند میان‌مدت'},
  {name:'valuation',value:valuation,weight:.15,label:'جایگاه قیمت نسبت به میانه تاریخچه'},
  {name:'supplyDemandAndCommodities',value:drivers.value,weight:.30,label:'مواد اولیه، انرژی، ارز، حمل، کامودیتی‌ها و عرضه/تقاضا'},
  {name:'events',value:events.value,weight:.15,label:'رخدادهای زنجیره تأمین و سیاست‌گذاری'}
 ];
 const available=raw.filter(x=>x.value!==null),total=available.reduce((s,x)=>s+x.weight,0);
 if(total<.4){base.reasons.push('پوشش شواهد مستقل برای ارزیابی کافی نیست.');return base}
 const score=available.reduce((s,x)=>s+x.value*x.weight,0)/total;
 const sourceQuality=mean(rows.slice(-12).map(x=>x.sourceQuality))??.5;
 const driverQuality=drivers.quality??.5,eventQuality=events.quality??.5;
 const coverage=total,agreement=available.length>1?Math.abs(available.reduce((s,x)=>s+Math.sign(x.value||0),0))/available.length:.5;
 const confidence=clamp((.42*coverage)+(.30*sourceQuality)+(.16*agreement)+(.12*Math.min(1,rows.length/20)),0,1);
 base.score=score;base.confidence=confidence;
 base.factors=Object.fromEntries(raw.map(x=>[x.name,x.value===null?null:Number(x.value.toFixed(4))]));
 base.quality={...base.quality,sourceQuality,driverQuality,eventQuality,evidenceCoverage:coverage};
 base.evidence=available.map(x=>({factor:x.name,label:x.label,direction:x.value>0?'up':x.value<0?'down':'neutral',normalizedImpact:Number(x.value.toFixed(3)),weight:x.weight}));
 if(events.evidence?.length)base.eventEvidence=events.evidence;
 if(!drivers.count)base.reasons.push('داده تازه و معتبر از محرک‌های بیرونی بازار هنوز متصل نیست؛ این عامل در امتیاز لحاظ نشده است.');
 if(!events.count)base.reasons.push('رخداد تأییدشده زنجیره تأمین/سیاست‌گذاری برای این محصول ثبت نشده است.');
 if(coverage<cfg.minEvidenceCoverage){base.reasons.push('پوشش شواهد مستقل کمتر از حداقل لازم است؛ تا تکمیل داده‌های بازار سیگنال معامله صادر نمی‌شود.');return base}
 if(confidence<cfg.minConfidence){base.reasons.push('اطمینان مدل پایین‌تر از حد مجاز است؛ پیشنهاد معامله صادر نمی‌شود.');return base}
 if(!validationPasses(input.validation,now,cfg)){base.reasons.push('مدل هنوز بازآزمایی معتبر و تازه با نمونه کافی، عملکرد بهتر از خط مبنا و کنترل افت سرمایه را نگذرانده است؛ سیگنال معامله صادر نمی‌شود.');return base}
 if(score>=cfg.signalThreshold)base.action=profile.buy;
 else if(score<=-cfg.signalThreshold)base.action=profile.sell;
 else base.action=profile.neutral;
 base.reasons.push('امتیاز جهت‌گیری از تاریخچه قیمت و شواهد قابل‌دسترس محاسبه شده است.');
 base.reasons.push('این خروجی تصمیم‌یار مبتنی بر شواهد است، نه تضمین سود یا توصیه مالی شخصی.');
 return base;
}
function rankOpportunities(instruments,options={}){
 const profile=options.profile||'trader';
 return (Array.isArray(instruments)?instruments:[]).map(item=>evaluateInstrument({...item,...options,profile}))
 .sort((a,b)=>{const rank=x=>x.action==='insufficient'?-1:Math.abs(x.score||0)*x.confidence;return rank(b)-rank(a)});
}
return{evaluateInstrument,rankOpportunities,profiles:PROFILES,defaults:DEFAULTS,_:{cleanPrices,changePct,median,driverFactor,eventFactor,validationPasses}};
});
