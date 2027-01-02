(function(root){
 'use strict';
 const normalize=v=>String(v??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[ۀة]/g,'ه').replace(/[\u064b-\u065f\u0670]/g,'').replace(/[أإٱ]/g,'ا').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase().replace(/[\u200c\u200f\u200e]/g,' ').replace(/[()\[\]{}،,؛;:_/\\|+\-]/g,' ').replace(/[×*]/g,' x ').replace(/\s+/g,' ').trim();
 const first=(row,...keys)=>{for(const k of keys)if(row?.[k]!=null&&String(row[k]).trim())return String(row[k]).trim();return''};
 function parseAttributes(row){
  const commodity=first(row,'commodity','GoodsName','product_name'),packet=first(row,'packet','PacketName'),symbol=first(row,'symbol','Symbol'),producer=first(row,'producer','ProducerName'),warehouse=first(row,'warehouse','Warehouse'),deliveryDate=first(row,'delivery_date','DeliveryDate');
  const text=[commodity,packet,symbol].filter(Boolean).join(' ');
  const gradeMatch=text.match(/\b(ST\s*\d{2,3}|S\s*\d{3}|A[1-4]|3SP|5SP|B\s*500\s*[A-Z]?|CK\s*\d{2,4})\b/i);
  const dims=[...text.matchAll(/(\d{1,4})\s*[x×*]\s*(\d{2,4})(?:\s*[x×*]\s*(\d{2,5}))?/g)].map(m=>m.slice(1).filter(Boolean).join('x'));
  const dia=text.match(/(?:قطر|سایز|نمره)\s*(\d{1,2})\b/i)||text.match(/(?:میلگرد|rebar)\s*(\d{1,2})\b/i);
  const thickness=text.match(/(?:ضخامت|ضخامت\s*ورق|ورق)\s*(\d+(?:\.\d+)?)\s*(?:میلی.?متر|میل)?/i)|| (dims[0]?.split('x').length>=2?{1:dims[0].split('x')[0]}:null);
  const width=text.match(/(?:عرض)\s*(\d{3,4})/i)|| (dims[0]?.split('x').length>=2?{1:dims[0].split('x')[1]}:null);
  const length=text.match(/(?:طول)\s*(\d{3,5})/i)|| (dims[0]?.split('x').length===3?{1:dims[0].split('x')[2]}:null);
  const n=normalize(text);
  let form='';
  if(/کلاف|رول|coil/.test(n))form='coil';else if(/تخت|شیت|sheet/.test(n))form='flat';
  const subtype=/تیرآهن/.test(n)?'beam':/ناودانی/.test(n)?'channel':/نبشی/.test(n)?'angle':'';
  const variant=/بلوم/.test(n)?'bloom':/بیلت/.test(n)?'billet':'';
  return {grade:gradeMatch?.[1]?.replace(/\s+/g,'').toUpperCase()||'',producer,dimensions:dims[0]||'',diameter:dia?.[1]||'',thickness:thickness?.[1]||'',width:width?.[1]||'',length:length?.[1]||'',form,subtype,variant,delivery:[warehouse,deliveryDate].filter(Boolean).join(' · '),taxBasis:'ime_trade_price',warehouse,deliveryDate,commodity,packet,symbol};
 }

 // قواعد ویژهٔ ردیف‌های بورس کالا: نماد IME خودش کالای قابل‌معامله را تعریف می‌کند (مثلاً ‎KSC-SSG09XROA-00‎)،
 // پس مشخصه‌هایی که بورس اصلاً منتشر نمی‌کند (درصد Fe، ابعاد/گرید تختال، ضخامت/عرض ورق گرم) مانع ثبت نمی‌شوند.
 // مطابقت فقط بر عنوان دقیق کالا در بورس است؛ «آهن اسفنجی بریکت» (HBI) و «اسلب مسی» عمداً خارج‌اند.
 const IME_RULES=[
  {key:'sponge-iron',test:n=>n==='آهن اسفنجی'},
  {key:'slab',test:n=>/^(اسلب|تختال)( |$)/.test(n)&&!/(^| )(مس|مسی)( |$)/.test(n)},
  {key:'hot-rolled',test:n=>/^ورق گرم( |$)/.test(n)&&!/گالوانیزه|سرد|رنگی/.test(n)}
 ];
 function resolveImeSymbol(row,attrs,identityApi){
  if(!attrs.symbol||!attrs.commodity||!identityApi?.describe)return null;
  const n=normalize(attrs.commodity),rule=IME_RULES.find(r=>r.test(n));
  if(!rule)return null;
  const d=identityApi.describe(rule.key);if(!d)return null;
  return{matched:true,key:rule.key,marketName:d.marketName,variant:'',fullySpecified:true,missing:[],attributes:attrs,matchedAlias:'ime_symbol',imeRule:true};
 }
 function resolve(row,identityApi=root.FooladbanMarketIdentity){
  const std=resolveStandard(row,identityApi);
  if(std.matched&&std.fullySpecified)return std;
  return resolveImeSymbol(row,std.attributes||parseAttributes(row),identityApi)||std;
 }
 function resolveStandard(row,identityApi){
  const attrs=parseAttributes(row);
  let name=[attrs.commodity,attrs.packet].filter(Boolean).join(' ');if(/ورق گرم|ورق سیاه/.test(normalize(attrs.commodity))&&attrs.form)name=[attrs.commodity,attrs.form==='flat'?'تخت':'کلاف',attrs.packet].filter(Boolean).join(' ');
  if(!identityApi?.identify)return{matched:false,reason:'identity_registry_unavailable',attributes:attrs};
  const found=identityApi.identify(name,attrs);
  if(!found?.matched)return{matched:false,reason:found?.reason||'unrecognized_market_name',candidates:found?.candidates||[],attributes:attrs};
  const checked=identityApi.match(found.key,name,{...attrs,variant:found.variant||attrs.variant,subtype:found.variant||attrs.subtype});
  return {matched:true,key:found.key,marketName:found.marketName||identityApi.describe(found.key)?.marketName||'',variant:found.variant||attrs.variant||attrs.subtype||'',fullySpecified:!!checked.fullySpecified,missing:checked.missing||[],attributes:attrs,matchedAlias:checked.matchedAlias||found.matchedAlias||''};
 }
 function mapSymbol(row,productKey,identityApi=root.FooladbanMarketIdentity){
  const found=resolve(row,identityApi);
  if(!found.matched)return{ok:false,reason:found.reason,identity:found};
  if(found.key!==String(productKey))return{ok:false,reason:'catalog_product_mismatch',identity:found};
  if(!found.fullySpecified)return{ok:false,reason:'incomplete_product_specification',missing:found.missing,identity:found};
  const symbol=first(row,'symbol','Symbol');
  if(!symbol)return{ok:false,reason:'missing_ime_symbol',identity:found};
  return{ok:true,symbol,productKey:found.key,identity:found};
 }
 root.FooladbanIMECatalog={normalize,parseAttributes,resolve,mapSymbol};
})(typeof window!=='undefined'?window:globalThis);
