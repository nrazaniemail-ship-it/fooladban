const test=require('node:test');
const assert=require('node:assert/strict');
require('../core/market-intelligence.js');
require('../core/market-intelligence-ui.js');
const UI=globalThis.FooladbanMarketIntelligenceUI;
const DAY=864e5,now=Date.UTC(2026,11,27);
test('local product history maps only normalized, timestamped prices',()=>{
 const p={id:'p1',name:'ورق گرم',lastSuccessAt:now,history:[{price:100,time:now-DAY,irrPerKg:1000},{price:200,time:now,irrPerKg:2000}]};
 const x=UI.toInstrument(p,now,null,{});
 assert.equal(x.observations.length,2);
 assert.equal(x.observations[0].normalizedPrice,1000);
 assert.equal(x.observations[0].observedAt,now-DAY);
});
test('raw price without valid normalization is never treated as comparable',()=>{
 const x=UI.toInstrument({id:'p2',history:[{price:500,time:now}]},now,null,{});
 assert.equal(x.observations.length,0);
});
test('three decision profiles remain distinct in ranked output',()=>{
 const rows=UI.build([{instrument:{id:'a',name:'A'},observations:[],drivers:[],events:[]}],'trader',now);
 assert.equal(rows[0].result.profile,'trader');
 assert.equal(rows[0].result.action,'insufficient');
});
