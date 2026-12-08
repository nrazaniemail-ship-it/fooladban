const test=require('node:test'),assert=require('node:assert/strict');
require('../core/spread.js');const S=globalThis.FooladbanSpread,D=864e5,T0=Date.UTC(2026,10,1);
const mk=(id,name,kind,pts,extra={})=>({id,name,sourceKind:kind,group:'مقاطع تخت',marketScope:'iran',currency:'IRT',measureUnit:'kg',unit:'IRT/kg',history:pts.map(([d,p])=>({time:T0+d*D,price:p,irrPerKg:p*10})),...extra});
test('market prices align to the latest earlier exchange price and skip stale ones',()=>{
 const ime=S.series(mk('a','x','ime',[[0,100],[3,110]]),0),oth=S.series(mk('b','y','free_market',[[0,105],[1,106],[2,107],[4,121],[20,130]]),0);
 const r=S.align(ime,oth);assert.equal(r.length,4);// day 20 is >5 days after the last exchange price
 assert.equal(r[0].pct,5);assert.ok(Math.abs(r[3].pct-10)<1e-9);assert.equal(r[3].imeTime,T0+3*D)});
test('state bands and transitions: alert only on change',()=>{
 assert.equal(S.state(9,8),'above');assert.equal(S.state(-9,8),'below');assert.equal(S.state(3,8),'normal');
 assert.equal(S.transition(undefined,'above'),null);assert.equal(S.transition('above','above'),null);
 assert.equal(S.transition('normal','above'),'open');assert.equal(S.transition('above','normal'),'close');assert.equal(S.transition('above','below'),'flip')});
test('evaluate returns spread, threshold state and handles missing/empty',()=>{
 const a=mk('a','ورق گرم (بورس کالا)','ime',[[0,100]]),b=mk('b','ورق گرم','free_market',[[0,112]]);
 const ev=S.evaluate({imeId:'a',otherId:'b',threshold:8},[a,b],10);assert.equal(ev.state,'above');assert.ok(Math.abs(ev.last.pct-12)<1e-9);
 assert.ok(S.evaluate({imeId:'a',otherId:'zzz'},[a,b],10).missing);
 const far=mk('c','c','free_market',[[30,100]]);assert.ok(S.evaluate({imeId:'a',otherId:'c'},[a,far],10).empty)});
test('VAT-inclusive products are compared ex-VAT',()=>{
 const a=mk('a','a','ime',[[0,100]],{taxBasis:'ex_vat'}),b=mk('b','b','free_market',[[0,110]],{taxBasis:'inc_vat'});
 const ev=S.evaluate({imeId:'a',otherId:'b',threshold:8},[a,b],10);assert.ok(Math.abs(ev.last.pct)<1e-9);assert.equal(ev.taxMismatch,true)});
test('suggest pairs the most similar product in the same group',()=>{
 const a=mk('a','ورق گرم (بورس کالا)','ime',[[0,1]]),good=mk('b','ورق گرم ST37','free_market',[[0,1]]),other=mk('c','میلگرد 16','free_market',[[0,1]]),wrongGroup=mk('d','ورق گرم','free_market',[[0,1]],{group:'شمش‌ها'}),global=mk('e','ورق گرم','free_market',[[0,1]],{marketScope:'global'});
 const s=S.suggest([a,good,other,wrongGroup,global]);assert.equal(s.length,1);assert.equal(s[0].otherId,'b');assert.deepEqual(S.suggest([a,other]),[])});
test('alert text names the direction',()=>{const ev={state:'below',last:{pct:-9.5}};assert.match(S.alertText('ورق',ev,'open'),/پایین‌تر/);assert.match(S.alertText('ورق',ev,'flip'),/جهت شکاف/);assert.match(S.alertText('ورق',{state:'normal',last:{pct:1}},'close'),/برگشت/)});
