const test=require('node:test'),assert=require('node:assert/strict');
const R=(S,G,P,Pr,Price,Q=1000)=>({Symbol:S,GoodsName:G,PacketName:P,ProducerName:Pr,Price,Quantity:Q,date:'1405/10/09',Unit:'تن'});
test('IME symbol rules register sponge iron, slab and hot-rolled; exclude HBI and copper slab',async()=>{
  const lib=await import('../scripts/ime-bootstrap-lib.mjs');
  await import('../core/market-identity.js');await import('../core/ime-catalog.js');
  const C=globalThis.FooladbanIMECatalog;
  const rows=[
    R('SJS-DRI-00','آهن اسفنجی','فله','جهان فولاد سیرجان','604058',72000),
    R('KHSS-DRIBRI-00','آهن اسفنجی بریکت','فله','صبا فولاد خلیج فارس','685886',43000),
    R('GHIR-DRI-00','آهن اسفنجی','فله','غدیر ایرانیان','615806',42000),
    R('HSTC-SSG09XROA-00','تختال C','سایر','فولاد هرمزگان جنوب','1155854',102000),
    R('KSC-SSG09XROA-00','تختال C','سایر','فولاد خوزستان','1155854',20000),
    R('CSP-SC00OO-00','اسلب مسی','سایر','صنایع مس','',0),
    R('MSC-HS40009-00','ورق گرم HR','سایر','فولاد مبارکه اصفهان','1371451',240020),
    R('MSC-HSR00000-00','ورق گرم نوردکاران','سایر','فولاد مبارکه اصفهان','1371451',60060),
    R('KAS-HS00000-00','ورق گرم','سایر','فولاد کاویان','1421795',10010),
    R('ARP-HS30109-00','ورق گرم B','رول','نورد و لوله اهواز','',200),
  ];
  const {plan}=lib.planRegistrations(rows,C,{});
  const syms=plan.map(p=>p.symbol);
  assert.ok(!syms.includes('KHSS-DRIBRI-00'),'HBI excluded');
  assert.ok(!syms.includes('CSP-SC00OO-00'),'copper slab excluded');
  assert.ok(!syms.includes('ARP-HS30109-00'),'unpriced symbol excluded');
  assert.deepEqual(syms.filter(s=>s.includes('DRI')).sort(),['GHIR-DRI-00','SJS-DRI-00']);
  assert.equal(plan.filter(p=>p.product_key==='slab').length,2);
  const hr=plan.filter(p=>p.product_key==='hot-rolled');
  assert.equal(hr.length,2,'one symbol per producer');
  assert.deepEqual(hr.map(p=>p.symbol).sort(),['KAS-HS00000-00','MSC-HS40009-00']);
  assert.ok(plan.every(p=>p.tax_basis==='ime_trade_price'&&p.specification));
});
test('specific hot-rolled forms and rebar rules are not overridden by IME rules',()=>{
  const C=globalThis.FooladbanIMECatalog;
  const r=C.resolve({Symbol:'X',GoodsName:'میلگرد',PacketName:'میلگرد آجدار A3 سایز 12 به طول 12 متر',ProducerName:'کاوه'});
  assert.equal(r.key,'rebar');assert.ok(!r.imeRule);
});
test('ranking uses total window volume, not last-day volume',async()=>{
  const lib=await import('../scripts/ime-bootstrap-lib.mjs');
  const C=globalThis.FooladbanIMECatalog;
  const mk=(S,Pr,Q,date)=>({Symbol:S,GoodsName:'ورق گرم',PacketName:'سایر',ProducerName:Pr,Price:'1000',Quantity:Q,date});
  const rows=[mk('BIG','مبارکه',200000,'1405/10/01'),mk('BIG','مبارکه',10,'1405/10/09'),
    mk('A','الف',5000,'1405/10/09'),mk('B','ب',4000,'1405/10/09'),mk('C','ج',3000,'1405/10/09')];
  const {plan}=lib.planRegistrations(rows,C,{});
  assert.deepEqual(plan.map(p=>p.symbol),['BIG','A','B']);
});
