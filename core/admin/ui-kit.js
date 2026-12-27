(function(root){'use strict';
/* Fooladban UI kit — the Ant Design Pro building blocks (StatisticCard, ProTable, ProForm, Descriptions, charts,
   Breadcrumb, Segmented) in dependency-free DOM/SVG. All text is set via textContent; nothing is parsed as HTML. */
const doc=root.document;
const PALETTE=['#28c6e8','#d9b66c','#58c69a','#f07878','#73b9e8','#b48cf2','#f2a65a','#9bd35a'];
const fa=(n,d=0)=>Number.isFinite(+n)?(+n).toLocaleString('fa-IR',{maximumFractionDigits:d}):'—';
const fmtDate=t=>{if(!t)return '—';try{return new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(t))}catch{return '—'}};
function h(tag,attrs,...kids){
 const svg=['svg','path','g','circle','line','rect','text','polygon','polyline','title'].includes(tag)&&tag!=='title'||attrs?.xmlns;
 const e=svg?doc.createElementNS('http://www.w3.org/2000/svg',tag):doc.createElement(tag);
 for(const [k,v] of Object.entries(attrs||{})){
  if(v==null||v===false)continue;
  if(k==='class')e.setAttribute('class',v);else if(k==='text')e.textContent=v;
  else if(k==='dataset')Object.assign(e.dataset,v);else if(k==='style'&&typeof v==='object')Object.assign(e.style,v);
  else if(k.startsWith('on')&&typeof v==='function')e.addEventListener(k.slice(2).toLowerCase(),v);
  else if(k==='value'||k==='checked'||k==='disabled'||k==='hidden')e[k]=v;
  else e.setAttribute(k,v===true?'':v);
 }
 for(const c of kids.flat())if(c!=null&&c!==false)e.append(c.nodeType?c:doc.createTextNode(String(c)));
 return e;
}
const css=`
.fbk-card{background:linear-gradient(145deg,var(--panel),var(--panel2));border:1px solid var(--line);border-radius:14px;padding:14px;min-width:0}
.fbk-card h3{margin:0 0 10px;font-size:.92rem;display:flex;justify-content:space-between;gap:8px;align-items:center}
.fbk-row{display:grid;gap:12px;margin-bottom:12px}.fbk-row.c4{grid-template-columns:repeat(4,minmax(0,1fr))}.fbk-row.c3{grid-template-columns:repeat(3,minmax(0,1fr))}.fbk-row.c2{grid-template-columns:repeat(2,minmax(0,1fr))}.fbk-row.c21{grid-template-columns:minmax(0,2fr) minmax(0,1fr)}
@media(max-width:900px){.fbk-row.c4,.fbk-row.c3{grid-template-columns:repeat(2,minmax(0,1fr))}.fbk-row.c2,.fbk-row.c21{grid-template-columns:1fr}}
@media(max-width:480px){.fbk-row.c4,.fbk-row.c3{grid-template-columns:1fr}}
.fbk-stat small{color:var(--muted);font-size:.74rem}.fbk-stat b{display:block;font-size:1.5rem;margin:4px 0}.fbk-stat .sub{font-size:.72rem;color:var(--muted);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.fbk-up{color:var(--green)}.fbk-down{color:var(--red)}.fbk-flat{color:var(--muted)}
.fbk-tag{display:inline-block;padding:2px 9px;border-radius:20px;font-size:.7rem;border:1px solid var(--line);background:#ffffff0d;white-space:nowrap}
.fbk-tag.green{color:var(--green);border-color:#58c69a66}.fbk-tag.red{color:var(--red);border-color:#f0787866}.fbk-tag.gold{color:var(--gold);border-color:#d9b66c66}.fbk-tag.blue{color:var(--blue);border-color:#73b9e866}
.fbk-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}.fbk-seg button{border:0;background:transparent;color:var(--muted);padding:6px 12px;font-size:.78rem}.fbk-seg button[aria-pressed=true]{background:var(--gold);color:#172333;font-weight:800}
.fbk-btn{border:1px solid var(--line);border-radius:9px;background:var(--panel2);color:var(--text);padding:7px 12px;font-size:.8rem}.fbk-btn.primary{background:var(--gold);border-color:var(--gold);color:#172333;font-weight:800}.fbk-btn.danger{color:var(--red)}.fbk-btn:disabled{opacity:.5;cursor:not-allowed}
.fbk-btn:focus-visible,.fbk-in:focus-visible,.fbk-seg button:focus-visible,.fbk-pt th button:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
.fbk-in{width:100%;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:.85rem}.fbk-in[aria-invalid=true]{border-color:var(--red)}
.fbk-bc{display:flex;gap:6px;align-items:center;font-size:.76rem;color:var(--muted);margin:0 0 10px;flex-wrap:wrap}.fbk-bc b{color:var(--text)}
.fbk-pt-wrap{display:grid;gap:10px}.fbk-pt-search{display:flex;gap:8px;flex-wrap:wrap;align-items:end}.fbk-pt-search label{display:grid;gap:3px;font-size:.72rem;color:var(--muted);min-width:130px;flex:1 1 130px}
.fbk-pt-bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center}.fbk-pt-bar .grp{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.fbk-pt-scroll{overflow:auto;border:1px solid var(--line);border-radius:11px}.fbk-pt{width:100%;border-collapse:collapse;font-size:.8rem}.fbk-pt th,.fbk-pt td{padding:9px 11px;text-align:right;border-bottom:1px solid var(--line);vertical-align:middle}
.fbk-pt th{background:#ffffff08;color:var(--muted);font-weight:700;white-space:nowrap;position:sticky;top:0}.fbk-pt th button{all:unset;cursor:pointer}.fbk-pt tbody tr:hover{background:#ffffff08}.fbk-pt tr[aria-selected=true]{background:#d9b66c14}
.fbk-pt.compact th,.fbk-pt.compact td{padding:5px 9px}.fbk-pt.loose th,.fbk-pt.loose td{padding:14px 12px}.fbk-pt td.num{font-variant-numeric:tabular-nums}
.fbk-pager{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:.76rem;color:var(--muted)}.fbk-pager .grp{display:flex;gap:6px;align-items:center}
.fbk-bulk{display:flex;gap:8px;align-items:center;padding:8px 10px;border:1px dashed var(--gold);border-radius:10px;font-size:.78rem}
.fbk-pop{position:absolute;z-index:30;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px;display:grid;gap:6px;box-shadow:0 8px 24px #0006;font-size:.78rem}.fbk-pop label{display:flex;gap:7px;align-items:center}
.fbk-empty{padding:26px;text-align:center;color:var(--muted);font-size:.82rem}
.fbk-drawer-bg{position:fixed;inset:0;background:#0009;z-index:60;display:flex;justify-content:flex-start}.fbk-drawer{width:min(520px,100%);height:100%;background:var(--panel);border-inline-end:1px solid var(--line);display:flex;flex-direction:column;box-shadow:0 0 40px #000a}
.fbk-drawer header{padding:14px 16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center}.fbk-drawer header h2{margin:0;font-size:1rem}.fbk-drawer .body{padding:16px;overflow:auto;flex:1}.fbk-drawer footer{padding:12px 16px;border-top:1px solid var(--line);display:flex;gap:8px;justify-content:flex-end}
.fbk-form{display:grid;gap:14px}.fbk-form fieldset{border:1px solid var(--line);border-radius:11px;padding:12px;display:grid;gap:12px;margin:0}.fbk-form legend{padding:0 7px;color:var(--gold);font-size:.8rem}
.fbk-field{display:grid;gap:4px;font-size:.78rem}.fbk-field>span{color:var(--muted)}.fbk-field .help{font-size:.68rem;color:var(--muted)}.fbk-field .err{font-size:.7rem;color:var(--red);min-height:1em}.fbk-field .req{color:var(--red)}
.fbk-meter{height:5px;border-radius:5px;background:#ffffff14;overflow:hidden}.fbk-meter i{display:block;height:100%;width:0;transition:width .2s,background .2s}
.fbk-banner{padding:9px 11px;border-radius:9px;font-size:.78rem;border:1px solid var(--red);color:var(--red);background:#f0787814}
.fbk-desc{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:11px;overflow:hidden}.fbk-desc div{background:var(--panel);padding:9px 12px;display:grid;gap:2px}.fbk-desc small{color:var(--muted);font-size:.7rem}
.fbk-bulk[hidden],.fbk-banner[hidden]{display:none!important}.fbk-chart{width:100%;position:relative}.fbk-chart svg{width:100%;height:auto;display:block;direction:ltr}.fbk-chart text{fill:var(--muted);font-size:10px}.fbk-chart .grid{stroke:var(--line);stroke-width:1;stroke-dasharray:2 4}
.fbk-tip{position:absolute;pointer-events:none;background:var(--panel);border:1px solid var(--line);border-radius:9px;padding:7px 9px;font-size:.72rem;box-shadow:0 6px 18px #0006;z-index:5;white-space:nowrap;display:none}
.fbk-legend{display:flex;gap:10px;flex-wrap:wrap;font-size:.72rem;margin-top:6px}.fbk-legend button{all:unset;cursor:pointer;display:flex;gap:5px;align-items:center;color:var(--text)}.fbk-legend button[aria-pressed=false]{opacity:.4}.fbk-legend i{width:10px;height:10px;border-radius:3px;display:inline-block}
`;
if(doc&&!doc.getElementById('fbkStyle')){const s=h('style',{id:'fbkStyle'});s.textContent=css;doc.head.append(s)}

/* ---------- small pieces ---------- */
const tag=(text,color='')=>h('span',{class:'fbk-tag '+color,text});
function segmented(options,value,onChange,label){const wrap=h('div',{class:'fbk-seg',role:'group','aria-label':label||'گزینه‌ها'});const render=v=>wrap.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===String(v))));for(const [v,l] of options)wrap.append(h('button',{type:'button',dataset:{v},text:l,onclick:()=>{render(v);onChange(v)}}));render(value);return wrap}
function breadcrumb(parts){const n=h('nav',{class:'fbk-bc','aria-label':'مسیر صفحه'});parts.forEach((p,i)=>{if(i)n.append(h('span',{text:'/','aria-hidden':'true'}));n.append(i===parts.length-1?h('b',{text:p,'aria-current':'page'}):h('span',{text:p}))});return n}
function trend(delta,digits=2){if(!Number.isFinite(delta))return h('span',{class:'fbk-flat',text:'—'});const cls=delta>0?'fbk-up':delta<0?'fbk-down':'fbk-flat';return h('span',{class:cls,text:(delta>0?'▲ ':delta<0?'▼ ':'')+fa(Math.abs(delta),digits)+'٪'})}
function statCard({title,value,sub,delta,spark:vals,color}){const c=h('div',{class:'fbk-card fbk-stat'},h('small',{text:title}),h('b',{text:value}),h('div',{class:'sub'},delta!==undefined?trend(delta):null,sub?h('span',{text:sub}):null));if(vals&&vals.length>1)c.append(spark(vals,{color}));return c}
function descriptions(items){return h('div',{class:'fbk-desc'},items.map(([k,v])=>h('div',null,h('small',{text:k}),h('b',{text:v==null||v===''?'—':String(v)}))))}
function confirmDialog({title,message,danger=false,okText='تأیید'}){return new Promise(res=>{const bg=h('div',{class:'fbk-drawer-bg',role:'alertdialog','aria-modal':'true','aria-label':title,style:{alignItems:'center',justifyContent:'center'}});const done=v=>{bg.remove();doc.removeEventListener('keydown',esc);res(v)};const esc=e=>{if(e.key==='Escape')done(false)};const ok=h('button',{type:'button',class:'fbk-btn '+(danger?'danger':'primary'),text:okText,onclick:()=>done(true)});bg.append(h('div',{class:'fbk-card',style:{maxWidth:'380px',width:'calc(100% - 32px)'}},h('h3',{text:title}),h('p',{text:message,style:{fontSize:'.82rem',color:'var(--muted)',lineHeight:'1.9'}}),h('div',{style:{display:'flex',gap:'8px',justifyContent:'flex-end'}},h('button',{type:'button',class:'fbk-btn',text:'انصراف',onclick:()=>done(false)}),ok)));doc.body.append(bg);doc.addEventListener('keydown',esc);ok.focus()})}

