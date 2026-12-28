const TE_SLUGS = Object.freeze({
  steel: 'steel', 'billet-bloom': 'steel', rebar: 'steel',
  'hot-rolled': 'hrc-steel', 'hot-rolled-black-flat': 'hrc-steel', 'hot-rolled-black-coil': 'hrc-steel', 'black-sheet': 'hrc-steel', 'cold-rolled': 'hrc-steel',
  'iron-ore-lump': 'iron-ore', 'iron-ore-fines': 'iron-ore',
  'iron-concentrate': 'iron-ore', pellet: 'iron-ore',
  'sponge-iron': 'steel', hbi: 'steel', 'scrap-steel': 'scrap-steel'
});
const ADAPTERS = Object.freeze([
  { id:'ime', hosts:['ime.co.ir','www.ime.co.ir'], method:'official-market-data', confidence:'conditional', note:'اطلاعیه عرضه و گزارش معاملات؛ قیمت پایه با قیمت معامله یکسان نیست.' },
  { id:'ahanonline', hosts:['ahanonline.com','www.ahanonline.com'], method:'product-page-jsonld', confidence:'conditional', note:'صفحه اختصاصی کالا؛ قیمت و تاریخ به‌روزرسانی باید از همان صفحه خوانده شود.' },
  { id:'markazeahan', hosts:['markazeahan.com','www.markazeahan.com'], method:'product-page-jsonld', confidence:'conditional', note:'صفحه اختصاصی کالا؛ نیازمند تطبیق گرید، سایز و کارخانه.' },
  { id:'iromart', hosts:['iromart.com','www.iromart.com'], method:'product-page-jsonld', confidence:'conditional', note:'صفحه اختصاصی کالا؛ ممکن است قیمت به‌صورت پویا بارگذاری شود.' },
  { id:'pivan', hosts:['pivan.co','www.pivan.co'], method:'product-page-jsonld', confidence:'conditional', note:'صفحه اختصاصی کالا؛ قیمت و شرایط تحویل باید تطبیق داده شود.' },
  { id:'ahanprice', hosts:['ahanprice.com','www.ahanprice.com'], method:'product-page-jsonld', confidence:'conditional', note:'جدول قیمت؛ تاریخ و واحد قیمت باید همراه مقدار استخراج شود.' },
  { id:'tradingeconomics', hosts:['tradingeconomics.com','www.tradingeconomics.com','fa.tradingeconomics.com'], method:'commodity-page', confidence:'conditional', note:'شاخص/CFD مرجع است؛ الزاماً قیمت فیزیکی قابل معامله یا قیمت تحویل‌شده نیست.' }
]);
function hostOf(raw){try{return new URL(raw).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}}
export function identifyAdapter(raw){
 const host=hostOf(raw);
 return ADAPTERS.find(a=>a.hosts.some(h=>h.replace(/^www\./,'')===host))||{id:'custom',method:'generic-structured-data',confidence:'unknown',note:'منبع سفارشی؛ فقط داده ساختاریافته یا الگوی تأییدشده پذیرفته می‌شود.'};
}
export function tradingEconomicsUrl(productKey){
 const slug=TE_SLUGS[String(productKey||'').toLowerCase()];
 return slug ? 'https://fa.tradingeconomics.com/commodity/'+slug : null;
}
function numericPrice(value){
 const s=String(value??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,\s]/g,'').replace('٫','.').replace(/[^0-9.+-]/g,'');
 const n=Number(s);return Number.isFinite(n)&&n>0?n:null;
}
function walkOffers(value,out){
 if(!value||typeof value!=='object')return;
 if(Array.isArray(value)){for(const x of value)walkOffers(x,out);return}
 const type=Array.isArray(value['@type'])?value['@type']:[value['@type']];
 if(type.some(x=>['Product','Offer','AggregateOffer'].includes(x))){
  const offers=value.offers||value;
  const candidates=[offers.price,offers.lowPrice,offers.highPrice,offers.priceSpecification?.price,value.price,value.priceSpecification?.price];
  for(const c of candidates){const n=numericPrice(c);if(n){out.push(n);break}}
 }
 for(const [k,v] of Object.entries(value))if(v&&typeof v==='object')walkOffers(v,out);
}
export function extractStructuredPrice(body, adapterId='custom'){
 const out=[];
 for(const m of String(body).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{walkOffers(JSON.parse(m[1].trim()),out)}catch{}
 }
 if(out.length)return out[0];
 const patterns=[
  /<meta[^>]*(?:itemprop=["']price["'][^>]*content=["']([^"']+)|content=["']([^"']+)["'][^>]*itemprop=["']price["'])/i,
  /<meta[^>]*(?:property=["']product:price:amount["']|property=["']og:price:amount["'])[^>]*content=["']([^"']+)["']/i,
  /<[^>]+(?:data-test=["']instrument-price-last["']|id=["']last["'])[^>]*>([\s\S]*?)<\//i,
  /<[^>]+(?:class=["'][^"']*(?:price-value|last-price|instrument-price)[^"']*["'])[^>]*>([\s\S]*?)<\//i
 ];
 for(const re of patterns){const m=String(body).match(re);if(m){const n=numericPrice(m[1]||m[2]||'');if(n)return n}}
 if(adapterId==='tradingeconomics'){
  const m=String(body).match(/(?:instrument-price-last|last-price|price-last)[^>]{0,180}>([0-9][0-9,.]*)</i);
  if(m){const n=numericPrice(m[1]);if(n)return n}
 }
 return null;
}

function pivanText(value){
 return String(value??'')
  .replace(/<script\b[\s\S]*?<\/script>/gi,' ')
  .replace(/<style\b[\s\S]*?<\/style>/gi,' ')
  .replace(/<[^>]+>/g,' ')
  .replace(/&nbsp;|&#160;/gi,' ')
  .replace(/&amp;/gi,'&')
  .replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCharCode(parseInt(n,16)))
  .replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/\s+/g,' ').trim();
}
function pivanCm(value){const n=Number(value);return n>300?n/10:n}
export function extractPivanTablePrice(body,source){
 const key=String(source?.product_key||'');
 const spec=pivanText([source?.product_name,source.specification||''].filter(Boolean).join(' ')).replace(/[×*]/g,'x');
 const dimensions=spec.match(/(?:^|\D)(\d+(?:\.\d+)?)\s*x\s*(\d+)(?:\s*x\s*(\d+))?/i);
 const genericSheet=['black-sheet','hot-rolled'].includes(key);
 const isFlat=key==='hot-rolled-black-flat'||(genericSheet&&!!dimensions?.[3]);
 const isCoil=key==='hot-rolled-black-coil'||(genericSheet&&!dimensions?.[3]&&/(?:رول|کلاف)/i.test(spec));
 if(!isFlat&&!isCoil)return null;
 if(!dimensions||!dimensions[3]&&isFlat)return null;
 const thickness=Number(dimensions[1]),width=pivanCm(dimensions[2]),length=dimensions[3]?pivanCm(dimensions[3]):null;
 if(!Number.isFinite(thickness)||!Number.isFinite(width)||width<=0)return null;
 if(!['inc_vat','ex_vat'].includes(source.tax_basis))return null;
 const grade=spec.match(/\bST\s*(\d{2})\b/i);
 let pageGrade='';
 try{pageGrade=new URL(source.url).pathname.match(/st(\d+)-sheet/i)?.[1]||''}catch{}
 // A Pivan sheet quote is accepted only when the grade is explicit and agrees with the source page.
 if(!grade||!pageGrade||grade[1]!==pageGrade)return null;
 const makerList=['فولاد مبارکه','اکسین','کاویان','آتیه','فولاد اصفهان','فولاد خرم آباد','فولاد خرم‌آباد'];
 const maker=makerList.find(name=>spec.includes(name))||'';
 const delivery=pivanText(source.delivery||'');
 const expectedUnit=source.measure_unit==='kg'?'کیلوگرم':source.measure_unit==='ton'?'تن':'';
 if(!maker||!delivery||!expectedUnit)return null;
 const wantedForm=isCoil?'رول':'برش خورده';
 const taxClass=source.tax_basis==='inc_vat'?'in-tax':'ex-tax';
 const matches=[];
 const html=String(body);
 for(const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const cells=[...match[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1]);
  if(cells.length>=8){
   // Current live Pivan rows have eight cells: dimensions, brand, form, delivery, unit, price, change, chart.
   const prefix=html.slice(0,match.index);
   const headings=[...prefix.matchAll(/data-table-name=["'][^"']*ضخامت\s*(\d+(?:\.\d+)?)/gi)];
   if(Number(headings.at(-1)?.[1])!==thickness)continue;
   const rowDims=pivanText(cells[0]),rowMaker=pivanText(cells[1]),form=pivanText(cells[2]),rowDelivery=pivanText(cells[3]),rowUnit=pivanText(cells[4]);
   if(!rowMaker.includes(maker))continue;
   if(!form.includes(wantedForm))continue;
   if(!rowDelivery.includes(delivery))continue;
   if(rowUnit!==expectedUnit)continue;
   const rowNumbers=(rowDims.match(/[0-9]+(?:\.[0-9]+)?/g)||[]).map(Number);
   if(isCoil){if(!rowNumbers.length||rowNumbers[0]!==width)continue;}
   else{
    if(rowNumbers.length<2||!length)continue;
    const expected=[width,length].sort((a,b)=>a-b),actual=rowNumbers.slice(0,2).sort((a,b)=>a-b);
    if(expected[0]!==actual[0]||expected[1]!==actual[1])continue;
   }
   const priceCell=cells[5];
   const preferred=[...priceCell.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)]
    .find(x=>(x[1].match(/\bclass=["']([^"']+)/i)?.[1]||'').split(/\s+/).includes(taxClass));
   // The live table exposes explicit in-tax/ex-tax spans; never infer tax basis from number order.
   const price=preferred?numericPrice(pivanText(preferred[2])):null;
   if(price)matches.push(price);
   continue;
  }
  if(cells.length===5){
   // Compatibility with intermediate five-column fixtures.
   const prefix=html.slice(0,match.index);
   const headings=[...pivanText(prefix).matchAll(/ورق\s*سیاه.{0,60}?ضخامت\s*(\d+(?:\.\d+)?)/gi)];
   if(Number(headings.at(-1)?.[1])!==thickness)continue;
   const rowMaker=pivanText(cells[0]),form=pivanText(cells[1]),rowDelivery=pivanText(cells[2]),rowUnit=pivanText(cells[3]);
   if(!rowMaker.includes(maker))continue;
   if(!form.includes(wantedForm))continue;
   if(!rowDelivery.includes(delivery))continue;
   if(rowUnit!==expectedUnit)continue;
   const priceCell=cells[4];
   const preferred=[...priceCell.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)]
    .find(x=>(x[1].match(/\bclass=["']([^"']+)/i)?.[1]||'').split(/\s+/).includes(taxClass));
   const price=preferred?numericPrice(pivanText(preferred[2])):null;
   if(price)matches.push(price);
   continue;
  }
  // Backward compatibility for the previously supported 7-column table format.
  if(cells.length<7)continue;
  const title=pivanText(cells[0]),rowDims=pivanText(cells[1]),rowMaker=pivanText(cells[2]),form=pivanText(cells[3]),rowDelivery=pivanText(cells[4]),rowUnit=pivanText(cells[5]);
  const titleThickness=title.match(/ورق\s*سیاه\s*-\s*(\d+(?:\.\d+)?)/i);
  if(!titleThickness||Number(titleThickness[1])!==thickness)continue;
  if(!form.includes(wantedForm))continue;
  if(maker&&!rowMaker.includes(maker)&&!title.includes(maker))continue;
  if(delivery&&!rowDelivery.includes(delivery))continue;
  if(rowUnit!==expectedUnit)continue;
  const rowNumbers=(rowDims.match(/\d+(?:\.\d+)?/g)||[]).map(Number);
  if(isCoil){if(!rowNumbers.length||rowNumbers[0]!==width)continue;}
  else{
   if(rowNumbers.length<2||!length)continue;
   const expected=[width,length].sort((a,b)=>a-b),actual=rowNumbers.slice(0,2).sort((a,b)=>a-b);
   if(expected[0]!==actual[0]||expected[1]!==actual[1])continue;
  }
  const spans=[...cells[6].matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)];
  const priceSpan=spans.find(x=>(x[1].match(/\bclass=["']([^"']+)/i)?.[1]||'').split(/\s+/).includes(taxClass));
  const price=numericPrice(priceSpan?pivanText(priceSpan[2]):'');
  if(price)matches.push(price);
 }
 return matches.length===1?matches[0]:null;
}
export { ADAPTERS };
