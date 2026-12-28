const STEEL_PRODUCTS = Object.freeze([
 'slab','billet-bloom','alloy-billet-bloom','long-sections','rebar','alloy-rebar','wire-rod','rail',
 'hot-rolled','hot-rolled-black-flat','hot-rolled-black-coil','black-sheet','cold-rolled','galvanized','tinplate','prepainted',
 'iron-ore-lump','iron-ore-fines','iron-concentrate','pellet','sponge-iron','hbi'
]);
const UPSTREAM_PRODUCTS = Object.freeze([
 'iron-ore-lump','iron-ore-fines','iron-concentrate','pellet','sponge-iron','hbi'
]);
const SEMI_FINISHED_PRODUCTS = Object.freeze(['slab','billet-bloom','alloy-billet-bloom','rebar','alloy-rebar','wire-rod']);

// Conservative keyword routing only creates candidate evidence; it never assigns price direction.
export const DEFAULT_EIA_PRODUCT_MAP = Object.freeze([
 {keyword:'natural gas',product_keys:STEEL_PRODUCTS},
 {keyword:'electricity',product_keys:STEEL_PRODUCTS},
 {keyword:'coking coal',product_keys:STEEL_PRODUCTS},
 {keyword:'coal',product_keys:STEEL_PRODUCTS},
 {keyword:'crude oil',product_keys:STEEL_PRODUCTS},
 {keyword:'iron ore',product_keys:UPSTREAM_PRODUCTS},
 {keyword:'steel production',product_keys:SEMI_FINISHED_PRODUCTS},
 {keyword:'steel mill',product_keys:STEEL_PRODUCTS},
 {keyword:'scrap metal',product_keys:SEMI_FINISHED_PRODUCTS},
 {keyword:'industrial energy',product_keys:STEEL_PRODUCTS}
]);
const FEEDS = Object.freeze([
 {id:'eia-today-in-energy',name:'U.S. Energy Information Administration — Today in Energy',url:'https://www.eia.gov/rss/todayinenergy.xml',host:'www.eia.gov',group:'eia',domain:'event'}
]);
function decodeXml(s=''){return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();}
function tag(block,name){const m=block.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'));return m?decodeXml(m[1]):'';}
function dateMs(value){const n=Date.parse(value);return Number.isFinite(n)?n:null;}
export function parseRss(xml,{now=Date.now(),maxItems=30}={}) {
 if(typeof xml!=='string'||xml.length>2_000_000||!/<(?:rss|feed)\b/i.test(xml))return [];
 const blocks=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(m=>m[1]);
 const entries=blocks.length?blocks:[...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].map(m=>m[1]);
 return entries.slice(0,maxItems).map(block=>{
  const title=tag(block,'title');
  const description=tag(block,'description')||tag(block,'summary')||tag(block,'content');
  const linkMatch=block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
  const link=tag(block,'link')||linkMatch?.[1]||'';
  const published=dateMs(tag(block,'pubDate')||tag(block,'published')||tag(block,'updated'));
  return {title,summary:description.slice(0,1600),url:link,published_at:published,observed_at:now};
 }).filter(x=>x.title&&x.url&&x.published_at&&x.published_at<=now+300000);
}
export function mapFeedItems(items,productMap,{now=Date.now()}={}) {
 const mappings=Array.isArray(productMap)?productMap:[];
 const out=[];
 for(const item of items){
  const hay=(item.title+' '+item.summary).toLowerCase();
  for(const rule of mappings){
   if(!rule||typeof rule.keyword!=='string'||!rule.keyword.trim()||!Array.isArray(rule.product_keys))continue;
   if(!hay.includes(rule.keyword.toLowerCase()))continue;
   for(const productKey of rule.product_keys){
    if(typeof productKey!=='string'||!productKey.trim())continue;
    out.push({product_key:productKey,domain:'event',source_id:'eia-today-in-energy',source_name:'U.S. Energy Information Administration — Today in Energy',source_url:item.url,independence_group:'eia',observed_at:item.observed_at,published_at:item.published_at,expires_at:item.published_at+14*86400000,confidence:0.55,payload:{title:item.title,summary:item.summary,feed:'eia-today-in-energy',mapping_keyword:rule.keyword,review_required:true}});
   }
  }
 }
 return out;
}
export async function collectEiaFeed({fetchImpl=fetch,productMap=[],now=Date.now()}={}) {
 const response=await fetchImpl(FEEDS[0].url,{headers:{accept:'application/rss+xml, application/xml, text/xml'},signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error('eia_feed_http_'+response.status);
 const xml=await response.text();
 const items=parseRss(xml,{now,maxItems:30});
 return {items,candidates:mapFeedItems(items,productMap,{now})};
}
export async function collectEiaCandidates(options={}) {
 const result=await collectEiaFeed(options);
 return result.candidates;
}
export {FEEDS};
