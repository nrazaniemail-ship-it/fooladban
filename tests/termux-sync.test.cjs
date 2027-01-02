const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const SH=path.join(__dirname,'..','scripts','termux','fooladkar-sync.sh');
const hasBash=spawnSync('bash',['-c','true']).status===0;
const run=(env,args=['run'])=>spawnSync('bash',[SH,...args],{env:{...process.env,FOOLADKAR_RETRY_SLEEP:'0',...env},encoding:'utf8'});
const mk=()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'fk-'));return {d,home:path.join(d,'home')}};
const stub=(d,name,body)=>{const p=path.join(d,name);fs.writeFileSync(p,'#!/usr/bin/env bash\n'+body+'\n',{mode:0o755});return p};
test('termux sync: syntax, missing token, success, retry, token never logged',{skip:!hasBash},()=>{
  assert.equal(spawnSync('bash',['-n',SH]).status,0);
  const {d,home}=mk();const base={FOOLADKAR_HOME:home,FOOLADKAR_REPO:path.join(__dirname,'..')};
  assert.equal(run({...base,FOOLADKAR_NODE:'node'}).status,2,'no token → rc 2');
  fs.mkdirSync(home,{recursive:true});const TOKEN='Zz'+'a1'.repeat(16);fs.writeFileSync(path.join(home,'ingest-token'),TOKEN,{mode:0o600});
  const ok=stub(d,'ok','[ -n "$FOOLADB_IME_INGEST_TOKEN" ] || exit 9\necho \'{"eligible":3,"saved":1,"duplicates":2,"failed":[]}\'');
  assert.equal(run({...base,FOOLADKAR_NODE:ok}).status,0);
  const bad=stub(d,'bad','echo timeout; exit 1');
  assert.equal(run({...base,FOOLADKAR_NODE:bad}).status,1);
  const log=fs.readFileSync(path.join(home,'sync.log'),'utf8');
  assert.match(log,/OK \{"eligible":3/);assert.match(log,/TRY2 rc=1/);assert.match(log,/FAIL rc=1/);
  assert.ok(!log.includes(TOKEN),'token must never be logged');
  fs.mkdirSync(path.join(home,'sync.lock'));
  assert.equal(run({...base,FOOLADKAR_NODE:ok}).status,0);assert.match(fs.readFileSync(path.join(home,'sync.log'),'utf8'),/SKIP/);
});
test('termux sync: short token rejected by set-token and nothing stored',{skip:!hasBash},()=>{
  const {home}=mk();
  const r=spawnSync('bash',[SH,'set-token'],{env:{...process.env,FOOLADKAR_HOME:home},input:'short\n',encoding:'utf8'});
  assert.equal(r.status,1);assert.ok(!fs.existsSync(path.join(home,'ingest-token')));
});
test('partitionFailed: no-trade symbols are not hard failures',()=>{
  const {partitionFailed}=require('../scripts/ime-sync-lib.cjs');
  const r=partitionFailed([{id:'a',error:'ime_trade_not_found_for_symbol'},{id:'b',error:'worker_http_500'}]);
  assert.deepEqual(r.idle,['a']);assert.deepEqual(r.hard.map(x=>x.id),['b']);
  assert.deepEqual(partitionFailed(undefined),{hard:[],idle:[]});
});
