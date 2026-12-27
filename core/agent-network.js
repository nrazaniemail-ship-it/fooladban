(function(root,factory){root.FooladbanAgentNetwork=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){'use strict';
/* Deterministic multi-agent orchestration boundary. Specialist agents are injected
   adapters around domain engines/providers; this module owns contracts, scheduling,
   evidence quality and decision-policy isolation. It does not call an LLM or trade. */
const DAY=864e5,PROFILES=Object.freeze(['trader','procurement','industrial_sales']);
const SPECS=Object.freeze([
{id:'market_context',role:'Market context coordinator',dependsOn:[],phase:'context'},
{id:'supply',role:'Supply analyst',dependsOn:['market_context'],phase:'analysis'},
{id:'demand',role:'Demand analyst',dependsOn:['market_context'],phase:'analysis'},
{id:'cost',role:'Cost and landed-cost analyst',dependsOn:['market_context'],phase:'analysis'},
{id:'cross_commodity',role:'Cross-commodity analyst',dependsOn:['market_context'],phase:'analysis'},
{id:'event',role:'Event intelligence analyst',dependsOn:['market_context'],phase:'analysis'},
{id:'fundamental_valuation',role:'Fundamental valuation analyst',dependsOn:['supply','demand','cost','cross_commodity','event'],phase:'synthesis'},
{id:'forecast_scenario',role:'Forecast and scenario analyst',dependsOn:['fundamental_valuation'],phase:'synthesis'},
{id:'quality_gate',role:'Evidence and risk gate',dependsOn:['supply','demand','cost','cross_commodity','event','fundamental_valuation','forecast_scenario'],phase:'governance'},
{id:'trading_opportunity',role:'Trader opportunity strategist',dependsOn:['quality_gate'],phase:'decision',profile:'trader'},
{id:'procurement_strategy',role:'Procurement strategist',dependsOn:['quality_gate'],phase:'decision',profile:'procurement'},
{id:'industrial_sales_strategy',role:'Industrial sales strategist',dependsOn:['quality_gate'],phase:'decision',profile:'industrial_sales'}
]);
const byId=Object.freeze(Object.fromEntries(SPECS.map(x=>[x.id,x])));
const isoTime=x=>{const n=typeof x==='number'?x:Date.parse(x);return Number.isFinite(n)&&n>0?n:NaN};
const freezeCopy=x=>{if(Array.isArray(x))return Object.freeze(x.map(freezeCopy));if(x&&typeof x==='object'){const o={};for(const [k,v] of Object.entries(x))o[k]=freezeCopy(v);return Object.freeze(o)}return x};
function plan(profile='trader'){
 if(!PROFILES.includes(profile))throw new Error('unsupported_profile');
 const decision={trader:'trading_opportunity',procurement:'procurement_strategy',industrial_sales:'industrial_sales_strategy'}[profile];
 return [...SPECS.filter(x=>x.id!=='procurement_strategy'&&x.id!=='industrial_sales_strategy'&&x.id!=='trading_opportunity'),byId[decision]];
}
function validateEvidence(output,now,maxAgeMs){
 const evidence=Array.isArray(output&&output.evidence)?output.evidence:[],valid=[],rejected=[];
 for(const item of evidence){const observedAt=isoTime(item&&item.observedAt),sourceId=String(item&&item.sourceId||'').trim();
  if(!sourceId||!Number.isFinite(observedAt)||observedAt>now||now-observedAt>maxAgeMs){rejected.push({sourceId:sourceId||null,reason:!sourceId?'missing_source':!Number.isFinite(observedAt)?'invalid_timestamp':observedAt>now?'future_evidence':'stale_evidence'});continue}
  valid.push({...item,sourceId,observedAt});
 }return{valid,rejected};
}
async function run(options={}){
 const profile=options.profile||'trader';if(!PROFILES.includes(profile))throw new Error('unsupported_profile');
 const now=isoTime(options.now)||Date.now(),maxAgeMs=Number.isFinite(options.maxEvidenceAgeMs)?options.maxEvidenceAgeMs:7*DAY,handlers=options.agents||{},results={},trace=[],errors=[];
 const nodes=plan(profile);
 for(const node of nodes){
  if(node.phase==='analysis'){
   const pending=nodes.filter(n=>n.phase==='analysis'&&n.dependsOn.every(d=>results[d]&&results[d].status==='completed')&&!results[n.id]);
   const context=freezeCopy({input:options.input||{},results:{...results},now,profile});
   const batch=await Promise.all(pending.map(async n=>{const handler=handlers[n.id];if(typeof handler!=='function')return[n.id,{status:'unavailable',output:null}];
    try{return[n.id,{status:'completed',output:await handler(context)}]}catch(error){return[n.id,{status:'failed',error:String(error&&error.message||error)}]}}));
   for(const [id,result] of batch){results[id]=result;trace.push({agent:id,status:result.status});if(result.status==='failed')errors.push({agent:id,error:result.error})}
   continue;
  }
  const missing=node.dependsOn.filter(id=>!results[id]||results[id].status!=='completed');
  if(missing.length){results[node.id]={status:'blocked',missing};trace.push({agent:node.id,status:'blocked'});continue}
  if(node.phase==='decision'&&results.quality_gate?.output?.passed!==true){results[node.id]={status:'blocked',reason:'quality_gate_rejected'};trace.push({agent:node.id,status:'blocked'});continue}
  const handler=handlers[node.id];if(typeof handler!=='function'){results[node.id]={status:'unavailable'};trace.push({agent:node.id,status:'unavailable'});continue}
  const context=freezeCopy({input:options.input||{},results:{...results},now,profile});
  try{results[node.id]={status:'completed',output:await handler(context)};trace.push({agent:node.id,status:'completed'})}
  catch(error){results[node.id]={status:'failed',error:String(error&&error.message||error)};errors.push({agent:node.id,error:results[node.id].error});trace.push({agent:node.id,status:'failed'})}
 }
 const evidence=[],rejectedEvidence=[];
 for(const id of ['supply','demand','cost','cross_commodity','event','fundamental_valuation','forecast_scenario']){const r=results[id];if(!r||r.status!=='completed')continue;const checked=validateEvidence(r.output,now,maxAgeMs);evidence.push(...checked.valid.map(e=>({...e,agent:id})));rejectedEvidence.push(...checked.rejected.map(e=>({...e,agent:id})))}
 const required=['supply','demand','cost','cross_commodity','event','fundamental_valuation','forecast_scenario'],missingAgents=required.filter(id=>!results[id]||results[id].status!=='completed'),uniqueSources=new Set(evidence.map(e=>e.sourceId)),minSources=Number.isInteger(options.minIndependentSources)?options.minIndependentSources:2;
 const gatePasses=missingAgents.length===0&&uniqueSources.size>=minSources&&rejectedEvidence.length===0&&results.quality_gate?.status==='completed'&&results.quality_gate.output?.passed===true;
 const decisionId={trader:'trading_opportunity',procurement:'procurement_strategy',industrial_sales:'industrial_sales_strategy'}[profile],decision=results[decisionId];
 const actionable=gatePasses&&decision?.status==='completed'&&decision.output&&decision.output.action&&decision.output.action!=='NO_SIGNAL'&&decision.output.action!=='insufficient';
 return Object.freeze({profile,asOf:now,status:actionable?'decision_ready':'no_signal',action:actionable?decision.output.action:'NO_SIGNAL',decision:actionable?decision.output:null,
 gate:{passed:gatePasses,independentSources:uniqueSources.size,minimumSources:minSources,missingAgents,rejectedEvidence,qualityGate:results.quality_gate?.output||null},
 evidence,results,trace,errors,policyVersion:String(options.policyVersion||'fooladban-agent-policy-v1')});
}
return{run,plan,specs:SPECS,profiles:PROFILES,validateEvidence};
});
