const test = require('node:test');
const assert = require('node:assert/strict');
const modulePromise = import('../workers/tsetmc.js');

function response(payload,status=200,contentType='application/json'){
 return new Response(typeof payload==='string'?payload:JSON.stringify(payload),{status,headers:{'content-type':contentType}});
}
test('normalizes Persian and Arabic ticker text without changing its meaning',async()=>{
 const {normalizeTsetmcText}=await modulePromise;
 assert.equal(normalizeTsetmcText(' فُولاد‌ كَارخانه '),normalizeTsetmcText('فولاد کارخانه'));
 assert.equal(normalizeTsetmcText('۱۲۳٤'), '1234');
});
test('search maps TSETMC identity fields and drops incomplete/invalid records',async()=>{
 const {searchInstruments}=await modulePromise;
 let requested='';
 const rows=[
  {insCode:'12345678901234567',lVal18AFC:'فولاد',lVal30:'فولاد مبارکه',flow:1,cIsin:'IRO1FOLD0001'},
  {insCode:'12345678901234567',lVal18AFC:'فولاد',lVal30:'فولاد مبارکه',flow:1},
  {insCode:'bad-code',lVal18AFC:'فولاد',lVal30:'نماد نامعتبر'},
  {insCode:'98765432101234567',lVal18AFC:'فولاژ',lVal30:'فولاد آلیاژی ایران',flow:2}
 ];
 const result=await searchInstruments('فولاد',async url=>{requested=url;return response({instrumentSearch:rows})});
 assert.match(requested,/Instrument\/GetInstrumentSearch/);
 assert.equal(result.length,2);
 assert.deepEqual(result[0],{insCode:'12345678901234567',symbol:'فولاد',name:'فولاد مبارکه',flow:1,isin:'IRO1FOLD0001'});
});
test('preserves unquoted 17-digit insCode values without JavaScript precision loss',async()=>{
 const {searchInstruments}=await modulePromise;
 const exact='12345678901234567';
 const raw='{"instrumentSearch":[{"insCode":12345678901234567,"lVal18AFC":"فولاد","lVal30":"فولاد مبارکه"}]}';
 const result=await searchInstruments('فولاد',async()=>response(raw));
 assert.equal(result[0].insCode,exact);
});
test('rejects too-short search before contacting TSETMC',async()=>{
 const {searchInstruments}=await modulePromise;
 let called=false;
 await assert.rejects(()=>searchInstruments('ف',async()=>{called=true;return response({instrumentSearch:[]})}),/tsetmc_query_length_invalid/);
 assert.equal(called,false);
});
test('quote returns explicit Rial/share values and maps closing-price aliases',async()=>{
 const {getInstrumentQuote}=await modulePromise;
 let requested='';
 const row={pDrCotVal:'245,600',pClosing:'244,900',priceYesterday:'240000',pf:'241000',priceMin:'239000',priceMax:'246000',qTotTran5J:'123456',qTotCap:'30000000000',zTotTran:'789',dEven:20261228,hEven:123045};
 const quote=await getInstrumentQuote('12345678901234567',async url=>{requested=url;return response({closingPriceInfo:row})});
 assert.match(requested,/GetClosingPriceInfo\/12345678901234567$/);
 assert.equal(quote.lastPrice,245600);
 assert.equal(quote.closingPrice,244900);
 assert.equal(quote.yesterdayPrice,240000);
 assert.equal(quote.volume,123456);
 assert.equal(quote.value,30000000000);
 assert.equal(quote.currency,'IRR');
 assert.equal(quote.unit,'share');
});
test('rejects malformed instrument codes without contacting TSETMC',async()=>{
 const {getInstrumentQuote}=await modulePromise;
 let called=false;
 await assert.rejects(()=>getInstrumentQuote('https://example.com',async()=>{called=true;return response({})}),/tsetmc_ins_code_invalid/);
 assert.equal(called,false);
});
test('fails closed on blocked HTML response',async()=>{
 const {searchInstruments}=await modulePromise;
 await assert.rejects(()=>searchInstruments('فولاد',async()=>response('<html>Access denied</html>',200,'text/html')),/tsetmc_blocked_or_non_json/);
});
