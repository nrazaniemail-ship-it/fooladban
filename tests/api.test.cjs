const test=require('node:test');
const { before }=require('node:test');
const assert=require('node:assert/strict');
let worker;
before(async()=>{worker=await import('../workers/steel-api.js')});

function dbMock(rows=[]){
 const calls=[];
 return {calls,prepare(sql){return {args:[],bind(...args){this.args=args;return this},async all(){calls.push({sql,args:this.args});return{results:rows}},async first(){calls.push({sql,args:this.args});return null},async run(){calls.push({sql,args:this.args});return{success:true}}}}};
}
test('public market and source endpoints return data without admin token',async()=>{
 const DB=dbMock([{id:'obs1',source_id:'src1',raw_price:25000}]);
 const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io'};
 for(const path of ['/public/market','/public/sources','/public/events']){
  const req=new Request('https://api.example.workers.dev'+path,{headers:{Origin:env.APP_ORIGIN}});
  const res=await worker.default.fetch(req,env);
  assert.equal(res.status,200,path);
  assert.equal(res.headers.get('access-control-allow-origin'),env.APP_ORIGIN);
  assert.ok(Array.isArray(await res.json()));
 }
});
test('admin source write remains protected',async()=>{
 const DB=dbMock();
 const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com',API_TOKEN:'secret'};
 const body={id:'src1',product_key:'rebar16',product_name:'میلگرد ۱۶',url:'https://prices.example.com/p',source_kind:'factory'};
 const denied=await worker.default.fetch(new Request('https://api.example.workers.dev/sources',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),env);
 assert.equal(denied.status,401);
 const accepted=await worker.default.fetch(new Request('https://api.example.workers.dev/sources',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer secret'},body:JSON.stringify(body)}),env);
 assert.equal(accepted.status,201);
 assert.ok(DB.calls.some(x=>x.sql.includes('ON CONFLICT(id)')));
});
test('the same upstream URL can be registered for separate product keys',async()=>{
 const calls=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async run(){calls.push({sql,args:this.args});return{success:true}},async all(){return{results:[]}},async first(){return null}}}};
 const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com',API_TOKEN:'secret'};
 for(const source of [
  {id:'flat-source',product_key:'hot-rolled-black-flat',product_name:'ورق گرم سیاه تخت',url:'https://prices.example.com/sheets',source_kind:'factory'},
  {id:'coil-source',product_key:'hot-rolled-black-coil',product_name:'ورق گرم سیاه کلاف',url:'https://prices.example.com/sheets',source_kind:'factory'}
 ]){
  const res=await worker.default.fetch(new Request('https://api.example.workers.dev/sources',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/json'},body:JSON.stringify(source)}),env);
  assert.equal(res.status,201);
 }
 const inserts=calls.filter(x=>x.sql.includes('INSERT INTO sources'));
 assert.equal(inserts.length,2);
 assert.deepEqual(inserts.map(x=>[x.args[0],x.args[1],x.args[6]]),[
  ['flat-source','hot-rolled-black-flat','https://prices.example.com/sheets'],
  ['coil-source','hot-rolled-black-coil','https://prices.example.com/sheets']
 ]);
});

test('public history requires a product key',async()=>{
 const env={DB:dbMock()};
 const res=await worker.default.fetch(new Request('https://api.example.workers.dev/public/observations'),env);
 assert.equal(res.status,400);
 assert.equal((await res.json()).error,'product_key_required');
});

test('authenticated immediate check fetches, normalizes and appends a price observation',async()=>{
 const source={id:'src1',product_key:'rebar16',product_name:'میلگرد ۱۶',url:'https://prices.example.com/p',source_kind:'factory',parser_mode:'regex',regex:'price: ([0-9]+)',currency:'IRT',measure_unit:'kg',enabled:1};
 const calls=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){return sql.includes('SELECT * FROM sources')?source:null},async run(){calls.push({sql,args:this.args});return{success:true}},async all(){return{results:[]}}}}};
 const oldFetch=global.fetch;
 global.fetch=async()=>new Response('price: 12345',{status:200,headers:{'content-type':'text/plain'}});
 try{
  const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com',API_TOKEN:'secret'};
  const req=new Request('https://api.example.workers.dev/sources/src1/check',{method:'POST',headers:{authorization:'Bearer secret'}});
  const res=await worker.default.fetch(req,env),body=await res.json();
  assert.equal(res.status,200);
  assert.equal(body.price,12345);
  assert.equal(body.irr_per_kg,123450);
  assert.ok(calls.some(x=>x.sql.includes('INSERT INTO observations')));
 }finally{global.fetch=oldFetch}
});