/* ---------- charts (SVG) ---------- */
function niceTicks(min,max,n=4){if(!(max>min)){max=min+1}const span=max-min,step=Math.pow(10,Math.floor(Math.log10(span/n))),err=span/n/step,m=err>=7.5?10:err>=3.5?5:err>=1.5?2:1,s=m*step,lo=Math.floor(min/s)*s,out=[];for(let v=lo;v<=max+s*.5;v+=s)out.push(+v.toFixed(10));return out}
function spark(vals,{w=120,h:hh=34,color=PALETTE[0],area=true}={}){const lo=Math.min(...vals),hi=Math.max(...vals),r=hi-lo||1,pts=vals.map((v,i)=>[i/(vals.length-1)*w,hh-3-(v-lo)/r*(hh-6)]);const d=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');const s=h('svg',{viewBox:`0 0 ${w} ${hh}`,role:'img','aria-label':'روند',style:{width:'100%',height:hh+'px',direction:'ltr'}});if(area)s.append(h('path',{d:d+` L${w} ${hh} L0 ${hh} Z`,fill:color,opacity:'.14'}));s.append(h('path',{d,fill:'none',stroke:color,'stroke-width':'1.8','stroke-linejoin':'round'}));return s}
function legend(items,onToggle){const l=h('div',{class:'fbk-legend'});for(const [i,it] of items.entries())l.append(h('button',{type:'button','aria-pressed':'true',onclick:e=>{const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));onToggle(i,on)}},h('i',{style:{background:it.color}}),it.name));return l}
/* series:[{name,color,data:[[x,y],…]}]; x numeric (e.g. time). */
function lineChart({series,height=240,xFmt=x=>fa(x),yFmt=y=>fa(y),area=false,empty='داده‌ای برای نمایش نیست'}){
 const W=640,H=height,M={l:50,r:12,t:12,b:26},wrap=h('div',{class:'fbk-chart'}),tip=h('div',{class:'fbk-tip'});
 const live=series.filter(s=>s.data&&s.data.length);if(!live.length){wrap.append(h('div',{class:'fbk-empty',text:empty}));return wrap}
 live.forEach((s,i)=>s.color=s.color||PALETTE[i%PALETTE.length]);const hidden=new Set();
 const svg=h('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':'نمودار خطی: '+live.map(s=>s.name).join('، ')});wrap.append(svg,tip,live.length>1?legend(live,(i,on)=>{on?hidden.delete(i):hidden.add(i);draw()}):null);
 function draw(){
  svg.replaceChildren();const vis=live.filter((_,i)=>!hidden.has(i));if(!vis.length)return;
  const xs=vis.flatMap(s=>s.data.map(d=>d[0])),ys=vis.flatMap(s=>s.data.map(d=>d[1])),x0=Math.min(...xs),x1=Math.max(...xs),ticks=niceTicks(Math.min(...ys),Math.max(...ys));
  const y0=ticks[0],y1=ticks.at(-1),X=x=>M.l+(x1===x0?.5:(x-x0)/(x1-x0))*(W-M.l-M.r),Y=y=>H-M.b-(y-y0)/((y1-y0)||1)*(H-M.t-M.b);
  for(const t of ticks){svg.append(h('line',{class:'grid',x1:M.l,x2:W-M.r,y1:Y(t),y2:Y(t)}),h('text',{x:M.l-6,y:Y(t)+3,'text-anchor':'end',text:yFmt(t)}))}
  const xt=[0,1/3,2/3,1].map(f=>x0+(x1-x0)*f);xt.forEach((x,i)=>svg.append(h('text',{x:X(x),y:H-8,'text-anchor':i===0?'start':i===3?'end':'middle',text:xFmt(x)})));
  for(const s of vis){const d=s.data.map((p,i)=>(i?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join(' ');if(area)svg.append(h('path',{d:d+` L${X(s.data.at(-1)[0])} ${H-M.b} L${X(s.data[0][0])} ${H-M.b} Z`,fill:s.color,opacity:'.12'}));svg.append(h('path',{d,fill:'none',stroke:s.color,'stroke-width':'2','stroke-linejoin':'round','stroke-linecap':'round'}));if(s.data.length<=40)for(const p of s.data)svg.append(h('circle',{cx:X(p[0]),cy:Y(p[1]),r:2.5,fill:s.color}))}
  const cross=h('line',{y1:M.t,y2:H-M.b,stroke:'var(--muted)','stroke-width':1,'stroke-dasharray':'3 3',visibility:'hidden'});svg.append(cross);
  svg.onpointermove=e=>{const r=svg.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*W;let best=null;for(const s of vis)for(const p of s.data){const dx=Math.abs(X(p[0])-px);if(!best||dx<best.dx)best={dx,x:p[0]}}if(!best)return;cross.setAttribute('x1',X(best.x));cross.setAttribute('x2',X(best.x));cross.setAttribute('visibility','visible');tip.replaceChildren(h('b',{text:xFmt(best.x)}),...vis.map(s=>{const p=s.data.find(d=>d[0]===best.x)||s.data.reduce((a,b)=>Math.abs(b[0]-best.x)<Math.abs(a[0]-best.x)?b:a);return h('div',null,h('i',{style:{display:'inline-block',width:'8px',height:'8px',borderRadius:'2px',background:s.color,marginInlineEnd:'5px'}}),s.name+': '+yFmt(p[1]))}));tip.style.display='block';const wr=wrap.getBoundingClientRect();tip.style.top='8px';tip.style.left=Math.min(Math.max(0,e.clientX-wr.left+12),wr.width-tip.offsetWidth)+'px'};
  svg.onpointerleave=()=>{tip.style.display='none';cross.setAttribute('visibility','hidden')};
 }
 draw();return wrap;
}
/* categories:[label], series:[{name,color,data:[n]}]; stacked optional. */
function barChart({categories,series,height=240,stacked=false,yFmt=y=>fa(y),empty='داده‌ای برای نمایش نیست'}){
 const W=380,H=height,M={l:50,r:12,t:14,b:30},wrap=h('div',{class:'fbk-chart'});if(!categories.length||!series.length){wrap.append(h('div',{class:'fbk-empty',text:empty}));return wrap}
 series.forEach((s,i)=>s.color=s.color||PALETTE[i%PALETTE.length]);const svg=h('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':'نمودار میله‌ای'});
 const totals=categories.map((_,i)=>stacked?series.reduce((t,s)=>t+(s.data[i]||0),0):Math.max(...series.map(s=>s.data[i]||0)));
 const mins=stacked?[0]:series.flatMap(s=>s.data.map(v=>v||0)),ticks=niceTicks(Math.min(0,...mins),Math.max(...totals));const y0=ticks[0],y1=ticks.at(-1),Y=y=>H-M.b-(y-y0)/((y1-y0)||1)*(H-M.t-M.b),band=(W-M.l-M.r)/categories.length;
 for(const t of ticks)svg.append(h('line',{class:'grid',x1:M.l,x2:W-M.r,y1:Y(t),y2:Y(t)}),h('text',{x:M.l-6,y:Y(t)+3,'text-anchor':'end',text:yFmt(t)}));
 categories.forEach((c,i)=>{const cx=M.l+band*i,bw=Math.min(40,band*.7/(stacked?1:series.length));let acc=0;series.forEach((s,k)=>{const v=s.data[i]||0,x=stacked?cx+(band-bw)/2:cx+(band-bw*series.length)/2+bw*k,from=stacked?acc:0,to=stacked?acc+v:v;if(stacked)acc+=v;svg.append(h('rect',{x,y:Math.min(Y(from),Y(to)),width:Math.max(1,bw-1),height:Math.max(1,Math.abs(Y(to)-Y(from))),rx:2,fill:s.color},h('title',{text:`${c} · ${s.name}: ${yFmt(v)}`})))});svg.append(h('text',{x:cx+band/2,y:H-10,'text-anchor':'middle',text:c.length>10?c.slice(0,9)+'…':c}))});
 wrap.append(svg,series.length>1?h('div',{class:'fbk-legend'},series.map(s=>h('span',{style:{display:'flex',gap:'5px',alignItems:'center'}},h('i',{style:{width:'10px',height:'10px',borderRadius:'3px',background:s.color}}),s.name))):'');return wrap;
}
function donut({items,center,size=190,empty='داده‌ای برای نمایش نیست'}){
 const wrap=h('div',{class:'fbk-chart',style:{display:'grid',gap:'6px',justifyItems:'center'}}),tot=items.reduce((t,i)=>t+Math.max(0,i.value),0);if(!tot){wrap.append(h('div',{class:'fbk-empty',text:empty}));return wrap}
 const R=size/2,r=R*.62,svg=h('svg',{viewBox:`0 0 ${size} ${size}`,role:'img','aria-label':'نمودار سهم',style:{width:size+'px',maxWidth:'100%'}});let a=-Math.PI/2;
 items.forEach((it,i)=>{it.color=it.color||PALETTE[i%PALETTE.length];if(it.value<=0)return;const f=it.value/tot,b=a+f*2*Math.PI,big=f>.5?1:0,p=ang=>[R+R*Math.cos(ang),R+R*Math.sin(ang)],q=ang=>[R+r*Math.cos(ang),R+r*Math.sin(ang)];const d=f>=.9999?`M${R} 0 A${R} ${R} 0 1 1 ${R-.01} 0 L${R-.01} ${R-r} A${r} ${r} 0 1 0 ${R} ${R-r} Z`:`M${p(a)} A${R} ${R} 0 ${big} 1 ${p(b)} L${q(b)} A${r} ${r} 0 ${big} 0 ${q(a)} Z`;svg.append(h('path',{d:d.replace(/,/g,' '),fill:it.color},h('title',{text:`${it.label}: ${fa(it.value)} (${fa(f*100,1)}٪)`})));a=b});
 if(center){svg.append(h('text',{x:R,y:R-2,'text-anchor':'middle',style:{fontSize:'17px',fontWeight:'800',fill:'var(--text)'},text:center.value}),h('text',{x:R,y:R+14,'text-anchor':'middle',text:center.title}))}
 wrap.append(svg,h('div',{class:'fbk-legend'},items.filter(i=>i.value>0).map(i=>h('span',{style:{display:'flex',gap:'5px',alignItems:'center'}},h('i',{style:{width:'10px',height:'10px',borderRadius:'3px',background:i.color}}),`${i.label} · ${fa(i.value/tot*100)}٪`))));return wrap;
}
/* axes:[label]; series:[{name,color,data:[0..100]}] */
function radarChart({axes,series,size=240,empty='داده‌ای برای نمایش نیست'}){
 const wrap=h('div',{class:'fbk-chart'});if(axes.length<3||!series.length){wrap.append(h('div',{class:'fbk-empty',text:empty}));return wrap}
 const C=size/2,R=C-34,n=axes.length,pt=(i,f)=>[C+R*f*Math.sin(i*2*Math.PI/n),C-R*f*Math.cos(i*2*Math.PI/n)];const svg=h('svg',{viewBox:`0 0 ${size} ${size}`,role:'img','aria-label':'نمودار راداری',style:{maxWidth:size+'px',margin:'auto'}});
 for(const f of [.25,.5,.75,1])svg.append(h('polygon',{points:axes.map((_,i)=>pt(i,f).map(v=>v.toFixed(1)).join(',')).join(' '),fill:'none',stroke:'var(--line)'}));
 axes.forEach((a,i)=>{const [x,y]=pt(i,1.14);svg.append(h('line',{x1:C,y1:C,x2:pt(i,1)[0],y2:pt(i,1)[1],stroke:'var(--line)'}),h('text',{x,y:y+3,'text-anchor':'middle',text:a.length>9?a.slice(0,8)+'…':a}))});
 series.forEach((s,k)=>{s.color=s.color||PALETTE[k%PALETTE.length];svg.append(h('polygon',{points:s.data.map((v,i)=>pt(i,Math.max(0,Math.min(100,v))/100).map(x=>x.toFixed(1)).join(',')).join(' '),fill:s.color,'fill-opacity':'.18',stroke:s.color,'stroke-width':2},h('title',{text:s.name})))});
 wrap.append(svg,series.length>1?h('div',{class:'fbk-legend'},series.map(s=>h('span',{style:{display:'flex',gap:'5px',alignItems:'center'}},h('i',{style:{width:'10px',height:'10px',borderRadius:'3px',background:s.color}}),s.name))):'');return wrap;
}

