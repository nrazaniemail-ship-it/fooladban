const test=require('node:test');
const assert=require('node:assert/strict');
require('../core/event-intelligence.js');
const EI=globalThis.FooladbanEventIntelligence;
const now=Date.UTC(2026,11,27);
function event(overrides={}){return{ id:'e1',title:'Major steel mill production outage',sourceName:'Trusted Industry News',sourceUrl:'https://news.example.com/story/1',publishedAt:now-3600000,occurredAt:now-7200000,status:'confirmed',category:'supply_outage',region:'Iran',productKeys:['billet','rebar'],impactDirection:'up',severity:4,confidence:.9,sourceTrust:.95,exposure:.8,expiresAt:now+7*864e5,...overrides}}
test('only confirmed, sourced, current events with explicit product exposure are accepted',()=>{
 assert.equal(EI.normalizeEvent(event(),now).ok,true);
 assert.equal(EI.normalizeEvent(event({status:'unverified'}),now).reason,'event_not_confirmed');
 assert.equal(EI.normalizeEvent(event({sourceUrl:'http://news.example.com/x'}),now).reason,'invalid_source_url');
 assert.equal(EI.normalizeEvent(event({productKeys:[]}),now).reason,'missing_product_exposure');
});
test('future, stale and expired events are rejected',()=>{
 assert.equal(EI.normalizeEvent(event({publishedAt:now+1000}),now).reason,'invalid_publication_time');
 assert.equal(EI.normalizeEvent(event({publishedAt:now-40*864e5}),now).reason,'event_too_old');
 assert.equal(EI.normalizeEvent(event({expiresAt:now-1}),now).reason,'event_expired');
});
test('impact is derived from bounded severity, exposure, confidence and source trust',()=>{
 const r=EI.normalizeEvent(event(),now);assert.equal(r.ok,true);
 assert.ok(r.event.impact>0&&r.event.impact<=1);
 assert.equal(EI.normalizeEvent(event({severity:9}),now).reason,'invalid_severity');
 assert.equal(EI.normalizeEvent(event({confidence:2}),now).reason,'invalid_confidence');
});
test('negative and positive event directions remain explicit',()=>{
 const up=EI.normalizeEvent(event(),now).event;
 const down=EI.normalizeEvent(event({impactDirection:'down'}),now).event;
 assert.ok(up.impact>0);assert.ok(down.impact<0);
});
test('events are scoped to declared product exposures and deduplicated',()=>{
 const a=event(),b=event({id:'e2',sourceName:'Second Source',sourceUrl:'https://other.example.net/report'});
 const rows=EI.aggregate([a,b], 'billet',now);
 assert.equal(rows.count,1);assert.equal(rows.evidence[0].corroborationCount,2);
 assert.equal(EI.aggregate([a,b],'ore',now).count,0);
});
test('unverified events can never contribute to a product impact',()=>{
 const r=EI.aggregate([event({status:'unverified'})],'billet',now);
 assert.equal(r.count,0);assert.equal(r.value,null);
});
test('same-source duplicate copies do not manufacture corroboration',()=>{
 const a=event(),b=event({id:'e2',sourceUrl:'https://news.example.com/story/2'});
 const r=EI.aggregate([a,b],'billet',now);
 assert.equal(r.evidence[0].corroborationCount,1);
});
test('mixed and neutral events do not create directional bias',()=>{
 const a=event({impactDirection:'mixed'}),b=event({impactDirection:'neutral'});
 const r=EI.aggregate([a,b],'billet',now);
 assert.equal(r.value,0);
});
test('malformed product-specific event data fails closed',()=>{
 const r=EI.aggregate([event({exposure:0})],'billet',now);
 assert.equal(r.count,0);assert.equal(r.value,null);
});
