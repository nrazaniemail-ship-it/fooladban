const BASE = 'https://cdn.tsetmc.com/api';
const USER_AGENT = 'Mozilla/5.0 (compatible; FooladbanMarket/1.0; +https://github.com/nrazaniemail-ship-it/fooladban)';
const DIGITS = /^[0-9]{5,24}$/;

export function normalizeTsetmcText(value) {
 return String(value ?? '').normalize('NFKC')
.replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u0640-\u065f\u0670\u200c\u200f\u200e]/g,'')
  .replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x660))
  .replace(/[\u06f0-\u06f9]/g,d=>String(d.charCodeAt(0)-0x6f0))
  .replace(/\s+/g,' ').trim().toLocaleLowerCase('fa-IR');
}
function numberOrNull(value) {
 if(value===null||value===undefined||value==='')return null;
 const n=Number(String(value).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,\s]/g,'').replace('٫','.'));
 return Number.isFinite(n)&&n>=0?n:null;
}
function unwrap(payload,key) {
 const value=payload?.[key];
 if(Array.isArray(value))return value;
 if(value&&typeof value==='object')return value;
 throw new Error('tsetmc_invalid_response');
}
async function requestJson(url, fetchImpl=fetch, cacheTtl=30) {
 let lastError;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await fetchImpl(url,{
    method:'GET',redirect:'follow',signal:AbortSignal.timeout(12000),
    headers:{'accept':'application/json,text/plain,*/*','user-agent':USER_AGENT,'referer':'https://www.tsetmc.com/'},
    cf:{cacheTtl,cacheEverything:true}
   });
   if([429,500,502,503,504].includes(response.status)){
    lastError=new Error('tsetmc_upstream_http_'+response.status);
    if(attempt<2){await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));continue;}
    throw lastError;
   }
   if(!response.ok)throw new Error('tsetmc_upstream_http_'+response.status);
   const type=(response.headers.get('content-type')||'').toLowerCase();
   if(type&&!type.includes('json')&&!type.includes('text'))throw new Error('tsetmc_unsupported_content_type');
   const body=await response.text();
   if(body.length>1000000)throw new Error('tsetmc_response_too_large');
   if(!body.trim()||/^\s*</.test(body))throw new Error('tsetmc_blocked_or_non_json');
   try{return JSON.parse(body.replace(/(\"insCode\"\\s*:\\s*)(\\d{15,24})(?=\\s*[,}])/gi,'$1\"$2\"'))}catch{throw new Error('tsetmc_invalid_json')}
  }catch(error){
   lastError=error;
   if(attempt===2||String(error?.message||'').startsWith('tsetmc_'))throw error;
   await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
  }
 }
 throw lastError||new Error('tsetmc_upstream_unavailable');
}
export async function searchInstruments(query, fetchImpl=fetch) {
 const q=String(query??'').trim();
 if(q.length<2||q.length>48)throw new Error('tsetmc_query_length_invalid');
 const payload=await requestJson(BASE+'/Instrument/GetInstrumentSearch/'+encodeURIComponent(q),fetchImpl,300);
 const rows=unwrap(payload,'instrumentSearch');
 if(!Array.isArray(rows))throw new Error('tsetmc_invalid_search_result');
 const seen=new Set(),results=[];
 for(const row of rows.slice(0,100)){
  const insCode=String(row?.insCode??row?.inscode??'').trim();
  const symbol=String(row?.lVal18AFC??row?.symbol??'').trim();
  const name=String(row?.lVal30??row?.name??'').trim();
  if(!DIGITS.test(insCode)||!symbol||!name)continue;
  const key=insCode+'|'+symbol;
  if(seen.has(key))continue;seen.add(key);
  results.push({insCode,symbol,name,flow:numberOrNull(row.flow),isin:String(row.cIsin??row.isin??'')});
 }
 return results;
}
export async function getInstrumentQuote(insCode, fetchImpl=fetch) {
 const code=String(insCode??'').trim();
 if(!DIGITS.test(code))throw new Error('tsetmc_ins_code_invalid');
 const payload=await requestJson(BASE+'/ClosingPrice/GetClosingPriceInfo/'+encodeURIComponent(code),fetchImpl,20);
 const raw=unwrap(payload,'closingPriceInfo');
 const row=Array.isArray(raw)?raw[0]:raw;
 if(!row||typeof row!=='object')throw new Error('tsetmc_quote_missing');
 const value=(...keys)=>{for(const key of keys){const n=numberOrNull(row[key]);if(n!==null)return n;}return null;};
 const quote={
  insCode:code,
  lastPrice:value('pDrCotVal','pl','lastPrice'),
  closingPrice:value('pClosing','pc','closingPrice'),
  yesterdayPrice:value('priceYesterday','py','yesterdayPrice'),
  firstPrice:value('pf','firstPrice'),
  minPrice:value('priceMin','pmin','minPrice'),
  maxPrice:value('priceMax','pmax','maxPrice'),
  volume:value('qTotTran5J','tvol','volume'),
  value:value('qTotCap','tval','value'),
  trades:value('zTotTran','tno','trades'),
  date:String(row.dEven??row.date??''),
  time:String(row.hEven??row.time??''),
  currency:'IRR',
  unit:'share',
  source:'TSETMC'
 };
 if(quote.lastPrice===null&&quote.closingPrice===null)throw new Error('tsetmc_quote_price_missing');
 return quote;
}
export const _test={numberOrNull,unwrap,DIGITS};
