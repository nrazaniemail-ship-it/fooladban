const test=require('node:test');
const assert=require('node:assert/strict');
require('../core/event-intelligence.js');
require('../core/market-intelligence.js');
const MI=globalThis.FooladbanMarketIntelligence;
const DAY=864e5,now=Date.UTC(2026,11,27);
const validation={passed:true,modelVersion:'baseline-v1',sampleSize:40,beatsBaseline:true,hitRate:.62,maxDrawdownPct:10,testedAt:now-DAY};
function history({days=70,count=15,start=100,step=1,age=1}={}){
 return Array.from({length:count},(_,i)=>({id:'o'+i,sourceId:'s1',normalizedPrice:start+i*step,observedAt:now-(days-(days/(count-1))*i)*DAY,fetchedAt:now-age*3600000,sourceQuality:.95}));
}
test('insufficient history abstains instead of inventing a signal',()=>{
 const r=MI.evaluateInstrument({now,observations:history({count:5})});
 assert.equal(r.action,'insufficient');assert.equal(r.score,null);
});
test('stale prices block a signal even when the price history is long',()=>{
 const rows=history();rows[rows.length-1].fetchedAt=now-5*DAY;
 const r=MI.evaluateInstrument({now,observations:rows});
 assert.equal(r.action,'insufficient');assert.match(r.reasons.join(' '),/تازگی/);
});
test('trader profile maps positive evidence to buy and negative evidence to sell',()=>{
 const up=MI.evaluateInstrument({now,profile:'trader',observations:history({step:2}),drivers:[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}],validation});
 const down=MI.evaluateInstrument({now,profile:'trader',observations:history({start:200,step:-2}),drivers:[{changePct:12,sensitivity:-1,quality:1,observedAt:now-DAY}],validation});
 assert.equal(up.action,'buy');assert.equal(down.action,'sell');
});
test('procurement and industrial sales apply distinct decision policies',()=>{
 const observations=history({step:2}),drivers=[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}];
 assert.equal(MI.evaluateInstrument({now,profile:'procurement',observations,drivers,validation}).action,'buy_now');
 assert.equal(MI.evaluateInstrument({now,profile:'industrial_sales',observations,drivers,validation}).action,'defer_sale');
});
test('price history alone is not enough to issue a trade signal',()=>{
 const r=MI.evaluateInstrument({now,profile:'trader',observations:history({step:2})});
 assert.equal(r.action,'insufficient');assert.ok(r.reasons.some(x=>x.includes('شواهد مستقل')));
});
test('stale external drivers are excluded and explicitly disclosed',()=>{
 const observations=history({step:2}),drivers=[{changePct:15,sensitivity:1,quality:1,observedAt:now-20*DAY}];
 const r=MI.evaluateInstrument({now,observations,drivers});
 assert.equal(r.factors.supplyDemandAndCommodities,null);
 assert.ok(r.reasons.some(x=>x.includes('محرک‌های بیرونی')));
});
test('ranking is deterministic and keeps unsupported instruments below supported opportunities',()=>{
 const a={instrument:{id:'A'},observations:history({step:2}),drivers:[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}],validation};
 const b={instrument:{id:'B'},observations:history({count:3})};
 const rows=MI.rankOpportunities([b,a],{now,profile:'trader'});
 assert.equal(rows[0].instrumentId,'A');assert.equal(rows[1].action,'insufficient');
});

test('future-dated observations are excluded from the market history',()=>{
 const rows=history({step:2});
 rows.push({id:'future',sourceId:'s1',normalizedPrice:9999,observedAt:now+DAY,fetchedAt:now+DAY,sourceQuality:1});
 const r=MI.evaluateInstrument({now,observations:rows,drivers:[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}]});
 assert.equal(r.quality.observations,15);
 assert.equal(r.quality.priceAgeMs,3600000);
});

test('missing or weak model validation blocks every trade signal',()=>{
 const observations=history({step:2}),drivers=[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}];
 const missing=MI.evaluateInstrument({now,observations,drivers});
 const weak=MI.evaluateInstrument({now,observations,drivers,validation:{...validation,beatsBaseline:false}});
 assert.equal(missing.action,'insufficient');
 assert.equal(weak.action,'insufficient');
 assert.ok(missing.reasons.some(x=>x.includes('بازآزمایی معتبر')));
});
test('null driver values do not count as market evidence',()=>{
 const observations=history({step:2}),drivers=[{changePct:null,sensitivity:1,quality:1,observedAt:now-DAY}];
 const r=MI.evaluateInstrument({now,observations,drivers,validation});
 assert.equal(r.factors.supplyDemandAndCommodities,null);
 assert.equal(r.action,'insufficient');
});
test('expired or future backtests are rejected',()=>{
 const observations=history({step:2}),drivers=[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}];
 const expired=MI.evaluateInstrument({now,observations,drivers,validation:{...validation,testedAt:now-60*DAY}});
 const future=MI.evaluateInstrument({now,observations,drivers,validation:{...validation,testedAt:now+DAY}});
 assert.equal(expired.action,'insufficient');
 assert.equal(future.action,'insufficient');
});

test('unverified or unscoped events cannot influence a decision engine result',()=>{
 const observations=history({step:2}),drivers=[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}];
 const raw={title:'Major steel mill production outage',sourceName:'Trusted News',sourceUrl:'https://news.example.com/story',publishedAt:now-DAY,occurredAt:now-DAY,status:'unverified',category:'supply_outage',region:'Iran',productKeys:['steel-billet'],impactDirection:'up',severity:5,confidence:1,sourceTrust:1,exposure:1};
 const r=MI.evaluateInstrument({now,instrument:{id:'b',productKey:'steel-billet'},observations,drivers,events:[raw],validation});
 assert.equal(r.factors.events,null);
 assert.equal(r.eventEvidence,undefined);
});
test('confirmed events affect only explicitly mapped product keys',()=>{
 const observations=history({step:2}),drivers=[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}];
 const raw={title:'Major steel mill production outage',sourceName:'Trusted News',sourceUrl:'https://news.example.com/story',publishedAt:now-DAY,occurredAt:now-DAY,status:'confirmed',category:'supply_outage',region:'Iran',productKeys:['steel-billet'],impactDirection:'up',severity:5,confidence:1,sourceTrust:1,exposure:1};
 const a=MI.evaluateInstrument({now,instrument:{id:'b',productKey:'steel-billet'},observations,drivers,events:[raw],validation});
 const b=MI.evaluateInstrument({now,instrument:{id:'r',productKey:'rebar'},observations,drivers,events:[raw],validation});
 assert.ok(a.factors.events>0);assert.equal(b.factors.events,null);
 assert.equal(a.eventEvidence.length,1);
});
