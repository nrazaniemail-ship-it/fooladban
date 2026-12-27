const test=require('node:test'),assert=require('node:assert/strict');
require('../core/admin/access.js');const C=globalThis.FooladbanAccess;
let S;test.before(async()=>{S=await import('../workers/access.js')});
test('client and server permission matrices are identical',()=>{
 assert.deepEqual(C.ROLES,S.ROLES);assert.deepEqual(C.PERMISSIONS,S.PERMISSIONS);assert.deepEqual(C.RESOURCES,S.RESOURCES);
 for(const role of Object.keys(S.ROLES))for(const r of S.RESOURCES)for(const a of['list','view','create','edit','delete','check','run','reset_password'])assert.equal(C.can(role,r,a),S.can(role,r,a),role+':'+r+':'+a)});
test('least privilege: viewer is read-only, only admin manages users and audit',()=>{
 for(const a of['create','edit','delete','check'])assert.equal(C.can('viewer','products',a),false);
 assert.equal(C.can('viewer','products','list'),true);
 for(const role of['viewer','trader','analyst']){assert.equal(C.can(role,'users','list'),false,role);assert.equal(C.can(role,'audit','list'),false,role)}
 assert.equal(C.can('admin','users','reset_password'),true);assert.equal(C.can('analyst','users','edit'),false);
 assert.equal(C.can('trader','sources','create'),false);assert.equal(C.can('analyst','sources','create'),true);
 assert.equal(C.can('nobody','products','list'),false)});
test('local mode keeps device features but never shows account admin',()=>{
 assert.equal(C.can('local','products','create'),true);assert.equal(C.can('local','settings','edit'),true);
 assert.equal(C.can('local','users','list'),false);assert.equal(C.can('local','audit','list'),false)});
test('menu references only known resources',()=>{for(const g of C.MENU)for(const i of g.items)assert.ok(C.RESOURCES.includes(i.resource),i.id)});
