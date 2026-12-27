const test=require('node:test');
const assert=require('node:assert/strict');
require('../core/agent-network.js');
const Network=globalThis.FooladbanAgentNetwork,now=Date.UTC(2026,11,27);
const source=id=>({sourceId:id,observedAt:now-3600000,kind:'market_observation'});
function handlers({gate=true,decision='BUY',omit=[],future=false}={}){
 const ids=['market_context','supply','demand','cost','cross_commodity','event','fundamental_valuation','forecast_scenario','quality_gate','trading_opportunity','procurement_strategy','industrial_sales_strategy'],h={};
 for(const id of ids)h[id]=async()=>id==='quality_gate'?{passed:gate}:id==='trading_opportunity'||id.endsWith('_strategy')?{action:decision}:id==='market_context'?{market:'domestic'}:{evidence:[source(id==='supply'?'src-a':id==='demand'?'src-b':id)]};
 for(const id of omit)delete h[id];if(future)h.supply=async()=>({evidence:[{sourceId:'src-a',observedAt:now+86400000}]});return h;
}
test('plan selects a profile-specific strategist while sharing specialist analysts',()=>{assert.equal(Network.plan('trader').at(-1).id,'trading_opportunity');assert.equal(Network.plan('procurement').at(-1).id,'procurement_strategy');assert.equal(Network.plan('industrial_sales').at(-1).id,'industrial_sales_strategy');assert.throws(()=>Network.plan('unknown'),/unsupported_profile/)});
test('network produces a decision only after all analysts and evidence gate pass',async()=>{const r=await Network.run({now,profile:'trader',agents:handlers()});assert.equal(r.status,'decision_ready');assert.equal(r.action,'BUY');assert.equal(r.gate.passed,true);assert.ok(r.trace.some(x=>x.agent==='event'&&x.status==='completed'))});
test('missing specialist or failed quality gate safely returns NO_SIGNAL',async()=>{const a=await Network.run({now,agents:handlers({omit:['event']})}),b=await Network.run({now,agents:handlers({gate:false})});assert.equal(a.action,'NO_SIGNAL');assert.equal(a.status,'no_signal');assert.equal(b.action,'NO_SIGNAL');assert.equal(b.gate.passed,false)});
test('future evidence is rejected and blocks actionable decisions',async()=>{const r=await Network.run({now,agents:handlers({future:true})});assert.equal(r.action,'NO_SIGNAL');assert.equal(r.gate.passed,false);assert.equal(r.gate.rejectedEvidence[0].reason,'future_evidence')});
test('trader and procurement profiles route to distinct strategy agents',async()=>{const agents=handlers({decision:'BUY_NOW'}),a=await Network.run({now,profile:'trader',agents}),b=await Network.run({now,profile:'procurement',agents});assert.equal(a.results.trading_opportunity.output.action,'BUY_NOW');assert.equal(b.results.procurement_strategy.output.action,'BUY_NOW');assert.equal(a.profile,'trader');assert.equal(b.profile,'procurement')});
test('evidence validator rejects missing provenance and stale evidence',()=>{const r=Network.validateEvidence({evidence:[source('ok'),{observedAt:now},{sourceId:'old',observedAt:now-10*86400000}]},now,7*86400000);assert.equal(r.valid.length,1);assert.equal(r.rejected.length,2)});

test('decision strategist is never invoked when the quality gate rejects',async()=>{
 let invoked=false;
 const agents=handlers({gate:false});
 agents.trading_opportunity=async()=>{invoked=true;return{action:'BUY'}};
 const r=await Network.run({now,agents});
 assert.equal(invoked,false);
 assert.equal(r.results.trading_opportunity.status,'blocked');
 assert.equal(r.results.trading_opportunity.reason,'quality_gate_rejected');
});
