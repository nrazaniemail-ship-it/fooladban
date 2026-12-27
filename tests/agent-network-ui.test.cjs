const test=require('node:test');
const assert=require('node:assert/strict');
require('../core/agent-network.js');
require('../core/agent-network-ui.js');
const UI=globalThis.FooladbanAgentNetworkUI;
const now=Date.UTC(2026,11,27);
test('dashboard agent runner fails closed when fundamental source adapters are not connected',async()=>{
 const result=await UI.runProduct({id:'p1',name:'میلگرد آزمایشی',productKey:'rebar',market:'ایران',history:[]},'trader',now);
 assert.equal(result.status,'no_signal');
 assert.equal(result.action,'NO_SIGNAL');
 assert.ok(result.gate.missingAgents.includes('supply'));
 assert.ok(result.gate.missingAgents.includes('demand'));
 assert.equal(result.results.trading_opportunity.status,'blocked');
});
test('dashboard agent runner preserves procurement and industrial-sales routing',async()=>{
 for(const profile of ['procurement','industrial_sales']){
  const result=await UI.runProduct({id:'p2',name:'محصول آزمایشی',productKey:'billet',history:[]},profile,now);
  assert.equal(result.profile,profile);
  assert.equal(result.action,'NO_SIGNAL');
 }
});
