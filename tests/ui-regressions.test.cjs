const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('منوی اصلی فقط یک مورد «ماژول‌های هوشمند» دارد (بدون دکمهٔ تکراری terminal-ui)',()=>{
  assert.ok(!/moduleHub\s*=\s*document/.test(read('core/terminal-ui.js')));
  assert.equal((read('core/app-shell.js').match(/\['smart-modules',glyph/g)||[]).length,1);
});
test('market-intelligence-ui.init به root تعریف‌شده دسترسی دارد',()=>{
  const s=read('core/market-intelligence-ui.js');
  assert.match(s,/function init\(\)\{\s*const root=globalThis/);
});
