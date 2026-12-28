(function(root){'use strict';
/* Refine-style providers for Fooladban. UI code talks to these interfaces only, never to fetch/localStorage:
   authProvider · accessControlProvider · dataProvider · notificationProvider · auditLogProvider.
   Swapping the backend later means replacing this file, nothing else. */
const A=root.FooladbanAccess;
const SESSION='fooladban.session.v1',TOKEN='fooladban.apiToken';
const store=()=>{try{return root.sessionStorage}catch{return null}};
const listeners=new Set();
function emit(){for(const f of listeners)try{f(getSession())}catch{}try{root.dispatchEvent(new CustomEvent('fooladban:auth-changed'))}catch{}}
function getSession(){try{const s=JSON.parse(store()?.getItem(SESSION)||'null');if(s&&s.user&&(!s.expires_at||s.expires_at>Date.now()))return s}catch{}return null}
function setSession(s){try{store()?.setItem(SESSION,JSON.stringify({user:s.user,permissions:s.permissions,expires_at:s.expires_at}));store()?.setItem(TOKEN,s.token)}catch{}emit()}
function clearSession(){try{store()?.removeItem(SESSION);store()?.removeItem(TOKEN)}catch{}emit()}
const role=()=>getSession()?.user?.role||'local';
const apiReady=()=>!!root.FooladbanApp?.apiBase?.();
const api=(path,opt)=>{if(!root.FooladbanApp?.apiFetch)return Promise.reject(Error('API در دسترس نیست'));return root.FooladbanApp.apiFetch(path,opt)};
const ERR={invalid_credentials:'نام کاربری یا گذرواژه نادرست است.',email_not_configured:'ارسال ایمیل تنظیم نشده است؛ مدیر سامانه باید سرویس ایمیل را پیکربندی کند.',email_delivery_failed:'ارسال دعوت‌نامه انجام نشد؛ تنظیمات سرویس ایمیل را بررسی کنید.',valid_email_required:'نشانی ایمیل معتبر وارد کنید.',invitation_expired_or_invalid:'پیوند دعوت منقضی یا نامعتبر است؛ از مسئول برنامه درخواست پیوند جدید کنید.',password_change_required:'برای ادامه استفاده از سامانه، ابتدا گذرواژه اولیه خود را تغییر دهید.',account_locked:'حساب به‌دلیل تلاش ناموفق چندباره موقتاً قفل شد؛ ۱۵ دقیقه بعد دوباره تلاش کنید.',username_taken:'این نام کاربری قبلاً ثبت شده است.',invalid_username:'نام کاربری باید ۳ تا ۳۲ نویسهٔ انگلیسی کوچک، رقم، نقطه، خط تیره یا زیرخط باشد.',password_too_short:'گذرواژه دست‌کم ۱۰ نویسه باشد.',password_too_long:'گذرواژه بیش از حد بلند است.',password_needs_letter_and_digit:'گذرواژه باید هم حرف و هم رقم داشته باشد.',invalid_role:'نقش نامعتبر است.',last_admin:'آخرین مدیر فعال را نمی‌توان حذف، غیرفعال یا تنزل داد.',cannot_delete_self:'حساب خودتان را نمی‌توانید حذف کنید.',cannot_disable_self:'حساب خودتان را نمی‌توانید غیرفعال کنید.',forbidden:'دسترسی شما برای این کار کافی نیست.',unauthorized:'ابتدا وارد شوید.',already_bootstrapped:'مدیر اول قبلاً ساخته شده است؛ وارد شوید.',auth_not_configured:'احراز هویت در سرور تنظیم نشده است (SESSION_SECRET).',not_found:'یافت نشد.'};
const explain=e=>ERR[e?.message]||e?.message||'خطای ناشناخته';

const authProvider={
 async login({username,password}){
  if(!apiReady())throw Error('ابتدا آدرس API مرکزی را در تنظیمات وارد کنید.');
  const r=await api('/auth/login',{method:'POST',body:JSON.stringify({username,password})}).catch(e=>{throw Error(explain(e))});
  setSession(r);return r;
 },
 async logout(){try{if(getSession()&&apiReady())await api('/auth/logout',{method:'POST'})}catch{}clearSession()},
 async check(){const s=getSession();if(!s)return{authenticated:false};if(!apiReady())return{authenticated:true,stale:true};try{const r=await api('/auth/me');setSession({...r,token:store()?.getItem(TOKEN),expires_at:s.expires_at});return{authenticated:true}}catch(e){if(/unauthorized|HTTP 401/i.test(e.message)){clearSession();return{authenticated:false,logout:true}}return{authenticated:true,stale:true}}},
 getIdentity(){return getSession()?.user||null},
 getPermissions(){return getSession()?.permissions||null},
 onError(err){if(/unauthorized|HTTP 401/i.test(err?.message||'')){clearSession();return{logout:true}}return{}},
 async changePassword({current,password}){const r=await api('/auth/password',{method:'POST',body:JSON.stringify({current,password})}).catch(e=>{throw Error(explain(e))});const s=getSession();if(s)setSession({...s,user:{...s.user,must_change:false},token:r.token,expires_at:r.expires_at});return r},
 async activate({token,password}){const r=await api('/auth/activate',{method:'POST',body:JSON.stringify({token,password})}).catch(e=>{throw Error(explain(e))});setSession(r);return r},
 async bootstrap({token,username,password,display_name}){
  // Uses the legacy API token once to create the first admin; the token is not kept.
  const base=root.FooladbanApp?.apiBase?.();if(!base)throw Error('ابتدا آدرس API مرکزی را در تنظیمات وارد کنید.');
  const res=await fetch(base+'/auth/bootstrap',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({username,password,display_name}),cache:'no-store'});
  const j=await res.json().catch(()=>({}));if(!res.ok)throw Error(explain({message:j.error||'HTTP '+res.status}));return j;
 }
};
const accessControlProvider={can({resource,action}){const ok=A.can(role(),resource,action);return{can:ok,reason:ok?undefined:'دسترسی کافی نیست'}}};
const RESOURCE_PATH={users:'/users',audit:'/audit'};
const dataProvider={
 async getList({resource,pagination={current:1,pageSize:20},sorters=[],filters=[]}){
  const p=new URLSearchParams({page:String(pagination.current||1),pageSize:String(pagination.pageSize||20)});
  if(sorters[0]){p.set('sort',sorters[0].field);p.set('order',sorters[0].order==='asc'?'asc':'desc')}
  for(const f of filters)if(f.value!==undefined&&f.value!==''&&f.value!==null)p.set(f.field,String(f.value));
  const r=await api(RESOURCE_PATH[resource]+'?'+p).catch(e=>{authProvider.onError(e);throw Error(explain(e))});
  return{data:r.data||[],total:r.total||0};
 },
 async getOne({resource,id}){const r=await api(RESOURCE_PATH[resource]+'/'+encodeURIComponent(id)).catch(e=>{throw Error(explain(e))});return{data:r.data}},
 async create({resource,variables}){return api(RESOURCE_PATH[resource],{method:'POST',body:JSON.stringify(variables)}).catch(e=>{throw Error(explain(e))})},
 async update({resource,id,variables}){return api(RESOURCE_PATH[resource]+'/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(variables)}).catch(e=>{throw Error(explain(e))})},
 async deleteOne({resource,id}){return api(RESOURCE_PATH[resource]+'/'+encodeURIComponent(id),{method:'DELETE'}).catch(e=>{throw Error(explain(e))})},
 async custom({url,method='POST',payload}){return api(url,{method,body:payload?JSON.stringify(payload):undefined}).catch(e=>{throw Error(explain(e))})}
};
const notificationProvider={open({type='success',message}){const t=root.document?.getElementById('toast');if(!t)return;t.textContent=(type==='error'?'⚠ ':'')+message;t.classList.remove('hidden');clearTimeout(notificationProvider._t);notificationProvider._t=setTimeout(()=>t.classList.add('hidden'),3200)}};
const auditLogProvider={get:params=>dataProvider.getList({resource:'audit',...params})};
root.FooladbanProviders={authProvider,accessControlProvider,dataProvider,notificationProvider,auditLogProvider,session:{get:getSession,set:setSession,clear:clearSession,onChange:f=>{listeners.add(f);return()=>listeners.delete(f)}},role,apiReady,explain};
})(typeof globalThis!=='undefined'?globalThis:this);