test('D1 diagnostic endpoint verifies authenticated write, read and cleanup',async()=>{
 const rows=new Map(),calls=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async run(){calls.push(sql);if(sql.startsWith('INSERT INTO d1_diagnostics'))rows.set(this.args[0],{nonce:this.args[1],checked_at:this.args[2]});if(sql.startsWith('DELETE FROM d1_diagnostics'))rows.delete(this.args[0]);return{success:true}},async first(){calls.push(sql);return rows.get(this.args[0])||null},async all(){return{results:[]}}}}};
 const env={DB,API_TOKEN:'secret',APP_ORIGIN:'https://nrazaniemail-ship-it.github.io'};
 const denied=await worker.default.fetch(new Request('https://api.example.workers.dev/admin/diagnostics/d1',{method:'POST'}),{...env,API_TOKEN:'secret'});
 assert.equal(denied.status,401);
 const res=await worker.default.fetch(new Request('https://api.example.workers.dev/admin/diagnostics/d1',{method:'POST',headers:{authorization:'Bearer secret'}}),env);
 const body=await res.json();
 assert.equal(res.status,200);
 assert.deepEqual({ok:body.ok,read:body.read,write:body.write,cleanup:body.cleanup},{ok:true,read:true,write:true,cleanup:true});
 assert.equal(rows.size,0);
 assert.ok(calls.some(x=>x.startsWith('INSERT INTO d1_diagnostics')));
 assert.ok(calls.some(x=>x.startsWith('SELECT nonce')));
});

test('sheet D1 diagnostic reports independent source and observation buckets',async()=>{
 const DB={prepare(sql){return{bind(...args){this.args=args;return this},async all(){
  if(sql.includes('FROM sources WHERE product_key'))return{results:[
   {id:'flat-source',product_key:'hot-rolled-black-flat',last_success_at:100,last_error:null,consecutive_failures:0},
   {id:'coil-source',product_key:'hot-rolled-black-coil',last_success_at:200,last_error:null,consecutive_failures:0}
  ]};
  if(sql.includes('FROM observations WHERE product_key'))return{results:[
   {product_key:'hot-rolled-black-flat',observation_count:2,latest_observed_at:150},
   {product_key:'hot-rolled-black-coil',observation_count:1,latest_observed_at:250}
  ]};
  return{results:[]};
 }}}};
 const env={DB,API_TOKEN:'secret'};
 const res=await worker.default.fetch(new Request('https://api.example.workers.dev/admin/diagnostics/sheets',{method:'POST',headers:{authorization:'Bearer secret'}}),env);
 const body=await res.json();
 assert.equal(res.status,200);
 assert.equal(body.ok,true);
 assert.deepEqual(body.products.map(x=>[x.product_key,x.source_count,x.observation_count]),[
  ['hot-rolled-black-flat',1,2],['hot-rolled-black-coil',1,1]
 ]);
});

