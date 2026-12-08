const test=require('node:test'),assert=require('node:assert/strict');
require('../core/ime-board.js');const I=globalThis.FooladbanIME;
test('terms are trimmed, deduped and capped',()=>{assert.deepEqual(I.cleanTerms(' ورق گرم، میلگرد ,ورق گرم\n'),['ورق گرم','میلگرد']);assert.equal(I.cleanTerms(Array(20).fill(0).map((_,i)=>'t'+i)).length,8)});
test('bridge URL must be https or a local-network http address',()=>{
 assert.equal(I.cleanUrl('https://b.example.com/'),'https://b.example.com');
 assert.equal(I.cleanUrl('http://127.0.0.1:8787'),'http://127.0.0.1:8787');
 assert.equal(I.cleanUrl('http://192.168.1.5:8787/'),'http://192.168.1.5:8787');
 assert.equal(I.cleanUrl('http://evil.example.com'),'');assert.equal(I.cleanUrl('javascript:alert(1)'),'');assert.equal(I.cleanUrl(''),'')});
test('Rial per kg is shown as Toman',()=>{assert.match(I.priceLabel(1305425,'تن'),/تومان\/کیلوگرم/);assert.equal(I.priceLabel(0,'تن'),'—');assert.match(I.priceLabel(5000,'عدد'),/ریال\/عدد/)});
test('summarize computes change, range and volume',()=>{
 const s=I.summarize({symbol:'X',commodity:'ورق گرم',unit:'تن',days:[{date:'1405/08/06',low:90,high:110,avg:100,volume:10},{date:'1405/08/03',low:95,high:99,avg:98,volume:5},{date:'1405/08/09',low:100,high:120,avg:110,volume:7}]});
 assert.equal(s.date,'1405/08/09');assert.equal(s.avg,110);assert.ok(Math.abs(s.change1-10)<1e-9);assert.equal(s.low,90);assert.equal(s.high,120);assert.equal(s.volume,22);assert.deepEqual(s.points,[98,100,110]);
 assert.equal(I.summarize({days:[]}),null);assert.equal(I.summarize({days:[{date:'a',avg:0}]}),null)});
test('single-day series has no change and no sparkline',()=>{const s=I.summarize({symbol:'X',days:[{date:'1405/08/06',low:1,high:1,avg:1,volume:1}]});assert.equal(s.change1,null);assert.equal(I.sparkPath(s.points,10,10),'')});
test('Jalali dates convert to the right Gregorian day',()=>{
 assert.deepEqual(I.j2g(1405,8,9),[2026,10,31]);assert.deepEqual(I.j2g(1405,1,1),[2026,3,21]);assert.deepEqual(I.j2g(1403,12,30),[2025,3,20]);
 assert.equal(new Date(I.dayTime('1405/08/09')).toISOString().slice(0,10),'2026-10-31');assert.ok(Number.isNaN(I.dayTime('x')));assert.ok(Number.isNaN(I.dayTime('1405/13/01')))});
test('series import converts Rial/kg to Toman/kg and skips foreign units',()=>{
 const pts=I.toPoints({unit:'تن',currency:'ریال',days:[{date:'1405/08/09',avg:1352960},{date:'1405/08/10',avg:0}]});
 assert.equal(pts.length,1);assert.equal(pts[0].price,135296);
 assert.deepEqual(I.toPoints({unit:'تن',currency:'دلار',days:[{date:'1405/08/09',avg:5}]}),[]);assert.deepEqual(I.toPoints({unit:'عدد',days:[{date:'1405/08/09',avg:5}]}),[])});
test('product group guess',()=>{assert.equal(I.groupFor('ورق گرم'),'مقاطع تخت');assert.equal(I.groupFor('میلگرد آجدار'),'مقاطع طولی');assert.equal(I.groupFor('شمش بیلت'),'شمش‌ها');assert.equal(I.groupFor('قیر'),'سایر')});
