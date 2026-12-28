(function(root){'use strict';
/* ProLayout-style chrome: grouped collapsible side menu, breadcrumb, account menu in the header, and
   role-based visibility (Refine: <CanAccess/>). Existing layer navigation keeps working (it is the mobile nav). */
const doc=root.document,UI=root.FooladbanUI,A=root.FooladbanAccess,P=root.FooladbanProviders,h=UI.h;
if(!doc||doc.getElementById('fbSider'))return;
const LS=(k,v)=>{try{if(v===undefined)return root.localStorage.getItem(k);root.localStorage.setItem(k,v)}catch{}return null};
const css=`
#fbSider{position:fixed;inset-block:0;inset-inline-start:0;width:236px;z-index:7;background:linear-gradient(180deg,var(--panel),var(--bg));border-inline-end:1px solid var(--line);display:none;flex-direction:column;transition:width .18s}
#fbSider .brand{display:flex;align-items:center;gap:10px;padding:14px 14px 10px;font-weight:800;white-space:nowrap;overflow:hidden}#fbSider .brand img{width:34px;height:34px;border-radius:9px}
#fbSider nav{flex:1;overflow:auto;padding:4px 8px}#fbSider .grp{font-size:.66rem;color:var(--muted);padding:12px 10px 4px;letter-spacing:.02em;white-space:nowrap;overflow:hidden}
#fbSider button.item{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:10px 11px;margin:2px 0;border-radius:10px;cursor:pointer;color:var(--muted);font-size:.86rem;white-space:nowrap;overflow:hidden}
#fbSider button.item:hover{background:#ffffff0a;color:var(--text)}#fbSider button.item[aria-current=page]{background:#d9b66c1c;color:var(--gold);font-weight:800;box-shadow:inset -3px 0 var(--gold)}
#fbSider button.item:focus-visible,#fbSider .foot button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
#fbSider .ico{width:22px;text-align:center;flex:none}#fbSider .foot{padding:8px;border-top:1px solid var(--line);display:grid;gap:6px}#fbSider .foot button{all:unset;cursor:pointer;padding:8px 10px;border-radius:9px;color:var(--muted);font-size:.78rem;text-align:center;border:1px solid var(--line)}
body.fb-sider-collapsed #fbSider{width:64px}body.fb-sider-collapsed #fbSider .lbl,body.fb-sider-collapsed #fbSider .grp,body.fb-sider-collapsed #fbSider .brand span{display:none}
@media(min-width:1100px){body.fb-has-sider #fbSider{display:flex}body.fb-has-sider{padding-inline-start:236px}body.fb-has-sider.fb-sider-collapsed{padding-inline-start:64px}body.fb-has-sider #fbLayerNav{display:none}}
#fbBreadcrumb{margin:12px 0 0}@media(max-width:1099px){#fbBreadcrumb{display:none}}
#fbUserBtn{border:1px solid var(--line);background:var(--panel2);color:var(--text);border-radius:10px;padding:6px 11px;font-size:.8rem;display:inline-flex;gap:6px;align-items:center;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#fbUserBtn:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
body[data-can-products-edit="0"] #products [data-edit],body[data-can-products-edit="0"] #products [data-delete],body[data-can-products-edit="0"] #products [data-move-up],body[data-can-products-edit="0"] #products [data-move-down]{display:none!important}
`;
doc.head.append(h('style',null,css));
const can=(r,a)=>P.accessControlProvider.can({resource:r,action:a}).can;
const sider=h('aside',{id:'fbSider','aria-label':'منوی اصلی'}),menu=h('nav',{'aria-label':'منو'});
const bc=h('div',{id:'fbBreadcrumb'});
const shell=doc.getElementById('fooladbanLayerShell');if(shell)shell.before(bc);
let collapsed=LS('fbk.sider')==='1',mode=LS('fbk.chrome')||'sider';
function active(){return root.FooladbanLayers?.active||'dashboard'}
function go(layer){root.FooladbanLayers?.activate(layer)}
function renderMenu(){
 menu.replaceChildren();const cur=active();
 for(const g of A.MENU){const items=g.items.filter(i=>can(i.resource,i.action));if(!items.length)continue;menu.append(h('div',{class:'grp',text:g.group}));
  for(const i of items)menu.append(h('button',{type:'button',class:'item','aria-current':i.layer===cur?'page':'false',title:i.label,dataset:{menuTarget:i.layer},onclick:()=>go(i.layer)},h('span',{class:'ico','aria-hidden':'true',text:i.icon}),h('span',{class:'lbl',text:i.label})))}
 const adminBtn=doc.querySelector('#fbLayerNav [data-layer-target="admin"]');if(adminBtn)adminBtn.hidden=!can('users','list');
}
function renderBreadcrumb(){const cur=active();for(const g of A.MENU){const i=g.items.find(x=>x.layer===cur);if(i){bc.replaceChildren(UI.breadcrumb(['فولادکار',g.group,i.label]));return}}bc.replaceChildren()}
function applyAccess(){
 const r=P.role();doc.documentElement.dataset.role=r;doc.body.dataset.canProductsEdit=can('products','edit')?'1':'0';
 for(const [id,res,act] of [['addPanel','products','create'],['mcAddSourcePanel','sources','create'],['mcSourceRegistry','sources','edit']]){const n=doc.getElementById(id);if(n)n.hidden=!can(res,act)}
 renderMenu();renderBreadcrumb();renderUser();
 if(!can(...({admin:['users','list']}[active()]||['dashboard','view'])))go('dashboard');
}
const logo=doc.querySelector('link[rel="icon"]')?.href||'./icons/icon-192.png';
const collapse=h('button',{type:'button','aria-label':'جمع/باز کردن منو',onclick:()=>{collapsed=!collapsed;LS('fbk.sider',collapsed?'1':'0');sync()}},'⇔ جمع‌کردن منو');
const toTop=h('button',{type:'button',onclick:()=>{mode='top';LS('fbk.chrome','top');sync()}},'منوی بالا');
function sync(){doc.body.classList.toggle('fb-has-sider',mode==='sider');doc.body.classList.toggle('fb-sider-collapsed',collapsed)}
sider.append(h('div',{class:'brand'},h('img',{src:logo,alt:'',width:34,height:34}),h('span',{text:'فولادکار'})),menu,h('div',{class:'foot'},collapse,toTop));doc.body.append(sider);sync();
/* settings: layout choice (so the side menu can always be switched back on) */
function mountChromeSetting(){const st=root.FooladbanLayers?.node('settings');if(!st||st.querySelector('#fbChromeCard'))return;const sel=h('select',{class:'fbk-in',id:'fbChromeSel','aria-label':'چیدمان منو',onchange:e=>{mode=e.target.value;LS('fbk.chrome',mode);sync()}},[['sider','منوی کناری (نمایشگر بزرگ)'],['top','نوار بالا']].map(([v,l])=>h('option',{value:v,text:l,selected:v===mode})));
 st.append(h('details',{class:'fb-settings-card',id:'fbChromeCard'},h('summary',{text:'چیدمان منوی برنامه'}),h('div',{class:'fb-settings-body'},h('div',{class:'fb-setting-row'},h('div',{class:'fb-setting-copy'},h('b',{text:'نوع منو'}),h('small',{text:'در نمایشگر بزرگ‌تر از ۱۱۰۰ پیکسل، منوی کناری گروه‌بندی‌شده نمایش داده می‌شود.'})),sel))))}
/* account chip + dialogs */
const userBtn=h('button',{type:'button',id:'fbUserBtn','aria-haspopup':'dialog'});
const topMain=doc.querySelector('.fb-top-main');if(topMain)topMain.append(userBtn);
function renderUser(){const u=P.authProvider.getIdentity();userBtn.replaceChildren(h('span',{'aria-hidden':'true',text:'👤'}),h('span',{text:u?(u.display_name||u.username):'ورود'}));userBtn.title=u?('نقش: '+(A.ROLES[u.role]?.label||u.role)):'ورود به حساب سامانه'}
function loginForm(){
 const box=h('div');
 UI.proForm.open({title:'ورود به فولادکار',intro:P.apiReady()?'با حساب سامانه وارد شوید. دسترسی هر کاربر بر اساس نقش او در سرور کنترل می‌شود.':'ابتدا آدرس API مرکزی را در تنظیمات وارد کنید؛ بدون سرور، برنامه در حالت محلی و تک‌کاربره کار می‌کند.',submitText:'ورود',
  fields:[{name:'username',label:'نام کاربری یا نام کارشناس',required:true},{name:'password',label:'گذرواژه',type:'password',required:true}],
  onSubmit:async v=>{const result=await P.authProvider.login({username:v.username,password:v.password});if(result.user?.must_change){await UI.proForm.open({title:'تعیین گذرواژه شخصی',intro:'گذرواژه اولیه است؛ پیش از ادامه یک گذرواژه قوی و شخصی تعیین کنید.',submitText:'ثبت گذرواژه جدید',fields:[{name:'password',label:'گذرواژه جدید',type:'password',required:true,min:10,meter:true},{name:'again',label:'تکرار گذرواژه',type:'password',required:true,rule:(x,v)=>x!==v.password?'گذرواژه‌ها یکسان نیستند.':''}],onSubmit:async x=>P.authProvider.changePassword({current:v.password,password:x.password})})}P.notificationProvider.open({message:'خوش آمدید'});root.FooladbanApp?.refreshFromServer?.();const target=sessionStorage.getItem('fooladban.returnTo');if(target){sessionStorage.removeItem('fooladban.returnTo');location.href=target}}});
}
async function accountDialog(){
 const u=P.authProvider.getIdentity();if(!u)return loginForm();
 const bg=h('div',{class:'fbk-drawer-bg',onclick:e=>{if(e.target===bg)close()}}),close=()=>{bg.remove();doc.removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')close()};
 const pw=h('button',{type:'button',class:'fbk-btn',text:'تغییر گذرواژه',onclick:()=>{close();UI.proForm.open({title:'تغییر گذرواژه',submitText:'ثبت گذرواژهٔ جدید',intro:'پس از تغییر، نشست‌های دیگر شما بسته می‌شوند.',fields:[{name:'current',label:'گذرواژهٔ فعلی',type:'password',required:true},{name:'password',label:'گذرواژهٔ جدید',type:'password',required:true,min:10,meter:true,help:'دست‌کم ۱۰ نویسه، شامل حرف و رقم.'},{name:'again',label:'تکرار گذرواژهٔ جدید',type:'password',required:true,rule:(x,v)=>x!==v.password?'با گذرواژهٔ جدید یکسان نیست.':''}],onSubmit:async v=>{await P.authProvider.changePassword({current:v.current,password:v.password});P.notificationProvider.open({message:'گذرواژه تغییر کرد'})}})}});
 const out=h('button',{type:'button',class:'fbk-btn danger',text:'خروج',onclick:async()=>{close();await P.authProvider.logout();P.notificationProvider.open({message:'خارج شدید'})}});
 bg.append(h('aside',{class:'fbk-drawer',role:'dialog','aria-modal':'true','aria-label':'حساب کاربری'},h('header',null,h('h2',{text:'حساب کاربری'}),h('button',{type:'button',class:'fbk-btn',text:'✕','aria-label':'بستن',onclick:close})),h('div',{class:'body',style:{display:'grid',gap:'14px'}},UI.descriptions([['نام کاربری',u.username],['نام نمایشی',u.display_name],['نقش',A.ROLES[u.role]?.label||u.role],['آخرین ورود',UI.fmtDate(u.last_login_at)]]),h('p',{text:A.ROLES[u.role]?.desc||'',style:{fontSize:'.78rem',color:'var(--muted)',margin:0}}),h('div',{style:{display:'flex',gap:'8px'}},pw,out))));
 doc.body.append(bg);doc.addEventListener('keydown',esc);out.focus();
}
userBtn.addEventListener('click',accountDialog);
root.addEventListener('fooladban:auth-changed',applyAccess);
root.addEventListener('fooladban:layer',()=>{renderMenu();renderBreadcrumb()});
mountChromeSetting();applyAccess();
P.authProvider.check().then(r=>{if(r.logout)P.notificationProvider.open({type:'error',message:'نشست شما پایان یافت؛ دوباره وارد شوید.'})});
const params=new URLSearchParams(location.search),activationToken=params.get('activate');
function activateInvite(token){UI.proForm.open({title:'فعال‌سازی حساب فولادکار',intro:'برای تکمیل عضویت، گذرواژه شخصی و قوی خود را تعیین کنید. پیوند دعوت فقط یک‌بار قابل استفاده است.',submitText:'فعال‌سازی و ورود',fields:[{name:'password',label:'گذرواژه جدید',type:'password',required:true,min:10,meter:true},{name:'again',label:'تکرار گذرواژه',type:'password',required:true,rule:(x,v)=>x!==v.password?'گذرواژه‌ها یکسان نیستند.':''}],onSubmit:async v=>{await P.authProvider.activate({token,password:v.password});history.replaceState({},'',location.pathname);P.notificationProvider.open({message:'حساب فعال شد؛ خوش آمدید.'});root.FooladbanApp?.refreshFromServer?.()}})}
root.FooladbanLayout={applyAccess,loginForm,accountDialog};
if(activationToken)setTimeout(()=>activateInvite(activationToken),450);else if(params.has('openLogin'))setTimeout(loginForm,450);else if(params.has('openAccount'))setTimeout(accountDialog,450);
})(typeof globalThis!=='undefined'?globalThis:this);