test('flat-sheet and coil price checks keep separate product keys and observations',async()=>{
 const sources={
  flat:{id:'flat-src',product_key:'hot-rolled-black-flat',product_name:'ورق گرم (سیاه)-تخت',specification:'۲×۱۰۰۰×۲۰۰۰ · ST37 · فولاد مبارکه',url:'https://prices.example.com/flat',source_kind:'factory',parser_mode:'regex',regex:'price: ([0-9]+)',currency:'IRT',measure_unit:'kg',enabled:1},
  coil:{id:'coil-src',product_key:'hot-rolled-black-coil',product_name:'ورق گرم (سیاه)-کلاف',specification:'۲×۱۰۰۰ · ST37 · فولاد مبارکه',url:'https://prices.example.com/coil',source_kind:'factory',parser_mode:'regex',regex:'price: ([0-9]+)',currency:'IRT',measure_unit:'kg',enabled:1}
 };
 const inserts=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){
  if(sql.includes('SELECT * FROM sources'))return sources[this.args[0]==='flat-src'?'flat':'coil'];
  return null;
 },async run(){if(sql.includes('INSERT INTO observations'))inserts.push({sql,args:this.args});return{success:true}},async all(){return{results:[]}}}}};
 const oldFetch=global.fetch;
 global.fetch=async url=>new Response(String(url).includes('/flat')?'price: 111':'price: 222',{status:200,headers:{'content-type':'text/plain'}});
 try{
  const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com',API_TOKEN:'secret'};
  for(const id of ['flat-src','coil-src']){
   const res=await worker.default.fetch(new Request('https://api.example.workers.dev/sources/'+id+'/check',{method:'POST',headers:{authorization:'Bearer secret'}}),env);
   assert.equal(res.status,200);
  }
  assert.deepEqual(inserts.map(x=>[x.args[2],x.args[4]]),[
   ['hot-rolled-black-flat',111],['hot-rolled-black-coil',222]
  ]);
 }finally{global.fetch=oldFetch}
});

test('Pivan checks write the matched flat and coil prices under distinct D1 product keys',async()=>{
 const html='<table><tr><td>ورق سیاه - 2 - فولاد مبارکه - 200x100</td><td>۱۰۰<small>x</small>۲۰۰</td><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td>انبار تهران</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۶,۴۴۰</span><span class="ex-tax">۱۷۸,۶۰۰</span></td></tr><tr><td>ورق سیاه - 2 - فولاد مبارکه - رول عرض 100</td><td>۱۰۰</td><td>فولاد مبارکه اصفهان</td><td>رول</td><td>اصفهان</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۳,۴۴۰</span><span class="ex-tax">۱۷۵,۹۰۰</span></td></tr></table>';
 const sources={
  flat:{id:'pivan-flat',product_key:'hot-rolled-black-flat',product_name:'ورق گرم (سیاه)-تخت',specification:'ST37 · ۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',source_kind:'free_market',parser_mode:'auto',currency:'IRT',measure_unit:'kg',delivery:'انبار تهران',tax_basis:'ex_vat',enabled:1},
  coil:{id:'pivan-coil',product_key:'hot-rolled-black-coil',product_name:'ورق گرم (سیاه)-کلاف',specification:'ST37 · ۲×۱۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',source_kind:'free_market',parser_mode:'auto',currency:'IRT',measure_unit:'kg',delivery:'اصفهان',tax_basis:'ex_vat',enabled:1}
 };
 const inserts=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){
  if(sql.includes('SELECT * FROM sources'))return sources[this.args[0]==='pivan-flat'?'flat':'coil'];
  return null;
 },async run(){if(sql.includes('INSERT INTO observations'))inserts.push({args:this.args});return{success:true}},async all(){return{results:[]}}}}};
 const oldFetch=global.fetch;global.fetch=async()=>new Response(html,{status:200,headers:{'content-type':'text/html'}});
 try{
  const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'pivan.co',API_TOKEN:'secret'};
  for(const id of ['pivan-flat','pivan-coil']){
   const res=await worker.default.fetch(new Request('https://api.example.workers.dev/sources/'+id+'/check',{method:'POST',headers:{authorization:'Bearer secret'}}),env);
   assert.equal(res.status,200);
  }
  assert.deepEqual(inserts.map(x=>[x.args[2],x.args[4]]),[
   ['hot-rolled-black-flat',178600],['hot-rolled-black-coil',175900]
  ]);
 }finally{global.fetch=oldFetch}
});