/* ---------- ProTable ---------- */
function csvCell(v){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function download(name,text,type='text/csv;charset=utf-8'){const a=h('a',{href:URL.createObjectURL(new Blob(['\ufeff'+text],{type})),download:name});doc.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function proTable(o){
 const st={page:1,pageSize:o.pageSize||10,sort:o.defaultSort||null,values:{},data:[],total:0,selected:new Map(),loading:false,density:'normal',hidden:new Set((o.columns||[]).filter(c=>c.hidden).map(c=>c.key))};
 const key=r=>r[o.rowKey||'id'],server=typeof o.request==='function';
 try{const p=JSON.parse(root.localStorage?.getItem('fbk.table.'+(o.storageKey||''))||'null');if(o.storageKey&&p){if(Array.isArray(p.hidden))st.hidden=new Set(p.hidden);if(['compact','normal','loose'].includes(p.density))st.density=p.density}}catch{}
 const persist=()=>{if(o.storageKey)try{root.localStorage.setItem('fbk.table.'+o.storageKey,JSON.stringify({hidden:[...st.hidden],density:st.density}))}catch{}};
 const el=h('div',{class:'fbk-pt-wrap'}),search=h('form',{class:'fbk-pt-search',role:'search'}),bar=h('div',{class:'fbk-pt-bar'}),bulk=h('div',{class:'fbk-bulk',hidden:true}),scroll=h('div',{class:'fbk-pt-scroll',tabindex:'0',role:'region','aria-label':o.title||'جدول'}),pager=h('div',{class:'fbk-pager'}),live=h('div',{class:'fbk-empty',role:'status','aria-live':'polite',style:{padding:'0',minHeight:'0'}});
 const inputs={};
 for(const f of o.search||[]){const c=f.type==='select'?h('select',{class:'fbk-in',id:'fbs-'+f.key},[h('option',{value:'',text:'همه'}),...(f.options||[]).map(([v,l])=>h('option',{value:v,text:l}))]):h('input',{class:'fbk-in',id:'fbs-'+f.key,type:'search',placeholder:f.placeholder||''});inputs[f.key]=c;search.append(h('label',{for:'fbs-'+f.key},f.label,c))}
 if(o.search?.length){search.append(h('div',{style:{display:'flex',gap:'6px'}},h('button',{type:'submit',class:'fbk-btn primary',text:'جست‌وجو'}),h('button',{type:'button',class:'fbk-btn',text:'بازنشانی',onclick:()=>{for(const i of Object.values(inputs))i.value='';st.values={};st.page=1;load()}})));search.onsubmit=e=>{e.preventDefault();st.values=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()]));st.page=1;load()}}
 const visible=()=>o.columns.filter(c=>!st.hidden.has(c.key));
 function localRows(){let rows=(o.dataSource||[]).slice();rows=rows.filter(r=>o.filter?o.filter(r,st.values):true);if(st.sort){const c=o.columns.find(x=>x.key===st.sort.key),g=c?.sortValue||(r=>r[c.key]);rows.sort((a,b)=>{const x=g(a),y=g(b),d=(typeof x==='string'||typeof y==='string')?String(x??'').localeCompare(String(y??''),'fa'):((x??-Infinity)-(y??-Infinity));return st.sort.order==='asc'?d:-d})}st.total=rows.length;return rows.slice((st.page-1)*st.pageSize,st.page*st.pageSize)}
 async function load(){st.loading=true;render();try{if(server){const r=await o.request({current:st.page,pageSize:st.pageSize,sorter:st.sort,filters:st.values});st.data=r.data;st.total=r.total}else st.data=localRows();st.error=null}catch(e){st.error=e.message||'خطا در دریافت داده';st.data=[];st.total=0}st.loading=false;render()}
 function render(){
  bar.replaceChildren();const left=h('div',{class:'grp'},...(o.toolbar||[])),right=h('div',{class:'grp'});
  const dens=h('select',{class:'fbk-in',style:{width:'auto'},'aria-label':'تراکم جدول',onchange:e=>{st.density=e.target.value;persist();render()}},[['compact','فشرده'],['normal','معمولی'],['loose','گشاد']].map(([v,l])=>h('option',{value:v,text:l,selected:st.density===v})));
  const colBtn=h('button',{type:'button',class:'fbk-btn','aria-haspopup':'true',text:'ستون‌ها',onclick:e=>{const old=el.querySelector('.fbk-pop');if(old){old.remove();return}const pop=h('div',{class:'fbk-pop'},o.columns.map(c=>h('label',null,h('input',{type:'checkbox',checked:!st.hidden.has(c.key),onchange:ev=>{ev.target.checked?st.hidden.delete(c.key):st.hidden.add(c.key);persist();render();el.querySelector('.fbk-pop')?.remove()}}),c.title)));el.style.position='relative';e.currentTarget.after(pop)}});
  right.append(h('button',{type:'button',class:'fbk-btn',text:'↻ بازخوانی','aria-label':'بازخوانی جدول',onclick:()=>load()}),dens,colBtn);
  if(o.exportName)right.append(h('button',{type:'button',class:'fbk-btn',text:'⬇ CSV',onclick:exportCsv}));
  bar.append(left,right);
  const cols=visible(),tbl=h('table',{class:'fbk-pt '+(st.density==='compact'?'compact':st.density==='loose'?'loose':'')});
  const head=h('tr');if(o.selection){const all=h('input',{type:'checkbox','aria-label':'انتخاب همهٔ ردیف‌های صفحه',checked:st.data.length>0&&st.data.every(r=>st.selected.has(key(r))),onchange:e=>{for(const r of st.data)e.target.checked?st.selected.set(key(r),r):st.selected.delete(key(r));render()}});head.append(h('th',{style:{width:'34px'}},all))}
  for(const c of cols){const active=st.sort?.key===c.key,th=h('th',{scope:'col','aria-sort':active?(st.sort.order==='asc'?'ascending':'descending'):'none',style:c.width?{width:c.width}:null});th.append(c.sortable?h('button',{type:'button',onclick:()=>{st.sort=active&&st.sort.order==='desc'?{key:c.key,order:'asc'}:{key:c.key,order:'desc'};st.page=1;load()}},c.title+(active?(st.sort.order==='asc'?' ▲':' ▼'):' ↕')):c.title);head.append(th)}
  tbl.append(h('thead',null,head));const body=h('tbody');
  if(st.loading)body.append(h('tr',null,h('td',{colspan:cols.length+(o.selection?1:0),class:'fbk-empty',text:'در حال بارگذاری…'})));
  else if(st.error)body.append(h('tr',null,h('td',{colspan:cols.length+(o.selection?1:0)},h('div',{class:'fbk-banner',role:'alert',text:st.error}))));
  else if(!st.data.length)body.append(h('tr',null,h('td',{colspan:cols.length+(o.selection?1:0),class:'fbk-empty',text:o.empty||'داده‌ای یافت نشد'})));
  else for(const r of st.data){const tr=h('tr',{'aria-selected':st.selected.has(key(r))?'true':'false'});if(o.selection)tr.append(h('td',null,h('input',{type:'checkbox','aria-label':'انتخاب ردیف',checked:st.selected.has(key(r)),onchange:e=>{e.target.checked?st.selected.set(key(r),r):st.selected.delete(key(r));render()}})));for(const c of cols){const v=c.render?c.render(r):r[c.key];tr.append(h('td',{class:c.valueType==='number'?'num':''},v&&v.nodeType?v:v==null||v===''?'—':String(v)))}body.append(tr)}
  tbl.append(body);scroll.replaceChildren(tbl);
  const n=st.selected.size;bulk.hidden=!(o.selection&&n);bulk.replaceChildren(h('span',{text:fa(n)+' ردیف انتخاب شد'}),...(o.bulkActions||[]).map(a=>h('button',{type:'button',class:'fbk-btn '+(a.danger?'danger':''),text:a.label,onclick:async()=>{await a.onClick([...st.selected.values()]);st.selected.clear();load()}})),h('button',{type:'button',class:'fbk-btn',text:'لغو انتخاب',onclick:()=>{st.selected.clear();render()}}));
  const pages=Math.max(1,Math.ceil(st.total/st.pageSize));if(st.page>pages)st.page=pages;
  pager.replaceChildren(h('span',{text:`${fa(st.total)} ردیف · صفحهٔ ${fa(st.page)} از ${fa(pages)}`}),h('div',{class:'grp'},h('select',{class:'fbk-in',style:{width:'auto'},'aria-label':'تعداد در صفحه',onchange:e=>{st.pageSize=+e.target.value;st.page=1;load()}},[10,20,50].map(v=>h('option',{value:v,text:fa(v)+' ردیف',selected:v===st.pageSize}))),h('button',{type:'button',class:'fbk-btn',text:'‹ قبلی',disabled:st.page<=1,onclick:()=>{st.page--;load()}}),h('button',{type:'button',class:'fbk-btn',text:'بعدی ›',disabled:st.page>=pages,onclick:()=>{st.page++;load()}})));
 }
 function exportCsv(){const cols=visible(),rows=server?st.data:(()=>{const keep=st.page,ps=st.pageSize;st.page=1;st.pageSize=1e9;const r=localRows();st.page=keep;st.pageSize=ps;localRows();return r})();download((o.exportName||'table')+'.csv',[cols.map(c=>csvCell(c.title)).join(','),...rows.map(r=>cols.map(c=>csvCell(c.exportValue?c.exportValue(r):(typeof r[c.key]==='object'?'':r[c.key]))).join(','))].join('\n'))}
 el.append(...(o.search?.length?[search]:[]),bar,bulk,scroll,pager,live);load();
 return{el,reload:load,setData(rows){o.dataSource=rows;st.selected.clear();load()},selected:()=>[...st.selected.values()],state:st};
}

