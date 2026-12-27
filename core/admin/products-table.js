(function(root){'use strict';
/* ProTable view of the tracked products (Ant Design Pro "table list" pattern) with card/table toggle. */
const doc=root.document,UI=root.FooladbanUI,P=root.FooladbanProviders,D=root.FooladbanDash,h=UI.h,fa=UI.fa;
const host=root.FooladbanLayers?.node('products'),App=root.FooladbanApp;
if(!host||!UI||!D||doc.getElementById('fbkProducts'))return;
const can=a=>P.accessControlProvider.can({resource:'products',action:a}).can;
const mount=h('section',{id:'fbkProducts','aria-label':'جدول محصولات'});let table=null,mode='card';
try{mode=root.localStorage.getItem('fbk.products.view')||'card'}catch{}
const rows=()=>(App.products()||[]).map(p=>{const s=D.pts(p),last=s.at(-1);return{id:p.id,name:p.name,group:p.group||'سایر',market:p.market||'—',source:p.sourceName||p.sourceKind||'—',price:last?.v??null,d1:D.pctChange(s,1),d7:D.pctChange(s,7),at:last?.t||0,status:p.disabled?'off':p.error?'error':'ok',raw:p}});
const STATUS={ok:['سالم','green'],error:['خطا','red'],off:['غیرفعال','']};
async function act(fn,ids,msg){try{await fn(ids);root.dispatchEvent(new CustomEvent('fooladban:product-updated'));P.notificationProvider?.open?.({type:'success',message:msg})}catch(e){P.notificationProvider?.open?.({type:'error',message:String(e.message||e)})}table?.setData(rows())}
function build(){
 const ids=()=>table.selected().map(r=>r.id);
 table=UI.proTable({title:'محصولات',storageKey:'products',pageSize:10,selection:true,exportName:'fooladban-products',defaultSort:{key:'name',order:'asc'},
  search:[{key:'q',label:'نام',placeholder:'جست‌وجو…'},{key:'group',label:'گروه',type:'select',options:[...new Set(rows().map(r=>r.group))].map(g=>[g,g])},{key:'status',label:'وضعیت',type:'select',options:Object.entries(STATUS).map(([k,v])=>[k,v[0]])}],
  dataSource:rows(),filter:(r,v)=>(!v.q||r.name.includes(v.q))&&(!v.group||r.group===v.group)&&(!v.status||r.status===v.status),
  columns:[
   {key:'name',title:'نام',sortable:true},{key:'group',title:'گروه',sortable:true},{key:'market',title:'بازار',hidden:true},{key:'source',title:'منبع',hidden:true},
   {key:'price',title:'آخرین قیمت (ریال/کیلو)',sortable:true,render:r=>r.price==null?'—':fa(Math.round(r.price)),exportValue:r=>r.price??''},
   {key:'d1',title:'۲۴ ساعت',sortable:true,render:r=>UI.trend(r.d1),exportValue:r=>r.d1??'',sortValue:r=>r.d1??-1e9},
   {key:'d7',title:'۷ روز',sortable:true,render:r=>UI.trend(r.d7),exportValue:r=>r.d7??'',sortValue:r=>r.d7??-1e9},
   {key:'at',title:'بروزرسانی',sortable:true,render:r=>UI.fmtDate(r.at),exportValue:r=>r.at?new Date(r.at).toISOString():''},
   {key:'status',title:'وضعیت',render:r=>UI.tag(...STATUS[r.status]),exportValue:r=>STATUS[r.status][0]},
   {key:'act',title:'عملیات',render:r=>h('div',{style:{display:'flex',gap:'4px'}},h('button',{type:'button',class:'fbk-btn',text:'نمودار',onclick:()=>App.showChart(r.id)}),can('edit')?h('button',{type:'button',class:'fbk-btn',text:'ویرایش',onclick:()=>App.editProduct(r.id)}):null)}],
  bulkActions:[
   {label:'بررسی قیمت',onClick:()=>act(App.checkProducts,ids(),'بررسی انجام شد')},
   ...(can('edit')?[{label:'غیرفعال',onClick:()=>act(x=>App.setDisabled(x,true),ids(),'غیرفعال شد')},{label:'فعال',onClick:()=>act(x=>App.setDisabled(x,false),ids(),'فعال شد')}]:[]),
   ...(can('delete')?[{label:'حذف',danger:true,onClick:async()=>{if(await UI.confirmDialog({title:'حذف محصولات',message:fa(ids().length)+' محصول و سابقهٔ قیمت آنها حذف شود؟',danger:true,okText:'حذف'}))act(App.removeProducts,ids(),'حذف شد')}}]:[])]});
 mount.replaceChildren(table.el);
}
const catalog=host.querySelector('#mcProductCatalog')||host.querySelector('#marketPanel');
const seg=UI.segmented([['card','کارت'],['table','جدول']],mode,v=>{mode=v;try{root.localStorage.setItem('fbk.products.view',v)}catch{}apply()},'نمای محصولات');
function apply(){if(mode==='table'){build();mount.hidden=false;if(catalog)catalog.hidden=true}else{mount.hidden=true;if(catalog)catalog.hidden=false}}
host.prepend(h('div',{style:{display:'flex',justifyContent:'flex-end',margin:'0 0 10px'}},seg),mount);
const later=()=>{if(mode==='table'&&table)table.setData(rows())};
root.addEventListener('fooladban:product-updated',later);root.addEventListener('fooladban:layer',e=>{if(e.detail?.id==='products')later()});
apply();
})(typeof globalThis!=='undefined'?globalThis:this);