test('CORS allows the GitHub Pages origin without a repository path',async()=>{
 const DB={prepare(){return{async all(){return{results:[]}}}}};
 const origin='https://nrazaniemail-ship-it.github.io';
 const response=await worker.default.fetch(new Request('https://api.example.workers.dev/public/sources',{headers:{origin}}),{DB,APP_ORIGIN:origin,API_TOKEN:'secret'});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('access-control-allow-origin'),origin);
});


test('evidence ingestion is service-only and persists candidate records',async()=>{
 const calls=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async run(){calls.push({sql,args:this.args});return{success:true}},async all(){return{results:[]}},async first(){return null}}}};
 DB.batch=async statements=>{for(const s of statements)await s.run();return[]};
 const env={DB,API_TOKEN:'secret',ALLOWED_HOSTS:'data.example.com'};
 const item={id:'ev-1',product_key:'rebar16',domain:'supply',source_id:'src-1',source_name:'Official bulletin',source_url:'https://data.example.com/report',independence_group:'official-statistics',observed_at:Date.now(),confidence:.9,payload:{tonnes:1000}};
 const denied=await worker.default.fetch(new Request('https://api.example.workers.dev/evidence/ingest',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:[item]})}),env);
 assert.equal(denied.status,401);
 const accepted=await worker.default.fetch(new Request('https://api.example.workers.dev/evidence/ingest',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/json'},body:JSON.stringify({items:[item]})}),env);
 const body=await accepted.json();
 assert.equal(accepted.status,202);assert.equal(body.accepted,1);assert.equal(body.rejected,0);
 const insert=calls.find(x=>x.sql.includes('INSERT OR IGNORE INTO evidence_records'));
 assert.ok(insert);assert.equal(insert.args[0],'ev-1');assert.equal(insert.args[14],'\u007b"tonnes":1000\u007d');
});
test('evidence ingestion rejects non-allowlisted and invalid evidence without persisting it',async()=>{
 const calls=[];
 const DB={prepare(sql){return{bind(...args){this.args=args;return this},async run(){calls.push(sql);return{success:true}},async all(){return{results:[]}},async first(){return null}}}};
 const env={DB,API_TOKEN:'secret',ALLOWED_HOSTS:'data.example.com'};
 const item={product_key:'rebar16',domain:'demand',source_id:'src-2',source_name:'News',source_url:'https://untrusted.example/item',independence_group:'news-wire',observed_at:Date.now(),confidence:.8,payload:{}};
 const res=await worker.default.fetch(new Request('https://api.example.workers.dev/evidence/ingest',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/json'},body:JSON.stringify({items:[item]})}),env);
 const body=await res.json();
 assert.equal(res.status,202);assert.equal(body.accepted,0);assert.equal(body.rejected,1);
 assert.equal(calls.some(x=>x.includes('INSERT OR IGNORE INTO evidence_records')),false);
});
test('evidence review requires a reviewer role and records a verified decision',async()=>{
 const calls=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async run(){calls.push({sql,args:this.args});return{meta:{changes:1},success:true}},async all(){return{results:[]}},async first(){return null}}}};
 const env={DB,API_TOKEN:'secret'};
 const res=await worker.default.fetch(new Request('https://api.example.workers.dev/evidence/ev-1/review',{method:'POST',headers:{authorization:'Bearer secret','content-type':'application/json'},body:JSON.stringify({status:'verified',note:'Cross-checked against source report'})}),env);
 const body=await res.json();
 assert.equal(res.status,200);assert.equal(body.status,'verified');
 assert.ok(calls.some(x=>x.sql.includes("status='candidate'")&&x.args[0]==='verified'));
});

