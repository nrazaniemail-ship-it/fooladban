const test=require('node:test'),assert=require('node:assert/strict');
const row=(S,G,P,Pr,extra={})=>({Symbol:S,GoodsName:G,PacketName:P,ProducerName:Pr,Warehouse:'اهواز',Quantity:100,date:'1405/10/09',...extra});
test('IME bootstrap plans only matched, fully specified symbols and caps per product',async()=>{
  const lib=await import('../scripts/ime-bootstrap-lib.mjs');
  await import('../core/market-identity.js');await import('../core/ime-catalog.js');
  const C=globalThis.FooladbanIMECatalog;
  const rows=[
    row('R1','میلگرد','میلگرد آجدار A3 سایز 12 به طول 12 متر','فولاد کاوه',{Quantity:500}),
    row('R2','میلگرد','میلگرد آجدار A3 سایز 14 به طول 12 متر','ذوب آهن',{Quantity:400}),
    row('R3','میلگرد','میلگرد آجدار A3 سایز 16 به طول 12 متر','فولاد X',{Quantity:300}),
    row('R4','میلگرد','میلگرد آجدار A3 سایز 18 به طول 12 متر','فولاد Y',{Quantity:200}),
    row('T1','تیرآهن','تیرآهن IPE 18 ST37','ذوب آهن'),
    row('K1','کنسانتره','کنسانتره آهن','سنگان'),
    row('R1','میلگرد','میلگرد آجدار A3 سایز 12 به طول 12 متر','فولاد کاوه',{Quantity:50,date:'1405/10/01'}),
  ];
  const r=lib.planRegistrations(rows,C,{perProduct:3});
  assert.equal(r.plan.length,3,'rebar capped at 3, incomplete/unmatched skipped');
  assert.deepEqual(r.plan.map(p=>p.symbol),['R1','R2','R3']);
  assert.ok(r.plan.every(p=>p.product_key==='rebar'&&p.tax_basis==='ime_trade_price'&&/^[A-Za-z0-9._:-]{1,120}$/.test(p.id)));
  assert.equal(r.skipped.unmatched,1);assert.equal(r.skipped.incomplete,1);
  assert.equal(lib.sourceId('rebar','نماد'),lib.sourceId('rebar','نماد'));
});
test('IME response parsing accepts asmx envelope, string and array',async()=>{
  const {rowsFromImeResponse:f}=await import('../scripts/ime-bootstrap-lib.mjs');
  assert.equal(f({d:[{a:1}]}).length,1);assert.equal(f({d:'[{"a":1},{"a":2}]'}).length,2);assert.equal(f('[1]').length,1);assert.equal(f('bad').length,0);assert.equal(f(null).length,0);
});
