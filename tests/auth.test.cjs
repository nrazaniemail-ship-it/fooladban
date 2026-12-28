// Exercises the real SQL against an in-memory SQLite that mimics D1's prepare/bind/run/all/first API.
const test=require('node:test'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');const fs=require('node:fs');
let worker,auth;
function d1(){const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(__dirname+'/../workers/schema.sql','utf8'));return{db,prepare(sql){const st=db.prepare(sql);return{args:[],bind(...a){this.args=a;return this},async run(){const r=st.run(...this.args);return{success:true,meta:{changes:r.changes}}},async all(){return{results:st.all(...this.args)}},async first(){return st.get(...this.args)??null}}}}}
const ORIGIN='https://app.example';
let env,call;
test.before(async()=>{worker=await import('../workers/steel-api.js');auth=await import('../workers/auth.js')});
test.beforeEach(()=>{auth.resetSchemaCache();env={DB:d1(),APP_ORIGIN:ORIGIN,API_TOKEN:'svc-token',SESSION_SECRET:'s3cret-for-tests'};
 call=async(path,{method='GET',body,token,headers={}}={})=>{const h={Origin:ORIGIN,...headers};if(body)h['content-type']='application/json';if(token)h.authorization='Bearer '+token;const r=await worker.default.fetch(new Request('https://api.test'+path,{method,headers:h,body:body?JSON.stringify(body):undefined}),env);let j=null;try{j=await r.json()}catch{}return{status:r.status,json:j,headers:r.headers}}});
const PW='Str0ngPassw0rd';
async function bootstrap(){return call('/auth/bootstrap',{method:'POST',token:'svc-token',body:{username:'Admin',password:PW,display_name:'مدیر'}})}
async function login(username,password=PW){const r=await call('/auth/login',{method:'POST',body:{username,password}});return r}
async function adminToken(){await bootstrap();return(await login('admin')).json.token}
async function mkUser(tok,username,role){const r=await call('/users',{method:'POST',token:tok,body:{username,password:PW,role,display_name:username}});assert.equal(r.status,201);return r.json.id}

test('bootstrap needs the API token, works once, and lowercases the username',async()=>{
 assert.equal((await call('/auth/bootstrap',{method:'POST',body:{username:'admin',password:PW}})).status,401);
 const r=await bootstrap();assert.equal(r.status,201);
 assert.equal((await bootstrap()).status,409);
 const l=await login('ADMIN');assert.equal(l.status,200);assert.equal(l.json.user.role,'admin');assert.ok(l.json.token);
 assert.equal(l.json.user.password_hash,undefined);assert.ok(l.json.permissions['*'].includes('create'))});
