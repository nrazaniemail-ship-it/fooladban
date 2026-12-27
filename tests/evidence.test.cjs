const test=require('node:test');
const assert=require('node:assert/strict');
let normalizeEvidence;
test.before(async()=>{({normalizeEvidence}=await import('../workers/evidence.js'));});
const base={product_key:'rebar16',domain:'supply',source_id:'src-a',source_name:'Official bulletin',source_url:'https://data.example.com/report/1',independence_group:'official-statistics',observed_at:1700000000000,confidence:0.9,payload:{tonnes:1200}};
test('accepts traceable evidence as candidate only',()=>{
 const r=normalizeEvidence(base,{allowedHosts:['data.example.com'],now:1700000001000});
 assert.equal(r.ok,true);assert.equal(r.evidence.status,'candidate');assert.equal(r.evidence.independence_group,'official-statistics');
});
test('rejects unapproved hosts and insecure URLs',()=>{
 assert.equal(normalizeEvidence({...base,source_url:'https://evil.example/report'},{allowedHosts:['data.example.com']}).reason,'source_url_not_allowlisted');
 assert.equal(normalizeEvidence({...base,source_url:'http://data.example.com/report'},{allowedHosts:['data.example.com']}).reason,'source_url_not_allowlisted');
});
test('rejects future, stale-format, invalid-confidence and oversized payloads',()=>{
 assert.equal(normalizeEvidence({...base,observed_at:1800000000000},{allowedHosts:['data.example.com'],now:1700000000000}).reason,'invalid_observed_at');
 assert.equal(normalizeEvidence({...base,confidence:1.1},{allowedHosts:['data.example.com']}).reason,'invalid_confidence');
 assert.equal(normalizeEvidence({...base,payload:{text:'x'.repeat(17000)}},{allowedHosts:['data.example.com']}).reason,'payload_too_large');
});
test('rejects unknown domains and missing independence group',()=>{
 assert.equal(normalizeEvidence({...base,domain:'price_signal'},{allowedHosts:['data.example.com']}).reason,'invalid_domain');
 assert.equal(normalizeEvidence({...base,independence_group:''},{allowedHosts:['data.example.com']}).reason,'source_identity_required');
});
