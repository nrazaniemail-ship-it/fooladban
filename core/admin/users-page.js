(function(root){'use strict';
/* "کاربران و دسترسی" layer: users CRUD (ProTable + ProForm over dataProvider), role matrix, audit log.
   Pattern: Refine resource pages (list/create/edit/delete with access control) rendered with the Ant-Design-Pro kit. */
const doc=root.document,UI=root.FooladbanUI,A=root.FooladbanAccess,P=root.FooladbanProviders,h=UI.h,fa=UI.fa;
const host=root.FooladbanLayers?.node('admin');if(!host||host.querySelector('#fbUsersPage'))return;
const can=(r,a)=>P.accessControlProvider.can({resource:r,action:a}).can;
const ROLE_COLOR={admin:'red',analyst:'blue',trader:'gold',viewer:''};
const ACTION_LABEL={login:'ورود',login_failed:'ورود ناموفق',login_locked:'ورود به حساب قفل‌شده',logout:'خروج',bootstrap:'ساخت مدیر اول',user_create:'ساخت کاربر',user_update:'ویرایش کاربر',user_delete:'حذف کاربر',user_invite:'ارسال دعوت‌نامه',user_invite_failed:'خطای ارسال دعوت‌نامه',account_activated:'فعال‌سازی حساب',password_reset:'بازنشانی گذرواژه',password_change:'تغییر گذرواژه',source_save:'ثبت مرجع قیمت',source_disable:'غیرفعال‌سازی مرجع'};
const RES_LABEL={dashboard:'داشبورد',products:'محصولات',sources:'مراجع قیمت',market:'داده‌های بازار',analysis:'تحلیل بازار',assistant:'دستیار معامله',settings:'تنظیمات',users:'کاربران',audit:'گزارش فعالیت',export:'خروجی'};
const ACT_LABEL={list:'فهرست',view:'مشاهده',create:'ایجاد',edit:'ویرایش',delete:'حذف',check:'بررسی قیمت',run:'اجرا',reset_password:'بازنشانی رمز'};
const root_=h('div',{id:'fbUsersPage'});host.append(root_);
const toast=(message,type)=>P.notificationProvider.open({message,type});
let tab=(()=>{try{return root.sessionStorage.getItem('fbk.adminTab')||'users'}catch{return'users'}})(),usersTable=null;

function gate(){
 root_.replaceChildren();
 const apiOk=P.apiReady(),u=P.authProvider.getIdentity();
 if(!apiOk){root_.append(h('div',{class:'fbk-card'},h('h3',{text:'API مرکزی تنظیم نشده است'}),h('p',{text:'مدیریت کاربران روی سرور (Cloudflare Worker + D1) انجام می‌شود. آدرس API را در «تنظیمات ← پایش و API» وارد کنید. تا آن زمان برنامه در حالت محلی و تک‌کاربره کار می‌کند.',style:{fontSize:'.82rem',color:'var(--muted)',lineHeight:'1.9'}})));return false}
 if(!u){
  const box=h('div',{class:'fbk-card',style:{display:'grid',gap:'12px'}},h('h3',{text:'ورود لازم است'}),h('p',{text:'برای مدیریت کاربران با حساب مدیر وارد شوید.',style:{fontSize:'.82rem',color:'var(--muted)',margin:0}}),h('div',{style:{display:'flex',gap:'8px',flexWrap:'wrap'}},h('button',{type:'button',class:'fbk-btn primary',text:'ورود',onclick:()=>root.FooladbanLayout?.loginForm()}),h('button',{type:'button',class:'fbk-btn',text:'ساخت مدیر اول (با توکن API)',onclick:bootstrapForm})));
  root_.append(box);return false}
 if(!can('users','list')){root_.append(h('div',{class:'fbk-card'},h('h3',{text:'دسترسی ندارید'}),h('p',{text:'نقش شما اجازهٔ مدیریت کاربران را ندارد.',style:{fontSize:'.82rem',color:'var(--muted)'}})));return false}
 return true;
}
function bootstrapForm(){
 UI.proForm.open({title:'ساخت مدیر اول',submitText:'ساخت مدیر',intro:'فقط یک بار و فقط وقتی هنوز هیچ کاربری ساخته نشده است. توکن API (همان مقدار Secret سرور) فقط برای همین درخواست استفاده می‌شود و ذخیره نمی‌شود.',
  fields:[{group:'احراز',name:'token',label:'توکن API سرور',type:'password',required:true},{group:'حساب مدیر',name:'username',label:'نام کاربری',required:true,ltr:true,pattern:/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/,patternMsg:'۳ تا ۳۲ نویسهٔ انگلیسی، رقم، نقطه، خط تیره یا زیرخط.'},{group:'حساب مدیر',name:'display_name',label:'نام نمایشی'},{group:'حساب مدیر',name:'password',label:'گذرواژه',type:'password',required:true,min:10,meter:true,help:'دست‌کم ۱۰ نویسه، شامل حرف و رقم.'}],
  onSubmit:async v=>{await P.authProvider.bootstrap({token:v.token,username:v.username,password:v.password,display_name:v.display_name});toast('مدیر اول ساخته شد؛ اکنون وارد شوید.');root.FooladbanLayout?.loginForm()}});
}
function userFields(editing){
 return[
  {group:'حساب',name:'username',label:'نام کاربری',required:!editing,ltr:true,disabledOnEdit:true,pattern:/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/,patternMsg:'۳ تا ۳۲ نویسهٔ انگلیسی، رقم، نقطه، خط تیره یا زیرخط.'},
  {group:'حساب',name:'display_name',label:'نام نمایشی'},
  {group:'حساب',name:'email',label:'ایمیل',type:'email'},
  ...(editing?[]:[{group:'حساب',name:'invite',label:'ارسال پیوند فعال‌سازی به ایمیل کاربر',type:'switch',default:true}]),
  {group:'نقش و وضعیت',name:'role',label:'نقش',type:'select',options:(editing?[['admin',A.ROLES.admin],['expert',A.ROLES.expert]]:[['expert',A.ROLES.expert]]).map(([k,v])=>[k,v.label+' — '+v.desc]),default:'expert'},
  {group:'نقش و وضعیت',name:'active',label:'حساب فعال است',type:'switch'}
 ];
}
async function openUserForm(row){
 const editing=!!row;
 const ok=await UI.proForm.open({title:editing?'ویرایش «'+row.username+'»':'کاربر جدید',submitText:editing?'ذخیره تغییرات':'ساخت کاربر',fields:userFields(editing),initial:row,
  onSubmit:async v=>{if(editing){await P.dataProvider.update({resource:'users',id:row.id,variables:{display_name:v.display_name,email:v.email,role:v.role,active:v.active}})}else{const created=await P.dataProvider.create({resource:'users',variables:{...v,username:v.username.toLowerCase(),invite:!!v.invite}});if(v.invite&&created?.id){try{await P.dataProvider.custom({url:'/users/'+encodeURIComponent(created.id)+'/invite',payload:{}})}catch(e){toast('حساب ساخته شد، اما دعوت‌نامه ارسال نشد: '+e.message,'error')}}}}});
 if(ok){toast(editing?'کاربر ویرایش شد':'کاربر ساخته شد');usersTable?.reload()}
}
function resetPassword(row){
 UI.proForm.open({title:'بازنشانی گذرواژهٔ «'+row.username+'»',submitText:'بازنشانی',intro:'همهٔ نشست‌های این کاربر بسته می‌شود و او باید در ورود بعدی گذرواژه را عوض کند.',fields:[{name:'password',label:'گذرواژهٔ موقت',type:'password',required:true,min:10,meter:true}],
  onSubmit:async v=>{await P.dataProvider.custom({url:'/users/'+encodeURIComponent(row.id)+'/password',payload:{password:v.password}})}}).then(ok=>{if(ok)toast('گذرواژه بازنشانی شد')});
}
async function removeUsers(rows){
 const me=P.authProvider.getIdentity()?.id,list=rows.filter(r=>r.id!==me);if(!list.length){toast('حساب خودتان را نمی‌توانید حذف کنید','error');return}
 if(!await UI.confirmDialog({title:'حذف کاربر',message:list.length===1?`کاربر «${list[0].username}» برای همیشه حذف شود؟`:`${fa(list.length)} کاربر برای همیشه حذف شوند؟`,danger:true,okText:'حذف'}))return;
 let fail=0;for(const r of list){try{await P.dataProvider.deleteOne({resource:'users',id:r.id})}catch(e){fail++;toast(r.username+': '+e.message,'error')}}
 if(fail<list.length)toast(fa(list.length-fail)+' کاربر حذف شد');usersTable?.reload();
}
async function setActive(rows,active){
 const me=P.authProvider.getIdentity()?.id;let n=0;for(const r of rows){if(!active&&r.id===me){toast('حساب خودتان را نمی‌توانید غیرفعال کنید','error');continue}try{await P.dataProvider.update({resource:'users',id:r.id,variables:{active}});n++}catch(e){toast(r.username+': '+e.message,'error')}}
 if(n)toast(fa(n)+(active?' کاربر فعال شد':' کاربر غیرفعال شد'));usersTable?.reload();
}
function usersView(){
 const me=P.authProvider.getIdentity()?.id;
 usersTable=UI.proTable({title:'فهرست کاربران',storageKey:'users',pageSize:10,selection:true,defaultSort:{key:'created_at',order:'desc'},exportName:'fooladban-users',
  search:[{key:'q',label:'نام کاربری، نام یا ایمیل',placeholder:'جست‌وجو…'},{key:'role',label:'نقش',type:'select',options:Object.entries(A.ROLES).map(([k,v])=>[k,v.label])},{key:'active',label:'وضعیت',type:'select',options:[['1','فعال'],['0','غیرفعال']]}],
  request:({current,pageSize,sorter,filters})=>P.dataProvider.getList({resource:'users',pagination:{current,pageSize},sorters:sorter?[{field:sorter.key,order:sorter.order}]:[],filters:Object.entries(filters).map(([field,value])=>({field,value}))}),
  toolbar:[can('users','create')?h('button',{type:'button',class:'fbk-btn primary',text:'＋ کاربر جدید',onclick:()=>openUserForm()}):null],
  columns:[
   {key:'username',title:'نام کاربری',sortable:true,render:r=>h('span',{dir:'ltr',text:r.username}),exportValue:r=>r.username},
   {key:'display_name',title:'نام نمایشی',sortable:true},
   {key:'email',title:'ایمیل',render:r=>h('span',{dir:'ltr',text:r.email||'—'})},
   {key:'role',title:'نقش',sortable:true,render:r=>UI.tag(A.ROLES[r.role]?.label||r.role,ROLE_COLOR[r.role]),exportValue:r=>A.ROLES[r.role]?.label||r.role},
   {key:'active',title:'وضعیت',render:r=>h('button',{type:'button',class:'fbk-btn',role:'switch','aria-checked':String(r.active),'aria-label':'فعال بودن '+r.username,disabled:!can('users','edit')||r.id===me,text:r.active?'● فعال':'○ غیرفعال',onclick:()=>setActive([r],!r.active)}),exportValue:r=>r.active?'فعال':'غیرفعال'},
   {key:'last_login_at',title:'آخرین ورود',sortable:true,render:r=>UI.fmtDate(r.last_login_at),exportValue:r=>r.last_login_at?new Date(r.last_login_at).toISOString():''},
   {key:'created_at',title:'ساخته‌شده',sortable:true,hidden:true,render:r=>UI.fmtDate(r.created_at)},
   {key:'actions',title:'اقدام',render:r=>h('div',{style:{display:'flex',gap:'6px',flexWrap:'wrap'}},can('users','edit')?h('button',{type:'button',class:'fbk-btn',text:'ویرایش',onclick:()=>openUserForm(r)}):null,can('users','reset_password')?h('button',{type:'button',class:'fbk-btn',text:'رمز',title:'بازنشانی گذرواژه',onclick:()=>resetPassword(r)}):null,can('users','create')&&!r.active&&r.email?h('button',{type:'button',class:'fbk-btn',text:'ارسال دعوت‌نامه',onclick:async()=>{try{await P.dataProvider.custom({url:'/users/'+encodeURIComponent(r.id)+'/invite',payload:{}});toast('پیوند فعال‌سازی به '+r.email+' ارسال شد')}catch(e){toast(e.message,'error')}}}):null,can('users','delete')&&r.id!==me?h('button',{type:'button',class:'fbk-btn danger',text:'حذف',onclick:()=>removeUsers([r])}):null),exportValue:()=>''}
  ],
  bulkActions:[can('users','edit')?{label:'فعال‌سازی',onClick:rows=>setActive(rows,true)}:null,can('users','edit')?{label:'غیرفعال‌سازی',onClick:rows=>setActive(rows,false)}:null,can('users','delete')?{label:'حذف',danger:true,onClick:removeUsers}:null].filter(Boolean)
 });
 return usersTable.el;
}
function rolesView(){
 const roles=['admin','expert'],wrap=h('div',{style:{display:'grid',gap:'12px'}});
 wrap.append(h('div',{class:'fbk-row c4'},roles.map(r=>h('div',{class:'fbk-card'},h('h3',null,h('span',{text:A.ROLES[r].label}),UI.tag(r,ROLE_COLOR[r])),h('p',{text:A.ROLES[r].desc,style:{fontSize:'.76rem',color:'var(--muted)',margin:0,lineHeight:'1.8'}})))));
 const tbl=h('table',{class:'fbk-pt'},h('thead',null,h('tr',null,h('th',{scope:'col',text:'منبع'}),roles.map(r=>h('th',{scope:'col',text:A.ROLES[r].label})))),h('tbody',null,A.RESOURCES.map(res=>h('tr',null,h('th',{scope:'row',text:RES_LABEL[res]||res}),roles.map(r=>{const acts=Object.keys(ACT_LABEL).filter(a=>A.can(r,res,a));return h('td',null,acts.length?h('div',{style:{display:'flex',gap:'4px',flexWrap:'wrap'}},acts.map(a=>UI.tag(ACT_LABEL[a],'green'))):h('span',{text:'—',style:{color:'var(--muted)'}}))})))));
 wrap.append(h('div',{class:'fbk-card'},h('h3',{text:'ماتریس دسترسی'}),h('div',{class:'fbk-pt-scroll',tabindex:'0',role:'region','aria-label':'ماتریس دسترسی'},tbl),h('p',{text:'دسترسی‌ها در سرور اعمال می‌شود؛ پنهان‌شدن دکمه‌ها در رابط فقط برای راحتی کاربر است.',style:{fontSize:'.72rem',color:'var(--muted)',marginBottom:0}})));
 return wrap;
}
function auditView(){
 if(!can('audit','list'))return h('div',{class:'fbk-empty',text:'دسترسی به گزارش فعالیت ندارید.'});
 const t=UI.proTable({title:'گزارش فعالیت',storageKey:'audit',pageSize:20,exportName:'fooladban-audit',
  search:[{key:'q',label:'هدف یا جزئیات'},{key:'actor',label:'کاربر'},{key:'action',label:'رویداد',type:'select',options:Object.entries(ACTION_LABEL)}],
  request:({current,pageSize,filters})=>P.auditLogProvider.get({pagination:{current,pageSize},filters:Object.entries(filters).map(([field,value])=>({field,value}))}),
  columns:[
   {key:'at',title:'زمان',render:r=>UI.fmtDate(r.at),exportValue:r=>new Date(r.at).toISOString()},
   {key:'actor',title:'کاربر',render:r=>h('span',{dir:'ltr',text:r.actor})},
   {key:'actor_role',title:'نقش',render:r=>r.actor_role?UI.tag(A.ROLES[r.actor_role]?.label||r.actor_role,ROLE_COLOR[r.actor_role]):'—',exportValue:r=>r.actor_role},
   {key:'action',title:'رویداد',render:r=>UI.tag(ACTION_LABEL[r.action]||r.action,/failed|locked|delete/.test(r.action)?'red':/login|logout/.test(r.action)?'':'gold'),exportValue:r=>ACTION_LABEL[r.action]||r.action},
   {key:'target',title:'هدف',render:r=>h('span',{dir:'ltr',text:r.target||'—'})},
   {key:'detail',title:'جزئیات',hidden:true,render:r=>h('span',{dir:'ltr',text:r.detail&&r.detail!=='{}'?r.detail:'—'})}
  ]});
 return t.el;
}
function render(){
 if(!gate())return;
 const body=h('div'),seg=UI.segmented([['users','کاربران'],['roles','نقش‌ها و دسترسی'],['audit','گزارش فعالیت']].filter(([v])=>v!=='audit'||can('audit','list')),tab,v=>{tab=v;try{root.sessionStorage.setItem('fbk.adminTab',v)}catch{}show()},'بخش‌های مدیریت');
 function show(){body.replaceChildren(tab==='roles'?rolesView():tab==='audit'?auditView():usersView())}
 root_.append(h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'8px',flexWrap:'wrap',marginBottom:'12px'}},seg,h('span',{class:'fbk-tag gold',text:'به‌عنوان: '+(P.authProvider.getIdentity()?.username||'')})),body);show();
}
root.addEventListener('fooladban:auth-changed',render);
root.addEventListener('fooladban:layer',e=>{if(e.detail?.id==='admin')render()});
render();
root.FooladbanUsersPage={render};
})(typeof globalThis!=='undefined'?globalThis:this);
