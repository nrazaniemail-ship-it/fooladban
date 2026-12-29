(()=>{
'use strict';
const $=id=>document.getElementById(id);
const root=document.querySelector('main.wrap');
if(!root||document.getElementById('fooladbanLayerShell'))return;
const side=document.querySelector('.layout aside');
const panels=side?[...side.querySelectorAll(':scope > .panel')]:[];
if(panels[1])panels[1].id='settingsMonitorPanel';
const eventPanel=[...root.querySelectorAll('.panel')].find(x=>x.querySelector('#alerts'));
if(eventPanel)eventPanel.id='eventsPanel';
const hero=root.querySelector('.hero'),stats=root.querySelector('.stats');
const layout=root.querySelector('.layout');
const market=$('marketPanel'),source=$('sourcePanel'),addSourcePanel=$('mcAddSourcePanel'),insights=$('marketInsights'),compare=$('comparisonPanel'),chart=$('chartPanel');
const add=$('addPanel'),catalog=$('mcProductCatalog'),picks=$('mcDashboardPicks'),registry=$('mcSourceRegistry'),settings=$('settingsMonitorPanel');
const shell=document.createElement('div');shell.id='fooladbanLayerShell';
const layers={};
function layer(id,title,subtitle){const n=document.createElement('section');n.className='fb-layer';n.id='layer-'+id;n.dataset.layer=id;n.setAttribute('aria-label',title);const h=document.createElement('div');h.className='fb-layer-intro';const copy=document.createElement('div');const t=document.createElement('h1');t.textContent=title;const p=document.createElement('p');p.textContent=subtitle;if(id==='dashboard'){copy.append(t)}else copy.append(t,p);h.append(copy);if(id!=='dashboard')n.append(h);if(id==='dashboard'){const refresh=document.createElement('button');refresh.type='button';refresh.id='fbDashboardRefresh';refresh.className='fb-dashboard-refresh';const spinner=document.createElement('span');spinner.className='fb-dashboard-refresh-spinner';spinner.setAttribute('aria-hidden','true');const label=document.createElement('span');label.className='fb-dashboard-refresh-label';label.textContent='بروزرسانی';label.setAttribute('aria-live','polite');refresh.append(spinner,label);refresh.title='بروزرسانی قیمت محصولات و اطلاعات بازار';refresh.setAttribute('aria-label','بروزرسانی قیمت محصولات و اطلاعات بازار');refresh.addEventListener('click',()=>{if(typeof window.FooladbanRefreshAll==='function')window.FooladbanRefreshAll()});n.append(refresh)}shell.append(n);layers[id]=n;return n}
const dashboard=layer('dashboard','داشبورد فولادکار','نمای فشرده و مدیریتی بازار فولاد ایران و جهان');
const dashboardRefreshStyle=document.createElement('style');dashboardRefreshStyle.textContent='.fb-dashboard-refresh{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:49px;margin:0 0 15px;padding:11px 16px;border:1px solid #b9d9f0;border-radius:12px;background:#dceeff;color:#145a8a;font-weight:800;font-size:1rem;letter-spacing:.01em;box-shadow:0 5px 16px #1769aa30;transition:background .25s,border-color .25s,box-shadow .25s}.fb-dashboard-refresh:active{transform:scale(.995)}.fb-dashboard-refresh:disabled{cursor:wait;opacity:1}.fb-dashboard-refresh-spinner{display:none;width:18px;height:18px;flex:0 0 18px;border:2.5px solid currentColor;border-left-color:transparent;border-radius:50%;box-sizing:border-box}.fb-dashboard-refresh.is-loading{color:#145a8a;background:#cfe6fa;border-color:#a9cfea;box-shadow:none}.fb-dashboard-refresh.is-loading .fb-dashboard-refresh-spinner{display:inline-block;animation:fb-dashboard-spin .75s linear infinite}.fb-dashboard-refresh.is-done{background:#218b52;border-color:#35b96f;color:#fff;box-shadow:0 5px 16px #218b5240}@keyframes fb-dashboard-spin{to{transform:rotate(360deg)}}';document.head.append(dashboardRefreshStyle);
const products=layer('products','سبد محصولات','انتخاب، تعریف و مدیریت محصولات تحت پایش');
const sources=layer('sources','مراجع قیمت','مدیریت مراجع رسمی، خصوصی و بین‌المللی');
const analysis=layer('analysis','تحلیل بازار','رتبه‌بندی سناریوهای خرید و فروش با روش TOPSIS');
const assistant=layer('assistant','دستیار معامله','برآورد رقم معامله، شرایط خرید و فروش و هزینه‌های حمل');
const adminLayer=layer('admin','کاربران','مدیریت حساب‌ها، نقش‌ها و گزارش فعالیت');
const settingsLayer=layer('settings','تنظیمات','شخصی‌سازی محیط، مدیریت پایش و راهنمای استفاده');
const smartModules=layer('smart-modules','ماژول‌های هوشمند','ابزارهای هوشمند بازار در همان فضای کاری فولادکار');
const smartRoot=document.createElement('div');
smartRoot.id='smartModulesReactRoot';
smartRoot.className='fk-embedded-content';
smartModules.append(smartRoot);
let smartBundleLoading=false;
async function mountSmartModules(){
 if(smartBundleLoading||smartRoot.dataset.mounted==='1')return;
 smartBundleLoading=true;
 try{
  const response=await fetch('./react/index.html',{cache:'no-cache'});
  if(!response.ok)throw new Error('smart_modules_bundle_unavailable');
  const html=await response.text();
  const css=[...html.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*>/g)].map(x=>x[1]);
  const js=html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*><\/script>/);
  css.forEach(href=>{const link=document.createElement('link');link.rel='stylesheet';link.href=new URL(href,response.url).href;document.head.append(link)});
  if(!js)throw new Error('smart_modules_entry_missing');
  const script=document.createElement('script');script.type='module';script.src=new URL(js[1],response.url).href;script.dataset.fooladkarSmartModules='1';
  await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script)});
  smartRoot.dataset.mounted='1';
 }catch(error){smartRoot.textContent='بارگذاری ماژول‌های هوشمند ناموفق بود. اتصال شبکه را بررسی و صفحه را دوباره بارگذاری کنید.';smartRoot.dataset.error='1';}
 finally{smartBundleLoading=false}
}
function move(parent,...nodes){nodes.filter(Boolean).forEach(n=>parent.append(n))}
hero?.remove();stats?.remove();move(dashboard,picks,add);
if(market){market.hidden=true;market.setAttribute('aria-hidden','true');market.style.display='none';document.body.append(market)}
move(products,catalog);
move(sources,source,registry,addSourcePanel);
move(analysis,insights,compare,chart,eventPanel);

