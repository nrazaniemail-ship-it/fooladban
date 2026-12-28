(function(root){
 'use strict';
 const entries={
  slab:{marketName:'اسلب (تختال)',aliases:['اسلب','تختال','اسلب تختال','اسلب فولادی'],requires:['producer','dimensions','grade']},
  'billet-bloom':{marketName:'شمش بلوم / شمش بیلت',aliases:['شمش بلوم','بلوم','شمش بیلت','بیلت','بلوم و بیلت','بلوم و بیلت فولادی'],requires:['variant','producer','dimensions','grade'],ambiguous:true,variants:{bloom:['شمش بلوم','بلوم'],billet:['شمش بیلت','بیلت']}},
  'alloy-billet-bloom':{marketName:'شمش بلوم / شمش بیلت آلیاژی',aliases:['شمش بلوم آلیاژی','بلوم آلیاژی','شمش بیلت آلیاژی','بیلت آلیاژی','بلوم و بیلت فولاد آلیاژی'],requires:['variant','producer','dimensions','grade'],ambiguous:true,variants:{bloom:['شمش بلوم آلیاژی','بلوم آلیاژی'],billet:['شمش بیلت آلیاژی','بیلت آلیاژی']}},
  'long-sections':{marketName:'مقاطع طویل فولادی',aliases:['مقاطع طویل','تیرآهن','ناودانی','نبشی'],requires:['subtype','producer','dimensions','grade'],ambiguous:true,variants:{beam:['تیرآهن'],channel:['ناودانی'],angle:['نبشی']}},
  rebar:{marketName:'میلگرد',aliases:['میلگرد','میلگرد آجدار','میلگرد ساده','میلگرد صنعتی'],requires:['grade','diameter','producer']},
  'alloy-rebar':{marketName:'میلگرد آلیاژی',aliases:['میلگرد آلیاژی','میلگرد فولاد آلیاژی'],requires:['grade','diameter','producer']},
  'wire-rod':{marketName:'سیم فولادی / مفتول',aliases:['سیم فولادی','مفتول','وایرراد','wire rod'],requires:['grade','diameter','producer']},
  rail:{marketName:'ریل',aliases:['ریل','ریل راه‌آهن','ریل فولادی'],requires:['profile','grade','producer']},
  'hot-rolled':{marketName:'ورق گرم',aliases:['ورق گرم','ورق سیاه','ورق گرم سیاه','ورق نورد گرم'],requires:['form','thickness','width','producer'],ambiguous:true},
  'hot-rolled-black-flat':{marketName:'ورق گرم تخت (شیت)',aliases:['ورق گرم تخت','ورق سیاه تخت','ورق سیاه شیت','ورق گرم (سیاه) تخت','ورق گرم ورقی'],requires:['thickness','width','length','grade','producer','delivery','taxBasis']},
  'hot-rolled-black-coil':{marketName:'ورق گرم کلاف (رول)',aliases:['ورق گرم کلاف','ورق سیاه کلاف','ورق سیاه رول','ورق گرم رول','کلاف گرم'],requires:['thickness','width','grade','producer','delivery','taxBasis']},
  'black-sheet':{marketName:'ورق سیاه (عنوان عمومی)',aliases:['ورق سیاه','ورق گرم سیاه'],requires:['form','thickness','width','producer'],ambiguous:true},
  'cold-rolled':{marketName:'ورق سرد',aliases:['ورق سرد','ورق روغنی','ورق نورد سرد'],requires:['thickness','width','form','producer']},
  'galvanized':{marketName:'ورق گالوانیزه',aliases:['ورق گالوانیزه','ورق گالوانیزه گرم'],requires:['thickness','width','coating','producer']},
  'tinplate':{marketName:'ورق قلع‌اندود',aliases:['ورق قلع اندود','ورق قلع‌اندود','ورق تین‌پلیت','tinplate'],requires:['thickness','width','coating','producer']},
  'prepainted':{marketName:'ورق رنگی',aliases:['ورق رنگی','ورق پیش‌رنگ‌شده','ورق رنگی گالوانیزه'],requires:['thickness','width','color','producer']},
  'iron-ore-lump':{marketName:'سنگ‌آهن کلوخه',aliases:['سنگ آهن کلوخه','سنگ‌آهن کلوخه','کلوخه سنگ آهن'],requires:['grade','producer']},
  'iron-ore-fines':{marketName:'سنگ‌آهن دانه‌بندی',aliases:['سنگ آهن دانه بندی','سنگ‌آهن دانه‌بندی','دانه‌بندی سنگ آهن'],requires:['grade','producer']},
  'iron-concentrate':{marketName:'کنسانتره سنگ‌آهن',aliases:['کنسانتره سنگ آهن','کنسانتره سنگ‌آهن'],requires:['fe','grade','producer']},
  pellet:{marketName:'گندله سنگ‌آهن',aliases:['گندله','گندله سنگ آهن','گندله سنگ‌آهن'],requires:['fe','grade','producer']},
  'sponge-iron':{marketName:'آهن اسفنجی',aliases:['آهن اسفنجی','DRI'],requires:['fe','producer']},
  hbi:{marketName:'بریکت آهن اسفنجی (HBI)',aliases:['بریکت آهن اسفنجی','بریکت گرم','HBI'],requires:['fe','producer']}
 };
 function normalize(v){return String(v??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[ۀة]/g,'ه').replace(/[\u064b-\u065f\u0670]/g,'').replace(/[أإٱ]/g,'ا').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase().replace(/[\u200c\u200f\u200e]/g,' ').replace(/[()\[\]{}،,؛;:_/\\|+\-]/g,' ').replace(/[×*]/g,' x ').replace(/\s+/g,' ').trim()}
 function identify(observedName,attrs={}){const hits=[],ambiguous=[];for(const key of Object.keys(entries)){const result=match(key,observedName,attrs);if(result.matched)hits.push({key,...result});else if(['ambiguous_product_identity','multiple_market_variants'].includes(result.reason))ambiguous.push(key)}const complete=hits.filter(x=>x.fullySpecified);if(complete.length){const ranked=complete.map(x=>({...x,specificity:String(x.matchedAlias||'').length}));const best=Math.max(...ranked.map(x=>x.specificity));const winners=ranked.filter(x=>x.specificity===best);if(winners.length===1){const {specificity,...winner}=winners[0];return{...winner,ambiguous:false}}return{matched:false,reason:'multiple_product_families',candidates:winners.map(x=>x.key)}}if(hits.length===1)return{...hits[0],ambiguous:!!entries[hits[0].key].ambiguous&&!hits[0].variant};return{matched:false,reason:(hits.length||ambiguous.length)?'ambiguous_product_identity':'unrecognized_market_name',candidates:[...hits.map(x=>x.key),...ambiguous]}}
 function describe(key){const x=entries[String(key||'')];return x?{key:String(key),marketName:x.marketName,aliases:[...x.aliases],requires:[...x.requires],ambiguous:!!x.ambiguous}:null}
 function match(key,observedName,attrs={}){const x=entries[String(key||'')];if(!x)return{matched:false,reason:'unknown_product_key'};const n=normalize(observedName);if(!n)return{matched:false,reason:'empty_market_name'};const aliases=x.aliases.map(normalize);const alias=aliases.find(a=>n===a||n.startsWith(a+' ')||n.endsWith(' '+a));if(!alias)return{matched:false,reason:'market_name_mismatch'};let variant=null;if(x.variants){const found=Object.entries(x.variants).filter(([v,list])=>list.map(normalize).some(a=>n===a||n.startsWith(a+' ')||n.endsWith(' '+a)));if(found.length>1)return{matched:false,reason:'multiple_market_variants',variants:found.map(([v])=>v)};if(found.length===1)variant=found[0][0]}
  if(x.ambiguous&&!variant)return{matched:false,reason:'ambiguous_product_identity',variant:null,missing:x.requires.filter(k=>!String(attrs[k]??'').trim())};
  const missing=x.requires.filter(k=>((k==='variant'||k==='subtype')?!variant:!String(attrs[k]??'').trim()));
  return{matched:true,marketName:x.marketName,matchedAlias:alias,variant,missing,fullySpecified:missing.length===0,requires:[...x.requires]};
 }
 root.FooladbanMarketIdentity={normalize,describe,match,identify,keys:()=>Object.keys(entries)};
})(typeof window!=='undefined'?window:globalThis);
