const test=require('node:test');
const assert=require('node:assert/strict');
let parseRss,mapFeedItems,collectEiaFeed,DEFAULT_EIA_PRODUCT_MAP;
test.before(async()=>({parseRss,mapFeedItems,collectEiaFeed,DEFAULT_EIA_PRODUCT_MAP}=await import('../workers/evidence-feeds.js')));
test('parses RSS safely and keeps source publication time',()=>{
 const now=Date.parse('2026-12-27T00:00:00Z');
 const xml='<rss><channel><item><title>Natural gas supply update</title><link>https://www.eia.gov/todayinenergy/detail.php?id=1</link><pubDate>Sat, 26 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[Supply &amp; prices]]></description></item></channel></rss>';
 const rows=parseRss(xml,{now});
 assert.equal(rows.length,1);assert.equal(rows[0].title,'Natural gas supply update');assert.equal(rows[0].published_at,Date.parse('2026-12-26T10:00:00Z'));assert.match(rows[0].summary,/Supply & prices/);
});
test('rejects malformed, oversized and future-dated feed items',()=>{
 assert.deepEqual(parseRss('not xml'),[]);
 assert.deepEqual(parseRss('<rss>'+('x'.repeat(2_000_001))+'</rss>'),[]);
 const future='<rss><item><title>Future</title><link>https://www.eia.gov/x</link><pubDate>Mon, 28 Dec 2026 00:00:00 GMT</pubDate></item></rss>';
 assert.equal(parseRss(future,{now:Date.parse('2026-12-27T00:00:00Z')}).length,0);
});
test('maps only explicit product keywords and emits candidate-shaped neutral evidence',()=>{
 const items=[{title:'Natural gas supply update',summary:'Storage report',url:'https://www.eia.gov/x',published_at:1000,observed_at:2000}];
 const rows=mapFeedItems(items,[{keyword:'natural gas',product_keys:['dri','rebar']}],{now:2000});
 assert.equal(rows.length,2);assert.equal(rows[0].domain,'event');assert.equal(rows[0].confidence,0.55);assert.equal(rows[0].payload.review_required,true);assert.equal('direction' in rows[0].payload,false);
 assert.equal(mapFeedItems(items,[],{now:2000}).length,0);
});

test('ships a conservative EIA keyword map for steel-chain products',()=>{
 assert.ok(DEFAULT_EIA_PRODUCT_MAP.length>=8);
 const naturalGas=DEFAULT_EIA_PRODUCT_MAP.find(x=>x.keyword==='natural gas');
 const ironOre=DEFAULT_EIA_PRODUCT_MAP.find(x=>x.keyword==='iron ore');
 assert.ok(naturalGas.product_keys.includes('rebar'));
 assert.ok(naturalGas.product_keys.includes('hot-rolled-black-coil'));
 assert.ok(ironOre.product_keys.includes('iron-concentrate'));
 assert.equal(ironOre.product_keys.includes('rebar'),false);
 const rows=mapFeedItems([{title:'Natural gas outlook',summary:'',url:'https://www.eia.gov/x',published_at:1000,observed_at:2000}],DEFAULT_EIA_PRODUCT_MAP,{now:2000});
 assert.ok(rows.length>0);
 assert.ok(rows.every(x=>x.domain==='event'&&x.payload.review_required===true&&!('direction' in x.payload)));
});

test('collects parsed-feed and candidate counts without live network access',async()=>{
 const xml='<rss><item><title>Natural gas update</title><link>https://www.eia.gov/x</link><pubDate>Sat, 26 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Unrelated update</title><link>https://www.eia.gov/y</link><pubDate>Sat, 26 Dec 2026 11:00:00 GMT</pubDate></item></rss>';
 const result=await collectEiaFeed({fetchImpl:async()=>new Response(xml,{status:200,headers:{'content-type':'application/rss+xml'}}),productMap:[{keyword:'natural gas',product_keys:['rebar']}],now:Date.parse('2026-12-27T00:00:00Z')});
 assert.equal(result.items.length,2);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].product_key,'rebar');
});