test('public verified evidence supports bounded cross-product search and optional filters',async()=>{
 const calls=[];
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async all(){calls.push({sql,args:this.args});return{results:[{id:'ev1',product_key:'rebar16',domain:'supply',payload_json:'{"title":"عرضه شمش"}',status:'verified'}]}}}}};
 const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io'};
 const all=await worker.default.fetch(new Request('https://api.example.workers.dev/public/evidence?limit=50',{headers:{origin:env.APP_ORIGIN}}),env);
 assert.equal(all.status,200);
 assert.equal(all.headers.get('access-control-allow-origin'),env.APP_ORIGIN);
 const allRows=await all.json();
 assert.equal(allRows[0].payload.title,'عرضه شمش');
 assert.equal(allRows[0].payload_json,undefined);
 assert.ok(calls[0].sql.includes("status='verified'"));
 assert.ok(!calls[0].sql.includes('product_key=?'));
 assert.equal(calls[0].args.at(-1),50);
 const filtered=await worker.default.fetch(new Request('https://api.example.workers.dev/public/evidence?product_key=rebar16&domain=supply&limit=10'),env);
 assert.equal(filtered.status,200);
 assert.ok(calls[1].sql.includes('product_key=?'));
 assert.ok(calls[1].sql.includes('domain=?'));
 assert.deepEqual(calls[1].args,['rebar16',calls[1].args[1],'supply',10]);
});

test('public refresh retries a transient upstream fetch failure before recording the price',async()=>{
 const calls=[],rows=new Map();
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){if(sql.includes('SELECT * FROM sources WHERE id=?'))return rows.get(this.args[0])||null;return null},async run(){calls.push({sql,args:this.args});if(sql.includes('INSERT INTO sources')){const a=this.args;rows.set(a[0],{id:a[0],product_key:a[1],product_name:a[2],specification:a[3],source_kind:a[4],market:a[5],url:a[6],parser_mode:a[7],selector:a[8],regex:a[9],json_path:a[10],currency:a[11],measure_unit:a[12],delivery:a[13],tax_basis:a[14],interval_minutes:a[15],enabled:a[16]??1})}return{success:true}},async all(){return{results:[]}}}}};
 const oldFetch=global.fetch;let attempts=0;
 global.fetch=async()=>{attempts++;if(attempts===1)throw new TypeError('Failed to fetch');return new Response('price: 12345',{status:200,headers:{'content-type':'text/plain'}})};
 try{
  const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com'};
  const req=new Request('https://api.example.workers.dev/public/refresh',{method:'POST',headers:{origin:env.APP_ORIGIN,'cf-connecting-ip':'203.0.113.10','content-type':'application/json'},body:JSON.stringify({sources:[{id:'retry-src',product_key:'rebar16',product_name:'میلگرد ۱۶',url:'https://prices.example.com/p',source_kind:'factory',parser_mode:'regex',regex:'price: ([0-9]+)',currency:'IRT',measure_unit:'kg'}]})});
  const res=await worker.default.fetch(req,env),body=await res.json();
  assert.equal(res.status,200);
  assert.equal(body.results[0].ok,true,JSON.stringify(body));
  assert.equal(attempts,2);
  assert.equal(body.results[0].price,12345);
  assert.ok(calls.some(x=>x.sql.includes('INSERT INTO observations')));
 }finally{global.fetch=oldFetch}
});