test('initial manager bootstrap uses the configured secret and forces a password change',async()=>{
 env.INITIAL_MANAGER_PASSWORD='1567';const r=await login('نبی اله رازانی','1567');assert.equal(r.status,200);assert.equal(r.json.user.username,'nabi');assert.equal(r.json.user.display_name,'نبی اله رازانی');assert.equal(r.json.user.role,'admin');assert.equal(r.json.user.must_change,true);assert.equal((await call('/users',{token:r.json.token})).json.error,'password_change_required');const changed=await call('/auth/password',{method:'POST',token:r.json.token,body:{current:'1567',password:'SecurePass123'}});assert.equal(changed.status,200);assert.equal((await call('/users',{token:changed.json.token})).status,200);
});
test('manager bootstrap adopts the existing first admin and converts all other accounts to experts',async()=>{await bootstrap();await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,?)').bind('legacy','legacy','کاربر قدیمی','','analyst',await auth.hashPassword(PW),Date.now(),Date.now()).run();env.INITIAL_MANAGER_PASSWORD='1567';auth.resetSchemaCache();const r=await login('نبی اله رازانی','1567');assert.equal(r.status,200);assert.equal(r.json.user.username,'nabi');assert.equal((await login('admin')).status,401);const count=env.DB.db.prepare('SELECT COUNT(*) AS n FROM users WHERE role=?').get('admin').n;assert.equal(count,1);const legacy=env.DB.db.prepare('SELECT role FROM users WHERE username=?').get('legacy');assert.equal(legacy.role,'expert')});
test('email invitation is single-use and activates an expert account',async()=>{
 const adm=await adminToken();const created=await call('/users',{method:'POST',token:adm,body:{username:'sara',display_name:'سارا',email:'sara@example.com',role:'expert',invite:true}});assert.equal(created.status,201);
 env.RESEND_API_KEY='test-key';env.MAIL_FROM='Fooladban <noreply@example.com>';env.APP_BASE_URL='https://app.example/fooladban/';const original=global.fetch;let sent;
 global.fetch=async(url,options)=>{sent=JSON.parse(options.body);return new Response(JSON.stringify({id:'mail-1'}),{status:200,headers:{'content-type':'application/json'}})};
 try{const invite=await call('/users/'+created.json.id+'/invite',{method:'POST',token:adm,body:{}});assert.equal(invite.status,200);assert.equal(sent.to[0],'sara@example.com');const token=new URL(sent.html.match(/href=\"([^\"]+)/)[1]).searchParams.get('activate');assert.ok(token);
 const activated=await call('/auth/activate',{method:'POST',body:{token,password:'StrongPass123'}});assert.equal(activated.status,200);assert.equal(activated.json.user.active,true);assert.equal(activated.json.user.role,'expert');assert.equal((await login('sara','StrongPass123')).status,200);assert.equal((await call('/auth/activate',{method:'POST',body:{token,password:'AnotherPass123'}})).status,410);
 }finally{global.fetch=original}
});
test('PBKDF2 password hashes preserve the encoded algorithm, work factor and salt delimiters',async()=>{const hash=await auth.hashPassword('ProbePass123');assert.match(hash,/^pbkdf2\$100000\$/);assert.equal(await auth.verifyPassword('ProbePass123',hash),true);assert.equal(await auth.verifyPassword('wrong',hash),false)});
test('weak passwords and bad usernames are rejected',async()=>{
 assert.equal((await call('/auth/bootstrap',{method:'POST',token:'svc-token',body:{username:'ab',password:PW}})).json.error,'invalid_username');
 assert.equal((await call('/auth/bootstrap',{method:'POST',token:'svc-token',body:{username:'admin',password:'short1'}})).json.error,'password_too_short');
 assert.equal((await call('/auth/bootstrap',{method:'POST',token:'svc-token',body:{username:'admin',password:'onlyletterslong'}})).json.error,'password_needs_letter_and_digit')});
test('login failure is generic, locks after 5 tries and audits',async()=>{
 const tok=await adminToken();await mkUser(tok,'sara','expert');
 for(let i=0;i<5;i++){const r=await login('sara','wrong-password-1');assert.equal(r.status,401);assert.equal(r.json.error,'invalid_credentials')}
 assert.equal((await login('nobody')).json.error,'invalid_credentials');
 const locked=await login('sara');assert.equal(locked.status,429);
 const a=await call('/audit?action=login_failed',{token:tok});assert.ok(a.json.total>=5)});
test('manager and expert roles enforce user-management boundaries',async()=>{
 const adm=await adminToken();await mkUser(adm,'expert1','expert');const tok=(await login('expert1')).json.token;
 assert.equal((await call('/users',{token:tok})).status,403);assert.equal((await call('/audit',{token:tok})).status,403);assert.equal((await call('/users')).status,401);
 const src={id:'s1',product_key:'k',product_name:'n',url:'https://prices.example.com/p',source_kind:'factory'};env.ALLOWED_HOSTS='prices.example.com';
 assert.equal((await call('/sources',{method:'POST',token:tok,body:src})).status,201);
 assert.equal((await call('/sources',{token:tok})).status,200);assert.equal((await call('/events',{token:tok})).status,200);
 const a=await call('/audit?action=source_save',{token:adm});assert.equal(a.json.total,1);assert.equal(a.json.data[0].actor,'expert1')});
test('legacy API token keeps full access (backward compatible)',async()=>{
 await bootstrap();assert.equal((await call('/users',{token:'svc-token'})).status,200);
 assert.equal((await call('/sources',{token:'svc-token'})).status,200);assert.equal((await call('/sources')).status,401)});
test('users list supports search, filter, sort and pagination',async()=>{
 const tok=await adminToken();for(let i=0;i<7;i++)await mkUser(tok,'user'+i,'expert');
 let r=await call('/users?pageSize=3&page=2&sort=username&order=asc',{token:tok});assert.equal(r.json.total,8);assert.equal(r.json.data.length,3);assert.equal(r.json.page,2);
 r=await call('/users?role=expert',{token:tok});assert.equal(r.json.total,7);
 r=await call('/users?q=user5',{token:tok});assert.equal(r.json.total,1);r=await call('/users?q=%25',{token:tok});assert.equal(r.json.total,0);
 r=await call('/users?active=0',{token:tok});assert.equal(r.json.total,0)});
test('only the initial manager can hold the manager role',async()=>{
 const tok=await adminToken(),me=(await call('/auth/me',{token:tok})).json.user.id;
 assert.equal((await call('/users/'+me,{method:'DELETE',token:tok})).json.error,'cannot_delete_self');
 assert.equal((await call('/users/'+me,{method:'PATCH',token:tok,body:{active:false}})).json.error,'cannot_disable_self');
 assert.equal((await call('/users/'+me,{method:'PATCH',token:tok,body:{role:'expert'}})).json.error,'last_admin');
 const other=await call('/users',{method:'POST',token:tok,body:{username:'second',password:PW,role:'admin'}});assert.equal(other.status,400);assert.equal(other.json.error,'invalid_role')});
test('disabling a user and resetting a password revokes existing tokens',async()=>{
 const adm=await adminToken(),id=await mkUser(adm,'worker','expert');let t=(await login('worker')).json.token;
 assert.equal((await call('/auth/me',{token:t})).status,200);
 assert.equal((await call('/users/'+id,{method:'PATCH',token:adm,body:{role:'admin'}})).status,400);
 await call('/users/'+id,{method:'PATCH',token:adm,body:{active:false}});assert.equal((await call('/auth/me',{token:t})).status,401);assert.equal((await login('worker')).status,401);
 await call('/users/'+id,{method:'PATCH',token:adm,body:{active:true}});t=(await login('worker')).json.token;
 await call('/users/'+id+'/password',{method:'POST',token:adm,body:{password:'AnotherPass123'}});
 assert.equal((await call('/auth/me',{token:t})).status,401);assert.equal((await login('worker','AnotherPass123')).json.user.must_change,true)});
test('own password change needs the current password and returns a fresh token',async()=>{
 const adm=await adminToken();await mkUser(adm,'pat','expert');const t=(await login('pat')).json.token;
 assert.equal((await call('/auth/password',{method:'POST',token:t,body:{current:'bad',password:'NewPassw0rd99'}})).status,401);
 const r=await call('/auth/password',{method:'POST',token:t,body:{current:PW,password:'NewPassw0rd99'}});assert.equal(r.status,200);
 assert.equal((await call('/auth/me',{token:t})).status,401);assert.equal((await call('/auth/me',{token:r.json.token})).status,200);
 assert.equal((await login('pat','NewPassw0rd99')).status,200)});
test('tampered or expired tokens and a missing secret are refused',async()=>{
 const tok=await adminToken();const [b,s]=tok.split('.');
 assert.equal((await call('/auth/me',{token:b+'.'+s.slice(0,-2)+'xx'})).status,401);
 const forged=Buffer.from(JSON.stringify({sub:'x',v:0,exp:Date.now()+1e6})).toString('base64url')+'.'+s;assert.equal((await call('/auth/me',{token:forged})).status,401);
 const u=await auth.getPrincipal(new Request('https://x',{headers:{authorization:'Bearer '+tok}}),env,false,Date.now()+13*3600e3);assert.equal(u,null,'expired after 12h');
 delete env.SESSION_SECRET;delete env.API_TOKEN;assert.equal((await login('admin')).status,503)});
test('every mutation is written to the audit log with the actor',async()=>{
 const adm=await adminToken();const id=await mkUser(adm,'zed','expert');
  await call('/users/'+id,{method:'PATCH',token:adm,body:{active:false}});await call('/users/'+id,{method:'DELETE',token:adm});
 const a=await call('/audit?pageSize=50',{token:adm});const acts=a.json.data.map(x=>x.action);
 for(const x of['bootstrap','login','user_create','user_update','user_delete'])assert.ok(acts.includes(x),x);
 assert.equal(a.json.data.find(x=>x.action==='user_update').actor,'admin')});
test('CORS allows DELETE/PATCH from the app origin only',async()=>{
 const r=await call('/health');assert.match(r.headers.get('access-control-allow-methods'),/DELETE/);
 const x=await worker.default.fetch(new Request('https://api.test/users',{headers:{Origin:'https://evil.example'}}),env);assert.equal(x.headers.get('access-control-allow-origin'),null)});
