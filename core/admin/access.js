(function(root){'use strict';
/* Role/permission matrix — mirror of workers/access.js (tests/access.test.cjs fails if they differ).
   The server is the authority; this copy only decides what the UI shows (Refine: accessControlProvider). */
const ROLES={
 admin:{label:'مسئول برنامه',desc:'مدیریت کاربران، دعوت ایمیلی، تنظیمات و نظارت بر سامانه'},
 expert:{label:'کارشناس',desc:'دسترسی عملیاتی به محصولات، بازار، تحلیل و دستیار معامله'},
 analyst:{label:'تحلیلگر',desc:'مدیریت محصولات و مراجع قیمت، تحلیل و خروجی'},
 trader:{label:'معامله‌گر',desc:'مشاهده بازار، تحلیل و سناریوی معامله'},
 viewer:{label:'مشاهده‌گر',desc:'فقط مشاهدهٔ داشبورد و قیمت‌ها'}
};
const ALL=['list','view','create','edit','delete','check','run'];
const PERMISSIONS={
 admin:{'*':ALL.concat(['reset_password'])},
 expert:{dashboard:['view'],products:['list','view','create','edit','delete','check'],sources:['list','view','create','edit','delete','check'],market:['view'],analysis:['view','run'],assistant:['view','run'],settings:['view'],export:['run']},
 analyst:{dashboard:['view'],products:['list','view','create','edit','delete','check'],sources:['list','view','create','edit','delete','check'],market:['view'],analysis:['view','run'],assistant:['view','run'],settings:['view','edit'],export:['run']},
 trader:{dashboard:['view'],products:['list','view','check'],sources:['list','view'],market:['view'],analysis:['view','run'],assistant:['view','run'],settings:['view'],export:['run']},
 viewer:{dashboard:['view'],products:['list','view'],sources:['list','view'],market:['view'],analysis:['view'],settings:['view']}
};
const RESOURCES=['dashboard','products','sources','market','analysis','assistant','settings','users','audit','export'];
/* "local" = nobody is signed in and no account system is used: the device owner keeps everything except the
   server-side admin screens (they need a real login). */
const LOCAL={dashboard:['view'],products:['list','view','create','edit','delete','check'],sources:['list','view','create','edit','delete','check'],market:['view'],analysis:['view','run'],assistant:['view','run'],settings:['view','edit'],export:['run']};
function can(role,resource,action){
 if(role==='local')return !!LOCAL[resource]&&LOCAL[resource].includes(action);
 const p=PERMISSIONS[role];if(!p)return false;
 if(p['*'])return p['*'].includes(action);
 return !!p[resource]&&p[resource].includes(action);
}
/* Menu registry (Ant Design Pro: routes with name/icon/access, grouped). `layer` is the app layer it opens. */
const MENU=[
 {group:'اصلی',items:[{id:'dashboard',layer:'dashboard',label:'داشبورد',icon:'📊',resource:'dashboard',action:'view'}]},
 {group:'بازار',items:[
  {id:'products',layer:'products',label:'محصولات',icon:'🏗️',resource:'products',action:'list'},
  {id:'sources',layer:'sources',label:'مراجع قیمت',icon:'🌐',resource:'sources',action:'list'}]},
 {group:'تحلیل',items:[
  {id:'analysis',layer:'analysis',label:'تحلیل بازار',icon:'📈',resource:'analysis',action:'view'},
  {id:'assistant',layer:'assistant',label:'دستیار معامله',icon:'🧮',resource:'assistant',action:'view'}]},
 {group:'مدیریت',items:[
  {id:'admin',layer:'admin',label:'کاربران و دسترسی',icon:'👥',resource:'users',action:'list'},
  {id:'settings',layer:'settings',label:'تنظیمات',icon:'⚙️',resource:'settings',action:'view'}]}
];
root.FooladbanAccess={ROLES,PERMISSIONS,RESOURCES,MENU,can};
})(typeof globalThis!=='undefined'?globalThis:this);
