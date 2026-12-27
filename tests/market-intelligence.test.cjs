const test=require('node:test');
const assert=require('node:assert/strict');
require('../core/market-intelligence.js');
const MI=globalThis.FooladbanMarketIntelligence;
const DAY=864e5,now=Date.UTC(2026,11,27);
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
 const up=MI.evaluateInstrument({now,profile:'trader',observations:history({step:2}),drivers:[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}]});
 const down=MI.evaluateInstrument({now,profile:'trader',observations:history({start:200,step:-2}),drivers:[{changePct:12,sensitivity:-1,quality:1,observedAt:now-DAY}]});
 assert.equal(up.action,'buy');assert.equal(down.action,'sell');
});
test('procurement and industrial sales apply distinct decision policies',()=>{
 const observations=history({step:2}),drivers=[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}];
 assert.equal(MI.evaluateInstrument({now,profile:'procurement',observations,drivers}).action,'buy_now');
 assert.equal(MI.evaluateInstrument({now,profile:'industrial_sales',observations,drivers}).action,'defer_sale');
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
 const a={instrument:{id:'A'},observations:history({step:2}),drivers:[{changePct:12,sensitivity:1,quality:1,observedAt:now-DAY}]};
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
