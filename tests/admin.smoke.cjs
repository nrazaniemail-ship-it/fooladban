const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1280,height:900}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
const users=[{id:1,username:'admin',display_name:'مدیر',role:'admin',active:1,created_at:Date.now()},{id:2,username:'ali',display_name:'علی',role:'viewer',active:1,created_at:Date.now()}];
await p.route('https://api.test/**',r=>{const u=new URL(r.request().url()),h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','content-type':'application/json'};
 if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});
 if(u.pathname==='/users')return r.fulfill({headers:h,body:JSON.stringify({data:users,total:2,page:1,pageSize:10})});
 if(u.pathname==='/roles')return r.fulfill({headers:h,body:JSON.stringify({roles:['admin','analyst','trader','viewer']})});
 if(u.pathname==='/audit')return r.fulfill({headers:h,body:JSON.stringify({data:[],total:0,page:1,pageSize:10})});
 r.fulfill({status:404,headers:h,body:'{"error":"not_found"}'})});
await p.addInitScript(()=>{if(location.hash==='#as-admin'||true){try{localStorage.setItem('fooladban.v1',JSON.stringify({products:[],events:[],settings:{apiUrl:'https://api.test',interval:15,auto:false,alerts:false,fxRates:{}}}))}catch{}}});
await p.goto('http://127.0.0.1:4173/index.html');await p.waitForTimeout(800);
// local mode / not logged in: admin nav hidden, login chip present
assert.equal(await p.locator('#fbSider [data-id="admin"], #fbSider >> text=کاربران').count(),0,'admin menu hidden without admin session');
await p.evaluate(()=>FooladbanProviders.session.set({token:'t',user:{id:1,username:'admin',display_name:'مدیر',role:'admin'},permissions:FooladbanAccess.PERMISSIONS.admin,expires_at:Date.now()+36e5}));
await p.waitForTimeout(500);
assert.ok(await p.locator('#fbSider >> text=کاربران').count()>=1,'admin menu visible for admin');
await p.locator('#fbSider >> text=کاربران').first().click();await p.waitForTimeout(800);
const rows=await p.locator('#fbkUsers tbody tr, #layer-admin tbody tr').count();assert.equal(rows,2);
// viewer session: no access
await p.evaluate(()=>FooladbanProviders.session.set({token:'t',user:{id:2,username:'ali',role:'viewer'},permissions:FooladbanAccess.PERMISSIONS.viewer,expires_at:Date.now()+36e5}));
await p.waitForTimeout(500);assert.equal(await p.locator('#fbSider >> text=کاربران').count(),0,'viewer cannot see admin menu');
console.log('admin smoke ok',errs);assert.equal(errs.length,0);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
