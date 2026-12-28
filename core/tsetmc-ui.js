(()=>{'use strict';
const layers=window.FooladbanLayers,host=layers?.node('analysis');
if(!host||document.getElementById('fbTsetmcEquities'))return;
const KEY='fooladban.tsetmc.watch.v1',DEFAULT_API='https://fooladban-steel-api.n-razaniemail.workers.dev';
const $=id=>document.getElementById(id);
const style=document.createElement('style');
style.textContent=`
#fbTsetmcEquities{margin:0 0 16px;padding:16px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
#fbTsetmcEquities h2{margin:0;font-size:1rem}
#fbTsetmcEquities .tsetmc-sub{margin:5px 0 13px;color:var(--muted);font-size:.73rem;line-height:1.9}
#fbTsetmcEquities .tsetmc-search{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
#fbTsetmcEquities input{min-width:0}
#fbTsetmcEquities .tsetmc-results,#fbTsetmcEquities .tsetmc-watch{display:grid;gap:8px;margin-top:12px}
#fbTsetmcEquities .tsetmc-result,#fbTsetmcEquities .tsetmc-card{padding:11px;border:1px solid var(--line);border-radius:12px;background:var(--panel2)}
#fbTsetmcEquities .tsetmc-result{display:flex;align-items:center;justify-content:space-between;gap:10px}
#fbTsetmcEquities .tsetmc-result b,#fbTsetmcEquities .tsetmc-card b{font-size:.82rem}
#fbTsetmcEquities .tsetmc-result small,#fbTsetmcEquities .tsetmc-card small{display:block;color:var(--muted);font-size:.68rem;margin-top:3px}
#fbTsetmcEquities .tsetmc-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
#fbTsetmcEquities .tsetmc-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:10px}
#fbTsetmcEquities .tsetmc-metric{padding:8px;border-radius:9px;background:var(--panel)}
#fbTsetmcEquities .tsetmc-metric small{margin:0}
#fbTsetmcEquities .tsetmc-metric strong{display:block;margin-top:3px;font-size:.85rem;direction:ltr;text-align:right;overflow-wrap:anywhere}
#fbTsetmcEquities .tsetmc-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
#fbTsetmcEquities .tsetmc-actions .btn{font-size:.7rem;padding:6px 9px}
#fbTsetmcEquities .tsetmc-status{font-size:.72rem;color:var(--muted);margin-top:9px;min-height:1.5em}
#fbTsetmcEquities .tsetmc-note{font-size:.68rem;color:var(--muted);line-height:1.8;margin-top:10px}
@media(max-width:520px){#fbTsetmcEquities{padding:12px}#fbTsetmcEquities .tsetmc-search{grid-template-columns:1fr}#fbTsetmcEquities .tsetmc-result{align-items:flex-start;flex-direction:column}#fbTsetmcEquities .tsetmc-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
document.head.append(style);
const panel=document.createElement('section');panel.id='fbTsetmcEquities';panel.setAttribute('aria-labelledby','fbTsetmcTitle');
const h=document.createElement('h2');h.id='fbTsetmcTitle';h.textContent='دیده‌بان سهام شرکت‌های فولادی';
const sub=document.createElement('p');sub.className='tsetmc-sub';sub.textContent='جست‌وجوی نماد در TSETMC، انتخاب هویت دقیق نماد و دریافت قیمت پایانی و آخرین معامله از مرجع بورس تهران.';
const form=document.createElement('form');form.className='tsetmc-search';
const input=document.createElement('input');input.type='search';input.minLength=2;input.maxLength=48;input.placeholder='نام شرکت یا نماد؛ مانند فولاد';input.setAttribute('aria-label','جستجوی نماد یا نام شرکت');
const searchBtn=document.createElement('button');searchBtn.type='submit';searchBtn.className='btn primary';searchBtn.textContent='جستجوی نماد';form.append(input,searchBtn);
const results=document.createElement('div');results.className='tsetmc-results';
const status=document.createElement('div');status.className='tsetmc-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
const watchHead=document.createElement('div');watchHead.className='panel-head';watchHead.style.marginTop='17px';
const watchTitle=document.createElement('b');watchTitle.textContent='نمادهای انتخاب‌شده';
const refresh=document.createElement('button');refresh.type='button';refresh.className='btn';refresh.textContent='بروزرسانی قیمت‌ها';watchHead.append(watchTitle,refresh);
const watch=document.createElement('div');watch.className='tsetmc-watch';
const note=document.createElement('p');note.className='tsetmc-note';note.textContent='قیمت‌ها از TSETMC و برحسب ریال به‌ازای هر سهم هستند. این بخش مستقل از قیمت محصولات فیزیکی و داده‌های بورس کالاست. اگر TSETMC دسترسی سرور را محدود کند، خطای منبع نمایش داده می‌شود و داده ساختگی جایگزین نخواهد شد.';
panel.append(h,sub,form,results,status,watchHead,watch,note);
const intro=host.querySelector('.fb-layer-intro');if(intro)intro.after(panel);else host.prepend(panel);
let items=[];try{const saved=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(saved))items=saved.filter(x=>x&&/^\d{5,24}$/.test(String(x.insCode))&&x.symbol&&x.name).slice(0,20)}catch{}
const fa=n=>Number(n||0).toLocaleString('fa-IR',{maximumFractionDigits:0});
function api(){let settings={};try{settings=JSON.parse(localStorage.getItem('fooladban.v1')||'{}').settings||{}}catch{}return String(settings.apiUrl||DEFAULT_API).replace(/\/+$/,'')}
async function get(path){const r=await fetch(api()+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(20000)});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false)throw new Error(d.error||'خطا در دریافت اطلاعات TSETMC');return d}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(items))}catch{}}
function button(label,fn,cls=''){const b=document.createElement('button');b.type='button';b.className='btn '+cls;b.textContent=label;b.addEventListener('click',fn);return b}
function renderResults(rows){results.replaceChildren();if(!rows.length){const e=document.createElement('div');e.className='empty';e.textContent='نمادی با این عبارت پیدا نشد.';results.append(e);return}
 rows.forEach(row=>{const box=document.createElement('div');box.className='tsetmc-result';const copy=document.createElement('div'),name=document.createElement('b'),meta=document.createElement('small');name.textContent=row.symbol+' · '+row.name;meta.textContent='کد شناسایی: '+row.insCode+' · بازار: '+(row.flow===1?'بورس':row.flow===2?'فرابورس':row.flow===4?'پایه':'کد '+(row.flow??'نامشخص'));copy.append(name,meta);const exists=items.some(x=>x.insCode===row.insCode);box.append(copy,button(exists?'افزوده شده':'افزودن به دیده‌بان',()=>{if(items.some(x=>x.insCode===row.insCode))return;items.unshift({...row,quote:null});items=items.slice(0,20);persist();renderWatch();status.textContent='نماد '+row.symbol+' به دیده‌بان اضافه شد.'},exists?'':'primary'));results.append(box)})
}
function renderWatch(){watch.replaceChildren();if(!items.length){const e=document.createElement('div');e.className='empty';e.textContent='هنوز نمادی انتخاب نشده است؛ نام شرکت یا نماد را جست‌وجو کنید.';watch.append(e);return}
 items.forEach(item=>{const card=document.createElement('article');card.className='tsetmc-card';const head=document.createElement('div');head.className='tsetmc-card-head';const copy=document.createElement('div'),name=document.createElement('b'),meta=document.createElement('small');name.textContent=item.symbol+' · '+item.name;meta.textContent='کد نماد: '+item.insCode;copy.append(name,meta);head.append(copy);card.append(head);
 const q=item.quote;if(q){const metrics=document.createElement('div');metrics.className='tsetmc-metrics';const vals=[['آخرین معامله',q.lastPrice],['قیمت پایانی',q.closingPrice],['قیمت دیروز',q.yesterdayPrice],['حجم معاملات',q.volume],['ارزش معاملات',q.value],['تعداد معاملات',q.trades]];for(const [label,value] of vals){const m=document.createElement('div');m.className='tsetmc-metric';const l=document.createElement('small'),v=document.createElement('strong');l.textContent=label;v.textContent=value===null?'—':fa(value);m.append(l,v);metrics.append(m)}card.append(metrics);const stamp=document.createElement('small');stamp.textContent='تاریخ/زمان داده: '+(q.date||'—')+' '+(q.time||'');card.append(stamp)}
 else{const empty=document.createElement('small');empty.textContent='هنوز قیمت دریافت نشده است.';card.append(empty)}
 const actions=document.createElement('div');actions.className='tsetmc-actions';actions.append(button('دریافت قیمت',()=>refreshOne(item.insCode)),button('حذف',()=>{items=items.filter(x=>x.insCode!==item.insCode);persist();renderWatch()},'danger'));card.append(actions);watch.append(card)})
}
async function refreshOne(code){const item=items.find(x=>x.insCode===code);if(!item)return;status.textContent='در حال دریافت قیمت '+item.symbol+'…';try{const data=await get('/public/tsetmc/quote?ins_code='+encodeURIComponent(code));item.quote={...data.quote,fetchedAt:Date.now()};persist();renderWatch();status.textContent='قیمت '+item.symbol+' دریافت شد.'}catch(e){status.textContent='دریافت قیمت '+item.symbol+' ناموفق بود: '+e.message}}
form.addEventListener('submit',async e=>{e.preventDefault();const q=input.value.trim();if(q.length<2){status.textContent='حداقل دو نویسه وارد کنید.';return}searchBtn.disabled=true;status.textContent='در حال جست‌وجوی نماد در TSETMC…';results.replaceChildren();try{const data=await get('/public/tsetmc/search?q='+encodeURIComponent(q));renderResults(data.results||[]);status.textContent=(data.results||[]).length+' نتیجه از TSETMC دریافت شد.'}catch(e){status.textContent='جست‌وجوی نماد ناموفق بود: '+e.message}finally{searchBtn.disabled=false}});
refresh.addEventListener('click',async()=>{if(!items.length){status.textContent='ابتدا نماد را به دیده‌بان اضافه کنید.';return}refresh.disabled=true;let ok=0;try{for(const item of items){try{const data=await get('/public/tsetmc/quote?ins_code='+encodeURIComponent(item.insCode));item.quote={...data.quote,fetchedAt:Date.now()};ok++;persist();renderWatch()}catch(error){status.textContent='خطای '+item.symbol+': '+error.message}}status.textContent='بروزرسانی پایان یافت؛ '+fa(ok)+' از '+fa(items.length)+' نماد موفق.'}finally{refresh.disabled=false}});
renderWatch();
})();