const nav=document.createElement('nav');nav.className='fb-layer-nav';nav.id='fbLayerNav';nav.setAttribute('aria-label','ناوبری لایه‌های برنامه');
const navSearch=document.createElement('input');navSearch.type='search';navSearch.className='fb-sidebar-search';navSearch.placeholder='جست‌وجو در بخش‌ها';navSearch.setAttribute('aria-label','جست‌وجو در بخش‌های برنامه');nav.append(navSearch);
const glyph=(paths)=>'<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
const navItems=[
 ['dashboard',glyph('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'),'داشبورد'],
 ['products',glyph('<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 8 7.5 4.5L19.5 8M12 12.5V21"/>'),'محصولات'],
 ['sources',glyph('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.2 2.4 3.2 5.2 3.2 8.5s-1 6.1-3.2 8.5c-2.2-2.4-3.2-5.2-3.2-8.5s1-6.1 3.2-8.5Z"/>'),'مراجع قیمت'],
 ['analysis',glyph('<path d="M4 18.5 9 13l3.5 3 7-8"/><path d="M15.5 8H20v4.5"/>'),'تحلیل'],
 ['assistant',glyph('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h5M8 17h3"/>'),'دستیار'],
 ['admin',glyph('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3 2.4-4.5 5.5-4.5s5 1.5 5.5 4.5"/><path d="M16 5.5a3 3 0 0 1 0 5.8M17 15c2.2.3 3.4 1.6 3.7 4"/>'),'کاربران'],
 ['smart-modules',glyph('<path d="M12 3 14 8l5 2-5 2-2 5-2-5-5-2 5-2 2-5Z"/><path d="m19 15 1 2.5 2.5 1-2.5 1L19 22l-1-2.5-2.5-1 2.5-1L19 15Z"/>'),'ماژول‌های هوشمند'],
 ['settings',glyph('<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.1 1.8-1.7 2.9-2.1-.5a7.8 7.8 0 0 1-1.7 1l-.5 2h-3.3l-.5-2a7.8 7.8 0 0 1-1.7-1l-2.1.5-1.7-2.9 1.1-1.8a7.2 7.2 0 0 1 0-2l-1.1-1.8 1.7-2.9 2.1.5a7.8 7.8 0 0 1 1.7-1l.5-2h3.3l.5 2a7.8 7.8 0 0 1 1.7 1l2.1-.5 1.7 2.9-1.1 1.8a7.2 7.2 0 0 1 0 2Z"/>'),'تنظیمات']
];
for(const [id,ico,label] of navItems){const b=document.createElement('button');b.type='button';if(id==='admin')b.hidden=true;b.dataset.layerTarget=id;b.innerHTML='<span class="fb-nav-icon" aria-hidden="true">'+ico+'</span><span>'+label+'</span>';b.addEventListener('click',()=>navigateToLayer(id));nav.append(b)}
navSearch.addEventListener('input',()=>{const q=navSearch.value.trim().toLocaleLowerCase();nav.querySelectorAll('button[data-layer-target]').forEach(b=>{b.hidden=b.textContent.toLocaleLowerCase().includes(q)?false:true})});
const top=document.querySelector('header.top');if(top)top.after(nav);root.insertBefore(shell,layout);if(layout)layout.remove();
// Remove every legacy bottom navigation instance; the shared layer menu is the only navigation surface.
document.querySelectorAll('.bottomnav').forEach(el=>el.remove());
function dedupeSmartModuleMenuItems(){
 const canonical=[...nav.querySelectorAll('button[data-layer-target="smart-modules"]')];
 canonical.slice(1).forEach(item=>item.remove());
 const compact=value=>String(value||'').normalize('NFKC').replace(/[\\s\\u200c\\u200f\\u202a-\\u202e]/g,'');
 const smartKey='ماژولهایهوشمند';
 document.querySelectorAll('button,a,[role="button"],[role="menuitem"]').forEach(item=>{
  if(nav.contains(item))return;
  const label=compact(item.innerText||item.textContent||'');
  const target=compact(item.getAttribute('aria-label')||item.getAttribute('title')||'');
  if(item.dataset.layerTarget==='smart-modules'||label.includes(smartKey)||target.includes(smartKey))item.remove();
 });
}
dedupeSmartModuleMenuItems();
new MutationObserver(dedupeSmartModuleMenuItems).observe(document.body,{childList:true,subtree:true});
function card(title,content,open=false){const d=document.createElement('details');d.className='fb-settings-card';if(open)d.open=true;const s=document.createElement('summary');s.textContent=title;const body=document.createElement('div');body.className='fb-settings-body';body.append(content);d.append(s,body);return d}
function row(label,control,help){const w=document.createElement('div');w.className='fb-setting-row';const left=document.createElement('div');left.className='fb-setting-copy';const b=document.createElement('b');b.textContent=label;left.append(b);if(help){const p=document.createElement('small');p.textContent=help;left.append(p)}w.append(left,control);return w}
function button(text,fn,cls=''){const b=document.createElement('button');b.type='button';b.className='btn '+cls;b.textContent=text;b.addEventListener('click',fn);return b}
function select(options,value,onchange){const s=document.createElement('select');for(const [v,l] of options){const o=document.createElement('option');o.value=v;o.textContent=l;s.append(o)}s.value=value;s.addEventListener('change',()=>onchange(s.value));return s}
let savedUI={};try{savedUI=JSON.parse(localStorage.getItem('fooladban.ui.v1')||'{}')||{}}catch{}let ui={density:'comfortable',...savedUI};
function applyUI(){document.documentElement.dataset.theme='light';document.documentElement.style.colorScheme='light';document.body.dataset.density=ui.density||'comfortable';const themeMeta=document.querySelector('meta[name="theme-color"]');if(themeMeta)themeMeta.content='#f3f6f8';if(ui.fontFamily)document.body.style.fontFamily=ui.fontFamily+',sans-serif';}
function saveUI(){try{localStorage.setItem('fooladban.ui.v1',JSON.stringify(ui))}catch{}applyUI()}
function syncTopControls(){const lang=$('fbTopLanguage');if(lang){lang.textContent=(ui.language||'fa').toUpperCase();lang.setAttribute('aria-label','زبان انتخاب‌شده: '+(ui.language==='en'?'English':'فارسی'))}}
$('fbTopLanguage')?.addEventListener('click',()=>{ui.language=ui.language==='en'?'fa':'en';saveUI();syncTopControls();toastSetting(ui.language==='en'?'English selected; full interface translation is not enabled yet.':'زبان فارسی انتخاب شد')});
function updateTehranClock(){
 const now=new Date(),zone='Asia/Tehran';
 const clock=$('fbTehranClock'),persian=$('fbPersianDate'),weekday=$('fbWeekday'),gregorian=$('fbGregorianDate');
 if(clock)clock.textContent=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now);
 if(persian){const parts=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:zone,day:'2-digit',month:'long',year:'numeric'}).formatToParts(now);const part=k=>parts.find(x=>x.type===k)?.value||'';persian.textContent=part('day')+' - '+part('month')+' - '+part('year')}
 if(weekday)weekday.textContent=new Intl.DateTimeFormat('fa-IR',{timeZone:zone,weekday:'long'}).format(now)
 if(gregorian){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'2-digit',month:'short',year:'numeric'}).formatToParts(now);const part=k=>parts.find(x=>x.type===k)?.value||'';gregorian.textContent=part('day')+' - '+part('month')+' - '+part('year')}
}
syncTopControls();updateTehranClock();setInterval(updateTehranClock,1000);applyUI();
const monitor=document.createElement('div');if(settings){settings.classList.remove('panel');settings.querySelector('.panel-head')?.remove()}monitor.append(settings);
const navOrder=['dashboard','products','sources','analysis','assistant','smart-modules','admin','settings'];
const navNames={dashboard:'داشبورد',products:'محصولات',sources:'مراجع قیمت',analysis:'تحلیل بازار',assistant:'دستیار معامله','smart-modules':'ماژول‌های هوشمند',admin:'کاربران و دسترسی',settings:'تنظیمات'};
ui.navOrder=Array.isArray(ui.navOrder)&&ui.navOrder.length===navOrder.length&&navOrder.every(x=>ui.navOrder.includes(x))?ui.navOrder:navOrder.slice();
ui.navOrder.forEach(k=>{const b=nav.querySelector('[data-layer-target="'+k+'"]');if(b)nav.append(b)});
function renderLayerOrder(host){host.replaceChildren();ui.navOrder.forEach((id,i)=>{const item=document.createElement('div');item.className='fb-setting-row fb-layer-order';const title=document.createElement('b');title.textContent=(i+1).toLocaleString('fa-IR')+' · '+navNames[id];const actions=document.createElement('div');actions.className='fb-order-actions';const up=button('↑',()=>shift(id,-1));const down=button('↓',()=>shift(id,1));up.disabled=i===0;down.disabled=i===ui.navOrder.length-1;actions.append(up,down);item.append(title,actions);host.append(item)})}
function shift(id,delta){const i=ui.navOrder.indexOf(id),j=Math.max(0,Math.min(ui.navOrder.length-1,i+delta));if(i===j)return;[ui.navOrder[i],ui.navOrder[j]]=[ui.navOrder[j],ui.navOrder[i]];const bs=[...nav.querySelectorAll('button')];ui.navOrder.forEach((k,index)=>{const b=bs.find(x=>x.dataset.layerTarget===k);if(b)nav.append(b)});saveUI();renderLayerOrder(orderHost)}
const orderHost=document.createElement('div');renderLayerOrder(orderHost);
const orderTools=document.createElement('div');orderTools.className='fb-settings-stack';orderTools.append(orderHost);
const template=document.createElement('div');template.className='fb-settings-stack';
const density=select([['comfortable','راحت و خوانا'],['compact','فشرده']],ui.density,v=>{ui.density=v;saveUI()});
template.append(row('قالب نمایش',density,'فاصله‌گذاری کارت‌ها و تراکم اطلاعات'),button('ذخیره قالب فعلی',saveUI,'primary'));
const guide=document.createElement('div');guide.className='fb-guide-list';
const guideItems=[['داشبورد','نمای خلاصه شاخص‌ها و محصولات منتخب'],['محصولات','تعریف کالاها و انتخاب اقلام قابل پایش'],['مراجع قیمت','فعال‌سازی، حذف و اولویت‌بندی منابع در هر بازار'],['تحلیل بازار','مقایسه قیمت‌های هم‌مشخصات و مشاهده روند'],['دستیار معامله','مقایسه قیمت تمام‌شده، حمل و سناریوهای سودآوری'],['تنظیمات','مدیریت ظاهر، اتصال داده و تنظیمات پایش']];
for(const [t,d] of guideItems){const x=document.createElement('div');x.className='fb-guide-item';const b=document.createElement('b');b.textContent=t;const p=document.createElement('p');p.textContent=d;x.append(b,p);guide.append(x)}
const data=document.createElement('div');data.className='fb-settings-stack';data.append(button('دریافت خروجی قیمت‌ها (CSV)',()=>$('exportBtn')?.click()),button('بررسی همه قیمت‌ها',()=>$('checkNow')?.click()));
const language=document.createElement('div');language.className='fb-settings-stack';language.append(row('زبان برنامه',select([['fa','فارسی'],['en','English']],ui.language||'fa',v=>{ui.language=v;saveUI();toastSetting('زبان انتخاب شد؛ ترجمه کامل رابط هنوز فعال نشده است.')}),'زبان پیش‌فرض محیط'));
const navBar=document.createElement('div');navBar.className='fb-settings-stack';navBar.append(row('جایگاه نوار ناوبری',select([['bottom','پایین صفحه'],['top','بالای صفحه']],ui.navPosition||'bottom',v=>{ui.navPosition=v;saveUI();nav.style.top=v==='top'?'70px':'auto';nav.style.bottom=v==='top'?'auto':'0'}),'محل نمایش نوار اصلی برنامه'));
const announcements=document.createElement('div');announcements.className='fb-settings-stack';announcements.append(row('اعلان‌های سامانه',select([['on','فعال'],['off','غیرفعال']],ui.announcements||'on',v=>{ui.announcements=v;saveUI()}),'نمایش اطلاعیه‌ها و تغییرات نسخه'));
const privacy=document.createElement('div');privacy.className='fb-guide-list';for(const [t,d] of [['حریم خصوصی','اطلاعات محصولات و تنظیمات در حافظه همین مرورگر نگهداری می‌شوند.'],['داده‌های بازار','قیمت دریافت‌نشده یا تأییدنشده به‌عنوان قیمت زنده معرفی نمی‌شود.'],['پشتیبان‌گیری','برای نگهداری سوابق، خروجی CSV قیمت‌ها را دریافت کنید.']]){const x=document.createElement('div');x.className='fb-guide-item';const b=document.createElement('b');b.textContent=t;const p=document.createElement('p');p.textContent=d;x.append(b,p);privacy.append(x)}
const support=document.createElement('div');support.className='fb-about';support.innerHTML='<b>تماس با پشتیبانی</b><p><a href="mailto:n.razaniemail@gmail.com">n.razaniemail@gmail.com</a></p>';
const about=document.createElement('div');about.className='fb-about';about.innerHTML='<div class="fb-about-brand"><img src="./icons/icon-192.png" alt="نشان فولادکار"><div><b>فولادکار</b><small>STEEL MARKET RADAR</small></div></div><p>سامانه پایش و ارزیابی بازار محصولات زنجیره فولاد ایران و بازارهای بین‌المللی</p><small>نسخه وب · PWA</small>';const aboutStyle=document.createElement('style');aboutStyle.textContent='.fb-about-brand{display:flex;align-items:center;gap:12px;margin-bottom:10px}.fb-about-brand img{width:54px;height:54px;border-radius:13px}.fb-about-brand small{display:block;color:var(--muted);font-size:.65rem;letter-spacing:.08em}';document.head.append(aboutStyle);

