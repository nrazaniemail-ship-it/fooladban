const test=require('node:test'),assert=require('node:assert/strict');
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
globalThis.sessionStorage=mem();globalThis.dispatchEvent=()=>{};globalThis.CustomEvent=class{constructor(t){this.type=t}};
let calls=[];globalThis.FooladbanApp={apiBase:()=>'https://api.test',apiFetch:async(path,opt)=>{calls.push([path,opt]);return globalThis.__next(path,opt)}};
require('../core/admin/access.js');require('../core/admin/providers.js');const P=globalThis.FooladbanProviders;
test.beforeEach(()=>{calls=[];P.session.clear()});
test('without a session the UI is in local mode: no account admin',()=>{
 assert.equal(P.role(),'local');assert.equal(P.accessControlProvider.can({resource:'users',action:'list'}).can,false);assert.equal(P.accessControlProvider.can({resource:'products',action:'create'}).can,true)});
test('login stores the session and token; role drives access; logout clears',async()=>{
 globalThis.__next=async()=>({token:'T',expires_at:Date.now()+1e6,user:{id:'1',username:'ali',role:'viewer'},permissions:{}});
 await P.authProvider.login({username:'ali',password:'x'});
 assert.equal(sessionStorage.getItem('fooladban.apiToken'),'T');assert.equal(P.role(),'viewer');
 assert.equal(P.accessControlProvider.can({resource:'products',action:'create'}).can,false);assert.equal(P.authProvider.getIdentity().username,'ali');
 globalThis.__next=async()=>({ok:true});await P.authProvider.logout();assert.equal(P.role(),'local');assert.equal(sessionStorage.getItem('fooladban.apiToken'),null)});
test('server error codes become Persian messages',async()=>{
 globalThis.__next=async()=>{throw Error('account_locked')};await assert.rejects(P.authProvider.login({username:'a',password:'b'}),/قفل/);
 globalThis.__next=async()=>{throw Error('last_admin')};await assert.rejects(P.dataProvider.deleteOne({resource:'users',id:'1'}),/آخرین مدیر/)});
test('dataProvider.getList builds the query from pagination, sorter and filters',async()=>{
 globalThis.__next=async()=>({data:[{id:1}],total:41});
 const r=await P.dataProvider.getList({resource:'users',pagination:{current:3,pageSize:10},sorters:[{field:'username',order:'asc'}],filters:[{field:'q',value:'sa'},{field:'role',value:''},{field:'active',value:'1'}]});
 assert.deepEqual(r,{data:[{id:1}],total:41});const q=new URLSearchParams(calls[0][0].split('?')[1]);
 assert.equal(calls[0][0].split('?')[0],'/users');assert.equal(q.get('page'),'3');assert.equal(q.get('pageSize'),'10');assert.equal(q.get('sort'),'username');assert.equal(q.get('order'),'asc');assert.equal(q.get('q'),'sa');assert.equal(q.get('active'),'1');assert.equal(q.has('role'),false)});
test('a 401 on any call clears the session (onError)',async()=>{
 globalThis.__next=async()=>({token:'T',expires_at:Date.now()+1e6,user:{id:'1',username:'ali',role:'admin'},permissions:{}});await P.authProvider.login({username:'a',password:'b'});
 globalThis.__next=async()=>{throw Error('unauthorized')};await assert.rejects(P.dataProvider.getList({resource:'users'}));assert.equal(P.role(),'local')});
test('expired sessions are ignored',()=>{P.session.set({token:'T',expires_at:Date.now()-1,user:{role:'admin'},permissions:{}});assert.equal(P.role(),'local')});