/* ---------- ProForm (drawer or inline) ---------- */
function passwordScore(p){let s=0;if(p.length>=10)s++;if(p.length>=14)s++;if(/[A-Za-z]/.test(p)&&/[0-9]/.test(p))s++;if(/[^A-Za-z0-9]/.test(p))s++;return Math.min(4,s)}
function buildForm(o){
 const form=h('form',{class:'fbk-form',novalidate:true,autocomplete:'off'}),els={},errEls={},banner=h('div',{class:'fbk-banner',role:'alert',hidden:true});
 const groups=new Map();for(const f of o.fields){const g=f.group||'';if(!groups.has(g))groups.set(g,[]);groups.get(g).push(f)}
 for(const [g,fs] of groups){const box=g?h('fieldset',null,h('legend',{text:g})):h('div',{style:{display:'grid',gap:'12px'}});
  for(const f of fs){const id='fbf-'+f.name+'-'+Math.random().toString(36).slice(2,6),init=o.initial?.[f.name];let c;
   if(f.type==='select')c=h('select',{class:'fbk-in',id},(f.options||[]).map(([v,l])=>h('option',{value:v,text:l})));
   else if(f.type==='switch'){c=h('input',{type:'checkbox',id});c.checked=init===undefined?f.default!==false:!!init}
   else if(f.type==='textarea')c=h('textarea',{class:'fbk-in',id,rows:3});
   else c=h('input',{class:'fbk-in',id,type:f.type==='password'?'password':f.type==='email'?'email':'text',dir:f.dir||(f.type==='password'||f.type==='email'||f.ltr?'ltr':null),autocomplete:f.type==='password'?'new-password':'off',inputmode:f.inputmode});
   if(f.type!=='switch'){c.value=init??f.default??(f.type==='select'?f.options?.[0]?.[0]:'')}
   if(f.disabled||(f.disabledOnEdit&&o.initial))c.disabled=true;if(f.placeholder)c.placeholder=f.placeholder;
   const err=h('div',{class:'err','aria-live':'polite',id:id+'-e'});c.setAttribute('aria-describedby',id+'-e'+(f.help?' '+id+'-h':''));els[f.name]=c;errEls[f.name]=err;
   const meter=f.meter?h('div',{class:'fbk-meter'},h('i')):null;if(meter)c.addEventListener('input',()=>{const sc=passwordScore(c.value),i=meter.firstChild;i.style.width=(sc*25)+'%';i.style.background=['#f07878','#f07878','#d9b66c','#58c69a','#58c69a'][sc]});
   c.addEventListener('input',()=>{errEls[f.name].textContent='';c.removeAttribute('aria-invalid')});
   const wrap=f.type==='switch'?h('label',{class:'fbk-field',style:{display:'flex',gap:'8px',alignItems:'center'},for:id},c,h('span',{text:f.label}),f.help?h('span',{class:'help',id:id+'-h',text:f.help}):null)
    :h('div',{class:'fbk-field'},h('label',{for:id},h('span',{text:f.label}),f.required?h('span',{class:'req',text:' *','aria-hidden':'true'}):null),c,meter,f.help?h('div',{class:'help',id:id+'-h',text:f.help}):null,err);
   box.append(wrap)}
  form.append(box)}
 form.prepend(banner);
 const values=()=>Object.fromEntries(o.fields.map(f=>[f.name,f.type==='switch'?els[f.name].checked:f.type==='number'?(els[f.name].value===''?null:Number(els[f.name].value)):String(els[f.name].value).trim()]));
 const setErrors=m=>{for(const [k,v] of Object.entries(m)){if(errEls[k]){errEls[k].textContent=v;els[k]?.setAttribute('aria-invalid','true')}}};
 function validate(){const v=values(),errs={};for(const f of o.fields){if(f.disabled||(f.disabledOnEdit&&o.initial))continue;const x=v[f.name];if(f.required&&(x===''||x==null)){errs[f.name]='این فیلد الزامی است.';continue}if(x===''||x==null)continue;if(f.min!=null&&String(x).length<f.min&&f.type!=='number')errs[f.name]=`دست‌کم ${fa(f.min)} نویسه.`;else if(f.pattern&&!f.pattern.test(x))errs[f.name]=f.patternMsg||'قالب نامعتبر است.';else if(f.type==='email'&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))errs[f.name]='ایمیل معتبر نیست.';else if(f.rule){const m=f.rule(x,v);if(m)errs[f.name]=m}}
  Object.values(errEls).forEach(e=>e.textContent='');Object.values(els).forEach(e=>e.removeAttribute('aria-invalid'));setErrors(errs);const first=Object.keys(errs)[0];if(first)els[first].focus();return{ok:!first,values:v,errors:errs}}
 return{form,els,values,validate,setErrors,banner,showError(m){banner.hidden=!m;banner.textContent=m||''}};
}
function proFormDrawer(o){
 return new Promise(resolve=>{
  const f=buildForm(o),prev=doc.activeElement,submit=h('button',{type:'submit',class:'fbk-btn primary',text:o.submitText||'ذخیره',form:'fbk-drawer-form'});f.form.id='fbk-drawer-form';
  const close=v=>{bg.remove();doc.removeEventListener('keydown',esc);prev?.focus?.();resolve(v)};
  const esc=e=>{if(e.key==='Escape')close(false)};
  const bg=h('div',{class:'fbk-drawer-bg',onclick:e=>{if(e.target===bg)close(false)}},h('aside',{class:'fbk-drawer',role:'dialog','aria-modal':'true','aria-label':o.title},h('header',null,h('h2',{text:o.title}),h('button',{type:'button',class:'fbk-btn',text:'✕','aria-label':'بستن',onclick:()=>close(false)})),h('div',{class:'body'},o.intro?h('p',{class:'help',text:o.intro,style:{fontSize:'.76rem',color:'var(--muted)',lineHeight:'1.9',marginTop:0}}):null,f.form),h('footer',null,h('button',{type:'button',class:'fbk-btn',text:'انصراف',onclick:()=>close(false)}),submit)));
  f.form.onsubmit=async e=>{e.preventDefault();const r=f.validate();if(!r.ok)return;submit.disabled=true;submit.textContent='در حال ذخیره…';f.showError('');try{await o.onSubmit(r.values);close(true)}catch(err){f.showError(err.message||'خطا در ذخیره');if(err.fields)f.setErrors(err.fields);submit.disabled=false;submit.textContent=o.submitText||'ذخیره'}};
  doc.body.append(bg);doc.addEventListener('keydown',esc);(Object.values(f.els).find(x=>!x.disabled)||submit).focus();
 });
}
function proFormInline(container,o){const f=buildForm(o),submit=h('button',{type:'submit',class:'fbk-btn primary',text:o.submitText||'ثبت'});f.form.append(submit);f.form.onsubmit=async e=>{e.preventDefault();const r=f.validate();if(!r.ok)return;submit.disabled=true;f.showError('');try{await o.onSubmit(r.values)}catch(err){f.showError(err.message||'خطا');if(err.fields)f.setErrors(err.fields)}submit.disabled=false};container.replaceChildren(f.form);return f}

root.FooladbanUI={h,fa,fmtDate,PALETTE,tag,segmented,breadcrumb,trend,statCard,descriptions,confirmDialog,spark,lineChart,barChart,donut:donut,radarChart,proTable,proForm:{open:proFormDrawer,inline:proFormInline,build:buildForm},niceTicks,csvCell,passwordScore};
})(typeof globalThis!=='undefined'?globalThis:this);