/* Namello settings parity: transfer every non-floating, non-widget section into Fooladban */
const profileBox=document.createElement('div');profileBox.className='fb-settings-stack';
const profileInput=document.createElement('input');profileInput.type='text';profileInput.placeholder='نام کاربر جدید';profileInput.className='btn';
const profileList=document.createElement('div');profileList.className='fb-settings-stack';
let profiles=[];try{profiles=JSON.parse(localStorage.getItem('fooladban.profiles.v1')||'[]')}catch{}
function renderProfiles(){profileList.replaceChildren();profiles.forEach((name,i)=>{const r=document.createElement('div');r.className='fb-setting-row';const b=document.createElement('b');b.textContent=name;const del=button('🗑 حذف',()=>{profiles.splice(i,1);localStorage.setItem('fooladban.profiles.v1',JSON.stringify(profiles));renderProfiles()});r.append(b,del);profileList.append(r)})}
profileBox.append(row('نام کاربر',profileInput,'پروفایل‌های محلی این مرورگر؛ بدون سامانه ورود یا احراز هویت'),button('＋ افزودن کاربر',()=>{const v=profileInput.value.trim();if(!v)return toastSetting('نام کاربر را وارد کنید');if(!profiles.includes(v))profiles.push(v);localStorage.setItem('fooladban.profiles.v1',JSON.stringify(profiles));profileInput.value='';renderProfiles()},'primary'),profileList);renderProfiles();
const fontBox=document.createElement('div');fontBox.className='fb-settings-stack';
const fontChoice=select([['Vazirmatn','وزیرمتن (پیش‌فرض)'],['Tahoma','Tahoma'],['Arial','Arial'],['system-ui','فونت دستگاه']],ui.fontFamily||'Vazirmatn',v=>{ui.fontFamily=v;document.body.style.fontFamily=v+',sans-serif';saveUI()});
fontBox.append(row('قلم برنامه',fontChoice,'انتخاب قلم متن در محیط فولادکار'));
if(ui.fontFamily)document.body.style.fontFamily=ui.fontFamily+',sans-serif';
const displayBox=document.createElement('div');displayBox.className='fb-settings-stack';
const displayMode=select([['horizontal','افقی (ردیفی)'],['vertical','عمودی (ستونی)']],ui.layerDisplay||'horizontal',v=>{ui.layerDisplay=v;nav.dataset.display=v;saveUI()});
displayBox.append(row('چیدمان نمایش لایه‌ها',displayMode,'تغییر نمایش نوار ناوبری بین حالت افقی و عمودی'));nav.dataset.display=ui.layerDisplay||'horizontal';
const libraryBox=document.createElement('div');libraryBox.className='fb-settings-stack';
const libraryInfo=document.createElement('p');libraryInfo.className='fb-settings-note';libraryInfo.textContent='فایل‌های خروجی و نسخه‌های پشتیبان را در دستگاه خود نگهداری کنید. داده‌های مرورگر ممکن است با پاک‌سازی حافظه دستگاه حذف شوند.';
const libraryStatus=document.createElement('small');libraryStatus.textContent='در حال بررسی فضای ذخیره‌سازی…';
libraryBox.append(libraryInfo,libraryStatus,button('بررسی فضای ذخیره‌سازی',async()=>{try{const q=await navigator.storage?.estimate?.();libraryStatus.textContent=q?('مصرف: '+Math.round((q.usage||0)/1024/1024)+' مگابایت از '+Math.round((q.quota||0)/1024/1024)+' مگابایت'):'اطلاعات فضای ذخیره‌سازی در این مرورگر در دسترس نیست'}catch{libraryStatus.textContent='امکان بررسی فضای ذخیره‌سازی وجود ندارد'}}));
const announcementBox=document.createElement('div');announcementBox.className='fb-settings-stack';
const announcementToggle=select([['on','فعال'],['off','غیرفعال']],ui.announcements||'on',v=>{ui.announcements=v;saveUI()});
announcementBox.append(row('نمایش اعلان‌های سامانه',announcementToggle,'اطلاعیه‌ها و پیام‌های نسخه‌های جدید'));
const permissionButton=$('notifyBtn');if(permissionButton){permissionButton.classList.add('fb-notification-setting');announcementBox.append(row('مجوز اعلان دستگاه',permissionButton,'فعال‌سازی یا مدیریت اجازه ارسال اعلان در این مرورگر'))}
const marketDataBox=document.createElement('div');marketDataBox.className='fb-settings-stack';
const refreshInterval=select([['5','هر ۵ دقیقه'],['15','هر ۱۵ دقیقه'],['30','هر ۳۰ دقیقه'],['60','هر ساعت']],String(ui.refreshInterval||15),v=>{ui.refreshInterval=Number(v);saveUI()});
const calcBasis=select([['latest','آخرین قیمت معتبر'],['median','میانه مراجع معتبر']],ui.calcBasis||'latest',v=>{ui.calcBasis=v;saveUI()});
marketDataBox.append(row('دوره بررسی خودکار قیمت‌ها',refreshInterval,'تنظیم ترجیح کاربر؛ اجرای واقعی تابع زمان‌بندی Worker است'),row('مبنای نمایش قیمت منتخب',calcBasis,'قیمت‌های غیرقابل‌مقایسه نباید با هم ادغام شوند'),button('بررسی همه مراجع قیمت',()=>$('checkNow')?.click()));
const metricPrefs=[['price','قیمت محصول'],['volume','حجم معاملات (در صورت ارائه مرجع)'],['fx','نرخ ارز مبنا'],['delivery','هزینه و محل تحویل'],['quality','کنترل هم‌خوانی مشخصات محصول']];
const metricBox=document.createElement('div');metricBox.className='fb-settings-stack';
for(const [key,label] of metricPrefs){const check=document.createElement('input');check.type='checkbox';check.checked=ui.marketMetrics?.[key]!==false;check.addEventListener('change',()=>{ui.marketMetrics={...(ui.marketMetrics||{}),[key]:check.checked};saveUI()});metricBox.append(row('پایش '+label,check,'فعال / غیرفعال‌سازی این مؤلفه در تنظیمات کاربر'))}
marketDataBox.append(metricBox);
const securityBox=document.createElement('div');securityBox.className='fb-settings-stack';
const backupBtn=button('⬇ دریافت نسخه پشتیبان تنظیمات',()=>{const payload={app:'Fooladban',version:document.querySelector('meta[name="app-version"]')?.content||'web',exportedAt:new Date().toISOString(),ui:JSON.parse(localStorage.getItem('fooladban.ui.v1')||'{}'),profiles:JSON.parse(localStorage.getItem('fooladban.profiles.v1')||'[]')};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fooladban-backup.json';a.click();URL.revokeObjectURL(a.href)});
const restoreInput=document.createElement('input');restoreInput.type='file';restoreInput.accept='application/json';restoreInput.hidden=true;restoreInput.addEventListener('change',async()=>{const file=restoreInput.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(data.app!=='Fooladban'||!data.ui||typeof data.ui!=='object')throw new Error();localStorage.setItem('fooladban.ui.v1',JSON.stringify(data.ui));if(Array.isArray(data.profiles))localStorage.setItem('fooladban.profiles.v1',JSON.stringify(data.profiles));toastSetting('نسخه پشتیبان بازیابی شد؛ صفحه را تازه‌سازی کنید')}catch{toastSetting('فایل پشتیبان معتبر نیست')}restoreInput.value=''});
securityBox.append(backupBtn,button('⬆ بازیابی نسخه پشتیبان',()=>restoreInput.click()),restoreInput,button('پاک‌سازی تنظیمات ظاهری',()=>{if(confirm('تنظیمات ظاهری به حالت پیش‌فرض برگردد؟')){localStorage.removeItem('fooladban.ui.v1');location.reload()}},'danger'));
const videoGuide=document.createElement('div');videoGuide.className='fb-settings-stack';videoGuide.append(button('مشاهده راهنمای ویدئویی فولادکار',()=>window.open('https://www.youtube.com/results?search_query=آموزش+بازار+فولاد+فولادکار','_blank','noopener')));
const updateBox=document.createElement('div');updateBox.className='fb-settings-stack';const version=document.createElement('small');version.textContent='نسخه وب فولادکار · PWA';updateBox.append(version,button('بررسی / دریافت آخرین نسخه',()=>{if('serviceWorker'in navigator)navigator.serviceWorker.getRegistration().then(r=>r?.update()).finally(()=>location.reload());else location.reload()},'primary'));
const privacyPolicy=document.createElement('div');privacyPolicy.className='fb-guide-list';for(const [t,d] of [['حریم خصوصی','اطلاعات تنظیمات و پروفایل در حافظه محلی مرورگر ذخیره می‌شود.'],['داده‌های بازار','قیمت فاقد زمان دریافت یا مشخصات کافی، قیمت زنده قطعی تلقی نمی‌شود.'],['مجوزها','فولادکار بدون اقدام کاربر به حساب‌های مالی یا کارگزاری دسترسی ندارد.']]){const x=document.createElement('div');x.className='fb-guide-item';const b=document.createElement('b');b.textContent=t;const p=document.createElement('p');p.textContent=d;x.append(b,p);privacyPolicy.append(x)}
const proBox=document.createElement('div');proBox.className='fb-about';proBox.innerHTML='<b>⭐ فولادکار حرفه‌ای</b><p>قابلیت‌های حرفه‌ای در نسخه‌های آتی پس از آماده‌سازی زیرساخت اشتراک فعال خواهند شد.</p>';

settingsLayer.append(card('پروفایل‌های محلی',profileBox,false),card('زبان برنامه',language),card('تراکم و چیدمان',template),card('قلم برنامه',fontBox),card('چیدمان نمایش فهرست لایه‌ها',displayBox),card('Navigation bar',navBar),card('ترتیب لایه‌ها',orderTools),card('اعلان‌ها',announcementBox),card('کتابخانه و فضای ذخیره‌سازی',libraryBox),card('داده‌های بازار و محاسبات',marketDataBox),card('امنیت، پشتیبان‌گیری و بازیابی',securityBox),card('اشتراک فولادکار حرفه‌ای',proBox),card('دفترچه راهنما',guide),card('راهنمای ویدئویی',videoGuide),card('تماس با پشتیبانی',support),card('سیاست حفظ حریم خصوصی',privacyPolicy),card('به‌روزرسانی برنامه',updateBox),card('درباره فولادکار',about),card('تنظیمات پایش و اتصال داده',monitor),card('داده‌ها و خروجی‌ها',data));
function toastSetting(message){const t=$('toast');if(t){t.textContent=message;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),2600)}}
const routeTable=Array.isArray(window.FooladkarRouteTable)?window.FooladkarRouteTable:[];
function routeForId(id){return routeTable.find(route=>route.id===id&&route.primary)||routeTable.find(route=>route.id===id)}
function routeForPath(path){return routeTable.find(route=>route.path===path)||routeTable.find(route=>route.path==='/modules/:moduleKey'&&path.startsWith('/modules/')&&path.split('/').length===3)||null}
function navigateToLayer(id){const route=routeForId(id);if(!route)return;const next='#'+route.path;if(location.hash===next){renderRoute();return}location.hash=next}
function renderRoute(){const path=(location.hash||'').replace(/^#/,'')||'/dashboard';const route=routeForPath(path)||routeForId('dashboard');if(!route)return;const id=route.layer;if(!layers[id])return;Object.entries(layers).forEach(([key,node])=>node.classList.toggle('active',key===id));nav.querySelectorAll('button').forEach(button=>{const current=button.dataset.layerTarget===id;button.classList.toggle('active',current);button.setAttribute('aria-current',current?'page':'false')});try{sessionStorage.setItem('fooladban.activeLayer',id)}catch{}if(id==='smart-modules')void mountSmartModules();window.scrollTo({top:0,behavior:'smooth'});if(id==='analysis'&&window.dispatchEvent)window.dispatchEvent(new Event('resize'));try{window.dispatchEvent(new CustomEvent('fooladban:layer',{detail:{id,path,route}}))}catch{}}
window.addEventListener('hashchange',renderRoute);
nav.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const bs=[...nav.querySelectorAll('button')],i=bs.indexOf(document.activeElement);if(i>=0){bs[(i+(e.key==='ArrowLeft'?1:-1)+bs.length)%bs.length].focus();e.preventDefault()}}});
if(!location.hash)location.hash='#/dashboard';else renderRoute();
window.FooladbanLayers={navigate:navigateToLayer,node:id=>layers[id]||null,get ids(){return Object.keys(layers)},get active(){return nav.querySelector('button.active')?.dataset.layerTarget||'dashboard'}};
})();