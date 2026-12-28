// Browser test for the IME card: track a symbol, merge history, refresh via the bridge. Run like browser.smoke.cjs.
const {chromium}=require('playwright');const assert=require('assert');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:420,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
let day=2;
await p.route('http://127.0.0.1:8787/**',r=>{const u=new URL(r.request().url());const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});
if(r.request().method()==='POST'&&u.pathname==='/v1/observe')return r.fulfill({headers:h,body:JSON.stringify({ok:true,data:{id:'local-product',symbol:'KAS-HS',price:day===3?140000:132000,observed_at:Date.UTC(2026,11,24,8,30),trade_date:'1405/10/03',d1_saved:true}})});
if(r.request().method()==='POST'&&u.pathname==='/v1/register')return r.fulfill({headers:h,body:JSON.stringify({ok:true,data:{registered:true}})});
const days=[{date:'1405/09/01',low:1,high:2,avg:1300000,volume:100},{date:'1405/09/02',low:1,high:2,avg:1320000,volume:50}];if(day===3)days.push({date:'1405/09/03',low:1,high:2,avg:1400000,volume:5});
return r.fulfill({headers:h,body:JSON.stringify({ok:true,data:{series:[{symbol:'KAS-HS',commodity:'ورق گرم',unit:'تن',currency:'ریال',days}]}})})});
await p.goto('http://127.0.0.1:4173/index.html');await p.locator('#fbLayerNav [data-layer-target="analysis"]').click();
await (await p.$$('#fbIme input'))[0].fill('http://127.0.0.1:8787');
await p.evaluate(()=>document.querySelectorAll('#fbIme button')[0].click());
await p.waitForSelector('#fbIme .im-card button');
await p.evaluate(()=>[...document.querySelectorAll('#fbIme .im-card button')][0].click());
await p.waitForTimeout(1500);
let st=await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('fooladban.v1'));const q=s.products.find(x=>x.productKey==='ime:KAS-HS');return{n:s.products.length,h:q.history.map(x=>x.price),k:q.sourceKind,irr:q.history[0].irrPerKg}});
console.log(JSON.stringify(st));assert.deepEqual(st.h,[130000,132000]);assert.equal(st.k,'ime');assert.ok(st.irr>0);
// second click merges, no dup
await p.evaluate(()=>[...document.querySelectorAll('#fbIme .im-card button')][0].click());await p.waitForTimeout(300);
st=await p.evaluate(()=>JSON.parse(localStorage.getItem('fooladban.v1')).products.find(x=>x.productKey==='ime:KAS-HS').history.length);assert.equal(st,2);
// refresh path uses latest()
day=3;const price=await p.evaluate(async()=>{const s=JSON.parse(localStorage.getItem('fooladban.v1'));return FooladbanIME.latest(s.products.find(x=>x.productKey==='ime:KAS-HS'))});assert.equal(price.price,140000);assert.equal(price.d1_saved,true);
// pulse shows it
await p.reload();await p.locator('#fbLayerNav [data-layer-target="analysis"]').click();
const pulse=await p.evaluate(()=>document.querySelector('#fbToolkit').textContent.includes('ورق گرم (بورس کالا)'));assert.ok(pulse);
console.log('ok errors',errs);assert.equal(errs.length,0);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
