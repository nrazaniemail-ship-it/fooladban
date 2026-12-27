const test=require('node:test');
const assert=require('node:assert/strict');
let parseRss,mapFeedItems;
test.before(async()=>({parseRss,mapFeedItems}=await import('../workers/evidence-feeds.js')));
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
