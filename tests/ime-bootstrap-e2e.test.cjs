const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),{spawn}=require('node:child_process'),path=require('node:path');
const listen=h=>new Promise(r=>{const s=http.createServer(h).listen(0,'127.0.0.1',()=>r(s))});
const body=req=>new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>r(d))});
test('doctor registers symbols from the Sakoo catalog, syncs, and reports success',async()=>{
  const registered=[];let synced=false;
  const sakoo=await listen(async(req,res)=>{
    assert.equal(req.headers.authorization,'Bearer TESTTOKEN-0123456789-0123456789');
    res.setHeader('content-type','application/json');
    if(req.url==='/catalog')return res.end(JSON.stringify({ok:true,rows:[
      {Symbol:'R1',GoodsName:'میلگرد',PacketName:'میلگرد آجدار A3 سایز 12 به طول 12 متر',ProducerName:'فولاد کاوه',Warehouse:'اهواز',Quantity:500,date:'1405/10/09'},
      {Symbol:'K1',GoodsName:'کنسانتره',PacketName:'کنسانتره آهن',Quantity:5,date:'1405/10/09'}]}));
    if(req.url==='/sync'){synced=true;return res.end(JSON.stringify({ok:true,eligible:1,saved:1,duplicates:0,failed:[]}))}
    res.statusCode=404;res.end('{}');
  });
  const api=await listen(async(req,res)=>{
    res.setHeader('content-type','application/json');
    if(req.url==='/health')return res.end('{"ok":true}');
    if(req.url==='/public/sources')return res.end(JSON.stringify(registered.map(p=>({id:p.id,source_kind:'ime',last_success_at:synced?Date.now():null}))));
    if(req.url==='/integrations/ime/observation'){res.statusCode=404;return res.end('{"error":"ime_symbol_mapping_not_registered"}')}
    if(req.url==='/integrations/ime/register'){registered.push(JSON.parse(await body(req)));return res.end('{"ok":true}')}
    res.statusCode=404;res.end('{}');
  });
  const env={...process.env,FOOLADB_API_URL:'http://127.0.0.1:'+api.address().port,SAKOO_IME_SYNC_URL:'http://127.0.0.1:'+sakoo.address().port,FOOLADB_IME_INGEST_TOKEN:'TESTTOKEN-0123456789-0123456789',GITHUB_STEP_SUMMARY:''};
  const out=await new Promise(r=>{let o='';const c=spawn(process.execPath,[path.join(__dirname,'../scripts/ime-bootstrap.mjs')],{env});c.stdout.on('data',d=>o+=d);c.stderr.on('data',d=>o+=d);c.on('close',code=>r({o,code}))});
  api.close();sakoo.close();
  assert.equal(registered.length,1);assert.equal(registered[0].product_key,'rebar');assert.equal(registered[0].symbol,'R1');
  assert.ok(synced);assert.match(out.o,/1 نماد بورس در سرور، 1 نماد دارای قیمت/);assert.match(out.o,/سالم است/);assert.equal(out.code,0);
  assert.ok(!out.o.includes('TESTTOKEN'),'token must never be printed');
});
