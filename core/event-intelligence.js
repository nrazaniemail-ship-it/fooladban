(function(root,factory){root.FooladbanEventIntelligence=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';
const DAY=864e5;
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const time=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?n:NaN};
const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\u200c\s]+/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const DIRECTIONS={up:1,down:-1,mixed:0,neutral:0};
function normalizeEvent(raw={},now=Date.now(),policy={}){
 const maxAge=Number(policy.maxAgeMs)||30*DAY;
 const publishedAt=time(raw.publishedAt),occurredAt=time(raw.occurredAt)||publishedAt,expiresAt=time(raw.expiresAt);
 const sourceUrl=String(raw.sourceUrl||'').trim();
 let url;try{url=new URL(sourceUrl)}catch{return{ok:false,reason:'invalid_source_url'}}
 if(url.protocol!=='https:'||url.username||url.password)return{ok:false,reason:'invalid_source_url'};
 const status=String(raw.status||'unverified').toLowerCase();
 if(status!=='confirmed')return{ok:false,reason:'event_not_confirmed'};
 if(!publishedAt||publishedAt>now)return{ok:false,reason:'invalid_publication_time'};
 if(!occurredAt||occurredAt>now)return{ok:false,reason:'invalid_occurrence_time'};
 if(now-publishedAt>maxAge)return{ok:false,reason:'event_too_old'};
 if(expiresAt&&expiresAt<=now)return{ok:false,reason:'event_expired'};
 const direction=String(raw.impactDirection||'').toLowerCase();
 if(!Object.hasOwn(DIRECTIONS,direction))return{ok:false,reason:'invalid_impact_direction'};
 const severity=Number(raw.severity),confidence=Number(raw.confidence),sourceTrust=Number(raw.sourceTrust);
 if(!Number.isFinite(severity)||severity<1||severity>5)return{ok:false,reason:'invalid_severity'};
 if(!Number.isFinite(confidence)||confidence<0||confidence>1)return{ok:false,reason:'invalid_confidence'};
 if(!Number.isFinite(sourceTrust)||sourceTrust<0||sourceTrust>1)return{ok:false,reason:'invalid_source_trust'};
 const keys=[...new Set((Array.isArray(raw.productKeys)?raw.productKeys:[]).map(x=>String(x).trim()).filter(Boolean))];
 if(!keys.length)return{ok:false,reason:'missing_product_exposure'};
 const exposure=Number(raw.exposure);
 if(!Number.isFinite(exposure)||exposure<=0||exposure>1)return{ok:false,reason:'invalid_product_exposure'};
 const title=String(raw.title||'').trim();
 if(title.length<8||title.length>500)return{ok:false,reason:'invalid_title'};
 const impact=clamp(severity/5*exposure*confidence*sourceTrust,-1,1)*DIRECTIONS[direction];
 return{ok:true,event:{id:String(raw.id||''),title,sourceName:String(raw.sourceName||url.hostname),sourceUrl:url.href,publishedAt,occurredAt,expiresAt:expiresAt||null,status,category:String(raw.category||'other'),region:String(raw.region||'unspecified'),productKeys:keys,impactDirection:direction,severity,confidence,sourceTrust,exposure,impact,quality:clamp(confidence*sourceTrust),fingerprint:fingerprint({title,region:raw.region,occurredAt,sourceUrl:url.href})}};
}
function fingerprint(e){
 let host='';try{host=new URL(e.sourceUrl).hostname.toLowerCase().replace(/^www\./,'')}catch{}
 return clean(e.title)+'|'+clean(e.region)+'|'+Math.floor(Number(e.occurredAt)/DAY)+'|'+host;
}
function deduplicate(events){
 const map=new Map();
 for(const e of (Array.isArray(events)?events:[])){
  if(!e?.ok||!e.event)continue;
  const x=e.event,k=x.fingerprint||fingerprint(x),old=map.get(k);
  if(!old||x.confidence*x.sourceTrust>old.confidence*old.sourceTrust)map.set(k,{...x,corroboratingSources:[x.sourceName]});
  else if(!old.corroboratingSources.includes(x.sourceName))old.corroboratingSources.push(x.sourceName);
 }
 return [...map.values()].map(x=>({...x,corroborationCount:x.corroboratingSources.length}));
}
function aggregate(events,productKey,now=Date.now(),policy={}){
 if(!String(productKey||'').trim())return{ok:false,reason:'product_key_required',count:0,value:null,quality:null,evidence:[]};
 const normalized=(Array.isArray(events)?events:[]).map(e=>normalizeEvent(e,now,policy));
 const usable=deduplicate(normalized).filter(e=>e.productKeys.includes(productKey)&&(!e.expiresAt||e.expiresAt>now));
 if(!usable.length)return{ok:true,count:0,value:null,quality:null,evidence:[],rejected:normalized.length};
 const weights=usable.map(e=>Math.max(.01,e.quality)*Math.sqrt(e.corroborationCount));
 const total=weights.reduce((a,b)=>a+b,0);
 const value=usable.reduce((s,e,i)=>s+e.impact*weights[i],0)/total;
 return{ok:true,count:usable.length,value:clamp(value,-1,1),quality:usable.reduce((s,e,i)=>s+e.quality*weights[i],0)/total,evidence:usable.map(e=>({id:e.id,title:e.title,sourceName:e.sourceName,sourceUrl:e.sourceUrl,impact:e.impact,confidence:e.confidence,corroborationCount:e.corroborationCount,category:e.category,region:e.region,publishedAt:e.publishedAt,expiresAt:e.expiresAt}))};
}
return{normalizeEvent,deduplicate,aggregate,_:{fingerprint,clean}};
});
