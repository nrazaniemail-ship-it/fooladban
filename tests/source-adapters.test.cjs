const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('source-specific steel price adapters',async t=>{
 const {identifyAdapter,extractStructuredPrice,extractPivanTablePrice,tradingEconomicsUrl}=await import('../workers/source-adapters.js');
 await t.test('recognizes supported sources',()=>{
  assert.equal(identifyAdapter('https://ahanonline.com/product/example').id,'ahanonline');
  assert.equal(identifyAdapter('https://fa.tradingeconomics.com/commodity/steel').id,'tradingeconomics');
  assert.equal(identifyAdapter('https://pivan.co/product/x').id,'pivan');
  assert.equal(identifyAdapter('https://unknown.example/prices').id,'custom');
 });
 await t.test('maps catalogue products to Trading Economics pages',()=>{
  assert.equal(tradingEconomicsUrl('hot-rolled'),'https://fa.tradingeconomics.com/commodity/hrc-steel');
  assert.equal(tradingEconomicsUrl('iron-ore-fines'),'https://fa.tradingeconomics.com/commodity/iron-ore');
  assert.equal(tradingEconomicsUrl('not-mapped'),null);
 });
 await t.test('extracts Product Offer price from JSON-LD',()=>{
  const html='<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Rebar","offers":{"@type":"Offer","price":"115450","priceCurrency":"IRR"}}</script>';
  assert.equal(extractStructuredPrice(html,'ahanonline'),115450);
 });
 await t.test('extracts OpenGraph price',()=>{
  assert.equal(extractStructuredPrice('<meta property="product:price:amount" content="1429.05">','tradingeconomics'),1429.05);
 });
 await t.test('matches Pivan flat and coil rows by dimensions, form, maker, delivery and tax',()=>{
  const html='<table><tr><td>ورق سیاه - 2 - فولاد مبارکه - 200x100</td><td>۱۰۰<small>x</small>۲۰۰</td><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td>انبار تهران</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۶,۴۴۰</span><span class="ex-tax">۱۷۸,۶۰۰</span></td></tr><tr><td>ورق سیاه - 2 - فولاد مبارکه - رول عرض 100</td><td>۱۰۰</td><td>فولاد مبارکه اصفهان</td><td>رول</td><td>اصفهان</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۳,۴۴۰</span><span class="ex-tax">۱۷۵,۹۰۰</span></td></tr></table>';
  const flat={product_key:'hot-rolled-black-flat',specification:'ST37 · ۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'انبار تهران',tax_basis:'ex_vat',measure_unit:'kg'};
  const coil={product_key:'hot-rolled-black-coil',specification:'ST37 · ۲×۱۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'اصفهان',tax_basis:'ex_vat',measure_unit:'kg'};
  assert.equal(extractPivanTablePrice(html,flat),178600);
  assert.equal(extractPivanTablePrice(html,coil),175900);
  assert.equal(extractPivanTablePrice(html,{...flat,specification:'ST37 · ۳×۱۰۰۰×۲۰۰۰ · فولاد مبارکه'}),null);
  assert.equal(extractPivanTablePrice(html,{...flat,tax_basis:'unknown'}),null);
  assert.equal(extractPivanTablePrice(html,{...flat,delivery:'اصفهان'}),null);
  assert.equal(extractPivanTablePrice(html,{...flat,measure_unit:'ton'}),null);
  assert.equal(extractPivanTablePrice(html,{...flat,specification:'۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه'}),null);
 });
 await t.test('extracts current five-column Pivan tables grouped by thickness',()=>{
  const html='<h3>ورق سیاه ضخامت 2</h3><table><tr><th>برند</th><th>حالت</th><th>محل تحویل</th><th>واحد</th><th>قیمت</th></tr><tr><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td>انبار تهران</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۳,۰۰۰</span><span class="ex-tax">۱۷۵,۵۰۰</span></td></tr><tr><td>فولاد مبارکه اصفهان</td><td>رول</td><td>اصفهان</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۰,۰۰۰</span><span class="ex-tax">۱۷۲,۷۰۰</span></td></tr></table><h3>ورق سیاه ضخامت 3</h3><table><tr><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td>انبار تهران</td><td>کیلوگرم</td><td><span class="in-tax">۱۷۲,۰۰۰</span><span class="ex-tax">۱۵۶,۴۰۰</span></td></tr></table>';
  const flat={product_key:'hot-rolled-black-flat',specification:'ST37 · ۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'انبار تهران',tax_basis:'ex_vat',measure_unit:'kg'};
  const coil={product_key:'hot-rolled-black-coil',specification:'ST37 · ۲×۱۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'اصفهان',tax_basis:'ex_vat',measure_unit:'kg'};
  assert.equal(extractPivanTablePrice(html,flat),175500);
  assert.equal(extractPivanTablePrice(html,coil),172700);
  assert.equal(extractPivanTablePrice(html,{...flat,tax_basis:'inc_vat',measure_unit:'kg'}),193000);
  assert.equal(extractPivanTablePrice(html,{...flat,specification:'ST37 · ۳×۱۰۰۰×۲۰۰۰ · فولاد مبارکه'}),156400);
 });
 await t.test('extracts live eight-column Pivan rows with centimetre dimensions',()=>{
  const html='<div data-table-name="ورق سیاه ضخامت 2"><table><tr><td>۱۰۰<small>x</small>۲۰۰</td><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td><span>انبار تهران</span></td><td>کیلوگرم</td><td><span class="in-tax">۱۹۳,۰۰۰</span><span class="ex-tax">۱۷۵,۵۰۰</span></td><td>۰.۰ %</td><td>نمودار</td></tr><tr><td>۱۰۰</td><td>فولاد مبارکه اصفهان</td><td>رول</td><td>اصفهان</td><td>کیلوگرم</td><td><span class="in-tax">۱۹۰,۰۰۰</span><span class="ex-tax">۱۷۲,۷۰۰</span></td><td>۰.۰ %</td><td>نمودار</td></tr></table></div><div data-table-name="ورق سیاه ضخامت 3"><table><tr><td>۱۰۰<small>x</small>۲۰۰</td><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td><span>انبار تهران</span></td><td>کیلوگرم</td><td><span class="in-tax">۱۷۲,۰۰۰</span><span class="ex-tax">۱۵۶,۴۰۰</span></td><td>۰.۰ %</td><td>نمودار</td></tr></table></div>';
  const flat={product_key:'hot-rolled-black-flat',specification:'ST37 · ۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'انبار تهران',tax_basis:'ex_vat',measure_unit:'kg'};
  const coil={product_key:'hot-rolled-black-coil',specification:'ST37 · ۲×۱۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'اصفهان',tax_basis:'ex_vat',measure_unit:'kg'};
  assert.equal(extractPivanTablePrice(html,flat),175500);
  assert.equal(extractPivanTablePrice(html,coil),172700);
  assert.equal(extractPivanTablePrice(html,{...flat,tax_basis:'inc_vat',measure_unit:'kg'}),193000);
  assert.equal(extractPivanTablePrice(html,{...flat,specification:'ST37 · ۳×۱۰۰۰×۲۰۰۰ · فولاد مبارکه'}),156400);
 });

 await t.test('supports generic black-sheet only when dimensions prove flat or explicit form proves coil',()=>{
  const html='<div data-table-name="ورق سیاه ضخامت 2"><table><tr><td>۱۰۰x۲۰۰</td><td>فولاد مبارکه اصفهان</td><td>برش خورده</td><td>انبار تهران</td><td>کیلوگرم</td><td><span class="ex-tax">۱۷۵,۵۰۰</span></td><td>۰</td><td>نمودار</td></tr><tr><td>۱۰۰</td><td>فولاد مبارکه اصفهان</td><td>رول</td><td>اصفهان</td><td>کیلوگرم</td><td><span class="ex-tax">۱۷۲,۷۰۰</span></td><td>۰</td><td>نمودار</td></tr></table></div>';
  const base={product_name:'ورق سیاه',specification:'ST37 · ۲×۱۰۰۰×۲۰۰۰ · فولاد مبارکه',url:'https://pivan.co/product-category/sheet/st37-sheet/',delivery:'انبار تهران',tax_basis:'ex_vat',measure_unit:'kg'};
  assert.equal(extractPivanTablePrice(html,{...base,product_key:'black-sheet'}),175500);
  assert.equal(extractPivanTablePrice(html,{...base,product_key:'black-sheet',specification:'ST37 · ۲×۱۰۰۰ · فولاد مبارکه',delivery:'اصفهان'}),null);
  assert.equal(extractPivanTablePrice(html,{...base,product_key:'black-sheet',specification:'ST37 · ۲×۱۰۰۰ · فولاد مبارکه · کلاف',delivery:'اصفهان'}),172700);
 });
 await t.test('does not guess when no structured price exists',()=>{
  assert.equal(extractStructuredPrice('<html><body>Steel market is stable</body></html>','custom'),null);
 });
});

test('Pivan reference auto-selects the relevant product category URL',()=>{\n const source=fs.readFileSync('core/market-config.js','utf8');\n const declaration=source.match(/function pivanPageForProduct\\(key\\)\\{[\\s\\S]*?\\}/);\n assert.ok(declaration,'Pivan product URL resolver must exist');\n const resolve=vm.runInNewContext('('+declaration[0]+')');\n assert.equal(resolve('rebar'),'https://pivan.co/product-category/rebar/');\n assert.equal(resolve('long-sections'),'https://pivan.co/product-category/beam-h/');\n assert.equal(resolve('galvanized'),'https://pivan.co/product-category/sheet/galvanize-sheet/');\n assert.equal(resolve('hot-rolled-black-flat'),'https://pivan.co/product-category/sheet/st37-sheet/');\n assert.equal(resolve('hot-rolled-black-coil'),'https://pivan.co/product-category/sheet/st37-sheet/');\n assert.equal(resolve('unknown-product'),'');\n});\n