test('public refresh updates an existing source configuration before fetching the new product page',async()=>{
 const rows=new Map([['stable-source',{id:'stable-source',product_key:'rebar16',product_name:'میلگرد ۱۶',specification:'قدیم',source_kind:'factory',market:'Iran',url:'https://prices.example.com/old',parser_mode:'regex',selector:null,regex:'price: ([0-9]+)',json_path:'price',currency:'IRT',measure_unit:'kg',delivery:'',tax_basis:'',interval_minutes:15,enabled:1}]]);
 const calls=[];let fetched='';
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){if(sql.includes('SELECT * FROM sources WHERE id=?'))return rows.get(this.args[0])||null;return null},async run(){calls.push({sql,args:this.args});if(sql.includes('INSERT INTO sources')){const a=this.args;rows.set(a[0],{id:a[0],product_key:a[1],product_name:a[2],specification:a[3],source_kind:a[4],market:a[5],url:a[6],parser_mode:a[7],selector:a[8],regex:a[9],json_path:a[10],currency:a[11],measure_unit:a[12],delivery:a[13],tax_basis:a[14],interval_minutes:a[15],enabled:1})}return{success:true}},async all(){return{results:[]}}}}};
 const oldFetch=global.fetch;global.fetch=async url=>{fetched=String(url);return new Response('price: 98765',{status:200,headers:{'content-type':'text/plain'}})};
 try{
  const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com'};
  const req=new Request('https://api.example.workers.dev/public/refresh',{method:'POST',headers:{origin:env.APP_ORIGIN,'cf-connecting-ip':'203.0.113.11','content-type':'application/json'},body:JSON.stringify({sources:[{id:'stable-source',product_key:'rebar16',product_name:'میلگرد ۱۶',specification:'گرید A3 · ۱۶',url:'https://prices.example.com/new',source_kind:'factory',parser_mode:'regex',regex:'price: ([0-9]+)',currency:'IRT',measure_unit:'kg'}]})});
  const res=await worker.default.fetch(req,env),body=await res.json();
  assert.equal(res.status,200);assert.equal(body.results[0].ok,true);assert.equal(body.results[0].price,98765);
  assert.equal(fetched,'https://prices.example.com/new');assert.equal(rows.get('stable-source').specification,'گرید A3 · ۱۶');
  assert.ok(calls.some(x=>x.sql.includes('ON CONFLICT(id) DO UPDATE')));
 }finally{global.fetch=oldFetch}
});

test('public refresh accepts an ID-only request and reuses the registered source configuration',async()=>{
 const source={id:'registered-id',product_key:'hot-rolled-black-flat',product_name:'ورق گرم سیاه تخت',specification:'ST37 · ۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه',source_kind:'factory',market:'Iran',url:'https://prices.example.com/registered',parser_mode:'regex',selector:null,regex:'price: ([0-9]+)',json_path:'price',currency:'IRT',measure_unit:'kg',delivery:'انبار تهران',tax_basis:'ex_vat',interval_minutes:15,enabled:1};
 const rows=new Map([[source.id,{...source}]]);let fetched='';
 const DB={prepare(sql){return{args:[],bind(...args){this.args=args;return this},async first(){if(sql.includes('SELECT * FROM sources WHERE id=?'))return rows.get(this.args[0])||null;return null},async run(){if(sql.includes('INSERT INTO sources')){const a=this.args;rows.set(a[0],{...source,id:a[0],product_key:a[1],product_name:a[2],specification:a[3],source_kind:a[4],market:a[5],url:a[6],parser_mode:a[7],selector:a[8],regex:a[9],json_path:a[10],currency:a[11],measure_unit:a[12],delivery:a[13],tax_basis:a[14],interval_minutes:a[15],enabled:a[16]})}return{success:true}},async all(){return{results:[]}}}}};
 const oldFetch=global.fetch;global.fetch=async url=>{fetched=String(url);return new Response('price: 175500',{status:200,headers:{'content-type':'text/plain'}})};
 try{
  const env={DB,APP_ORIGIN:'https://nrazaniemail-ship-it.github.io',ALLOWED_HOSTS:'prices.example.com'};
  const req=new Request('https://api.example.workers.dev/public/refresh',{method:'POST',headers:{origin:env.APP_ORIGIN,'cf-connecting-ip':'203.0.113.12','content-type':'application/json'},body:JSON.stringify({sources:[{id:source.id}]})});
  const res=await worker.default.fetch(req,env),body=await res.json();
  assert.equal(res.status,200);assert.equal(body.results[0].ok,true);assert.equal(body.results[0].price,175500);
  assert.equal(fetched,source.url);assert.equal(rows.get(source.id).product_key,source.product_key);
 }finally{global.fetch=oldFetch}
});
