(function(root){
'use strict';
const routes=[
 {id:'dashboard',path:'/dashboard',layer:'dashboard',title:'داشبورد',primary:true,view:'legacy'},
 {id:'products',path:'/products',layer:'products',title:'محصولات',primary:true,view:'legacy'},
 {id:'sources',path:'/sources',layer:'sources',title:'مراجع قیمت',primary:true,view:'legacy'},
 {id:'analysis',path:'/analysis',layer:'analysis',title:'تحلیل بازار',primary:true,view:'legacy'},
 {id:'assistant',path:'/assistant',layer:'assistant',title:'دستیار معامله',primary:true,view:'legacy'},
 {id:'admin',path:'/admin',layer:'admin',title:'کاربران',primary:true,view:'legacy'},
 {id:'smart-modules',path:'/modules/intelligence/search',layer:'smart-modules',title:'ماژول‌های هوشمند',primary:true,view:'intelligence-search'},
 {id:'smart-modules-evidence',path:'/modules/intelligence/evidence',layer:'smart-modules',title:'بررسی شواهد',view:'evidence-review'},
 {id:'settings',path:'/settings',layer:'settings',title:'تنظیمات',primary:true,view:'legacy'},
 {id:'module-overview',path:'/modules',layer:'smart-modules',title:'نمای کلی ماژول‌ها',view:'module-overview'},
 {id:'intelligence-root',path:'/modules/intelligence',layer:'smart-modules',title:'هوشمندی بازار',view:'redirect-intelligence'},
 {id:'module-status',path:'/modules/:moduleKey',layer:'smart-modules',title:'وضعیت ماژول',view:'module-status'},
 {id:'intelligence-search-alias',path:'/intelligence/search',layer:'smart-modules',title:'جست‌وجو و تحلیل بازار',view:'redirect-intelligence'},
 {id:'evidence-review-alias',path:'/evidence/review',layer:'smart-modules',title:'بررسی شواهد',view:'redirect-evidence'}
];
root.FooladkarRouteTable=Object.freeze(routes.map(route=>Object.freeze(route)));
})(window);
