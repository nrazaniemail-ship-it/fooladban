// Browser test for the exchange-vs-market spread card: suggest pair, show spread, alert once on threshold crossing.
const {chromium}=require('playwright');const assert=require('assert');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:420,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const now=Date.now(),D=864e5;
const mk=(id,name,kind,price)=>({id,catalogId:'',name,group:'مقاطع تخت',market:'ایران',marketScope:'iran',sourceKind:kind,productKey:id,currency:'IRT',measureUnit:'kg',unit:'IRT/kg',taxBasis:'ex_vat',url:'',mode:'auto',threshold:2,history:[{price:100000,time:now-2*D,irrPerKg:1e6},{price,time:now-D,irrPerKg:price*10}],checkedAt:now,verified:true});
await p.addInitScript(({a,c})=>{if(!localStorage.getItem('fooladban.v1'))localStorage.setItem('fooladban.v1',JSON.stringify({products:[a,c],events:[],settings:{}}))},{a:mk('ime1','ورق گرم (بورس کالا)','ime',100000),c:mk('fm1','ورق گرم','free_market',100000)});
await p.goto('http://127.0.0.1:4173/index.html');await p.locator('#fbLayerNav [data-layer-target="analysis"]').click();
await p.waitForSelector('#fbSpread');
await p.evaluate(()=>[...document.querySelectorAll('#fbSpread button')].find(x=>x.textContent==='پیشنهاد خودکار').click());
await p.waitForFunction(()=>document.querySelector('#fbSpread .sp-big'));
let t=await p.evaluate(()=>document.querySelector('#fbSpread .sp-big').textContent);console.log('spread',t);assert.match(t,/۰٫۰|۰٪/);
// market jumps 12% above the exchange -> one alert
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('fooladban.v1'));const m=s.products.find(x=>x.id==='fm1');m.history.push({price:112000,time:Date.now(),irrPerKg:1120000});localStorage.setItem('fooladban.v1',JSON.stringify(s));window.dispatchEvent(new CustomEvent('fooladban:product-updated'))});
await p.waitForFunction(()=>document.querySelector('#fbSpread .sp-above'),null,{timeout:5000});
let n=await p.evaluate(()=>JSON.parse(localStorage.getItem('fooladban.spread.v1')).alerts.length);assert.equal(n,1);
await p.evaluate(()=>window.dispatchEvent(new CustomEvent('fooladban:product-updated')));await p.waitForTimeout(800);
n=await p.evaluate(()=>JSON.parse(localStorage.getItem('fooladban.spread.v1')).alerts.length);assert.equal(n,1,'no repeated alert');
await p.evaluate(()=>document.querySelector('#fbSpread').scrollIntoView());await p.screenshot({path:'/home/claude/spread-card.png'});
console.log('ok errors',errs);assert.equal(errs.length,0);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
