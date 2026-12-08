(function(root){'use strict';
/* Fooladban x IME (v1.7): "بورس کالا" card. Reads the public Iran Mercantile Exchange data through the optional
   local bridge (bridge/ime_bridge.py, which wraps the personal-use ime-mcp package). Read-only; nothing is sent to IME
   from the browser and nothing is written to the price ledger. Not investment advice. */
const KEY='fooladban.ime.v1',DEFAULTS={url:'',token:'',terms:['ورق گرم','میلگرد','تیرآهن','شمش فولاد']};
const fa=(n,d=0)=>Number.isFinite(n)?n.toLocaleString('fa-IR',{maximumFractionDigits:d}):'—';
function cleanTerms(v){const a=(Array.isArray(v)?v:String(v||'').split(/[,،\n]/)).map(s=>String(s).trim().slice(0,80)).filter(Boolean);return[...new Set(a)].slice(0,8)}
function cleanUrl(u){u=String(u||'').trim().replace(/\/+$/,'');if(!u)return'';try{const x=new URL(u);const local=['localhost','127.0.0.1','[::1]'].includes(x.hostname)||/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.hostname);if(x.protocol!=='https:'&&!(x.protocol==='http:'&&local))return'';return x.origin+(x.pathname==='/'?'':x.pathname)}catch{return''}}
/* Rial -> Toman for goods quoted per kg; other units are shown as the exchange gives them. */
function priceLabel(rial,unit){if(!(rial>0))return'—';const kg=!unit||/تن|کیلو|kg|ton/i.test(unit);return kg?fa(rial/10)+' تومان/کیلوگرم':fa(rial)+' ریال/'+unit}
/* One symbol's daily series -> last price, previous-day change, range and volume. */
function summarize(s){const days=(s&&Array.isArray(s.days)?s.days:[]).filter(d=>d&&d.avg>0&&d.date).sort((a,b)=>String(a.date).localeCompare(String(b.date)));if(!days.length)return null;const last=days.at(-1),prev=days.length>1?days.at(-2):null,first=days[0];
const chg=(a,b)=>b&&b.avg>0?(a.avg-b.avg)/b.avg*100:null;
return{symbol:s.symbol,commodity:s.commodity||s.symbol,unit:s.unit,date:last.date,avg:last.avg,low:Math.min(...days.map(d=>d.low>0?d.low:Infinity)),high:Math.max(...days.map(d=>d.high||0)),
 change1:chg(last,prev),changeAll:days.length>1?chg(last,first):null,volume:days.reduce((t,d)=>t+(d.volume||0),0),lastVolume:last.volume||0,n:days.length,points:days.map(d=>d.avg),raw:s}}
function sparkPath(pts,w,h){if(!pts||pts.length<2)return'';const lo=Math.min(...pts),hi=Math.max(...pts),r=hi-lo||1;return pts.map((v,i)=>(i?'L':'M')+(i/(pts.length-1)*w).toFixed(1)+' '+(h-2-(v-lo)/r*(h-4)).toFixed(1)).join(' ')}
/* Persian (Jalali) date -> Gregorian, then a noon-Tehran timestamp for a trading day. */
function j2g(jy,jm,jd){jy+=1595;let days=-355668+365*jy+Math.floor(jy/33)*8+Math.floor(((jy%33)+3)/4)+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);let gy=400*Math.floor(days/146097);days%=146097;if(days>36524){gy+=100*Math.floor(--days/36524);days%=36524;if(days>=365)days++}gy+=4*Math.floor(days/1461);days%=1461;if(days>365){gy+=Math.floor((days-1)/365);days=(days-1)%365}let gd=days+1;const sal=[0,31,(gy%4===0&&gy%100!==0)||gy%400===0?29:28,31,30,31,30,31,31,30,31,30,31];let gm=0;for(;gm<13;gm++){if(gd<=sal[gm])break;gd-=sal[gm]}return[gy,gm,gd]}
function dayTime(d){const m=/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(String(d||'').trim());if(!m)return NaN;const[jy,jm,jd]=m.slice(1).map(Number);if(jm<1||jm>12||jd<1||jd>31)return NaN;const[gy,gm,gd]=j2g(jy,jm,jd);return Date.UTC(gy,gm-1,gd,8,30)}
const perKg=unit=>!unit||/تن|کیلو|kg|ton/i.test(unit);
/* IME quotes Rial per kg for tonne-listed goods; Fooladban stores IRT/kg. Other units are not imported. */
function toPoints(s){if(!s||!perKg(s.unit)||(s.currency&&!/ریال|IRR|rial/i.test(s.currency)))return[];return(s.days||[]).map(d=>({price:Math.round(d.avg/10),time:dayTime(d.date)})).filter(p=>p.price>0&&Number.isFinite(p.time))}
function groupFor(name){name=String(name||'');return/ورق|کویل|هات|ROLL|HS|CR/i.test(name)?'مقاطع تخت':/میلگرد|تیرآهن|نبشی|ناودانی|پروفیل|سبک|سنگین/.test(name)?'مقاطع طولی':/شمش|بیلت|بلوم|اسلب/.test(name)?'شمش‌ها':'سایر'}
root.FooladbanIME={cleanTerms,cleanUrl,priceLabel,summarize,sparkPath,KEY,DEFAULTS,j2g,dayTime,toPoints,groupFor};
function loadCfg(){try{const c=JSON.parse(root.localStorage?.getItem(KEY)||'{}');return{url:cleanUrl(c.url),token:String(c.token||'').slice(0,200)}}catch{return{url:'',token:''}}}
/* Called by Fooladban's refresh for products created from the exchange card. */
root.FooladbanIME.latest=async function(p){const c=loadCfg();if(!c.url)throw Error('نشانی پل بورس کالا تنظیم نشده است');const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),45000);try{const r=await fetch(c.url+'/v1/prices?'+new URLSearchParams({q:p.externalQuery||p.externalSymbol,days:'7'}),{headers:c.token?{'X-Bridge-Token':c.token}:{},signal:ctl.signal,cache:'no-store'});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw Error(r.status===401?'توکن پل نادرست است':(j.error||'خطای پل'));const s=(j.data.series||[]).find(x=>x.symbol===p.externalSymbol);const pts=toPoints(s);if(!pts.length)throw Error('معامله‌ای برای این نماد در ۷ روز گذشته نبود');return pts.sort((a,b)=>a.time-b.time).at(-1).price}finally{clearTimeout(t)}};
if(typeof document==='undefined')return;
const host=document.getElementById('layer-analysis');if(!host||document.getElementById('fbIme'))return;
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');return{url:cleanUrl(s.url),token:String(s.token||'').slice(0,200),terms:cleanTerms(s.terms).length?cleanTerms(s.terms):DEFAULTS.terms}}catch{return{...DEFAULTS}}}
function save(c){try{localStorage.setItem(KEY,JSON.stringify(c))}catch{}}
let cfg=load();
const style=el('style');style.textContent=`#fbIme{background:linear-gradient(145deg,var(--panel),#102035);border:1px solid var(--line);border-radius:16px;padding:15px;margin:0 0 14px}
#fbIme h2{font-size:1rem;margin:0 0 6px}#fbIme h3{font-size:.86rem;color:var(--gold);margin:14px 0 8px}#fbIme .im-note{font-size:.72rem;color:var(--muted);line-height:1.9;margin:0 0 8px}
#fbIme .im-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}#fbIme label{display:grid;gap:4px;font-size:.74rem;color:var(--muted)}
#fbIme input{width:100%;padding:9px;border-radius:9px;border:1px solid var(--line);background:var(--panel2);color:var(--text)}
#fbIme button{padding:9px 14px;border-radius:9px;border:1px solid var(--line);background:var(--panel2);color:var(--text);cursor:pointer}
#fbIme button:focus-visible,#fbIme input:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
#fbIme .im-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:9px}#fbIme .im-card{display:grid;grid-template-columns:1fr auto;gap:4px 10px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--panel2);margin-bottom:8px;font-size:.78rem}
#fbIme .im-up{color:var(--green)}#fbIme .im-down{color:var(--red)}#fbIme svg{width:110px;height:34px}#fbIme .im-small{font-size:.68rem;color:var(--muted)}
@media(max-width:560px){#fbIme .im-grid{grid-template-columns:1fr}}`;document.head.append(style);
const rootEl=el('section');rootEl.id='fbIme';
rootEl.append(el('h2','','بورس کالا (IME)'),el('p','im-note','قیمت‌های معاملات و عرضه‌های پیش‌رو بورس کالای ایران، از طریق پل محلی ime-mcp. سایت بورس فقط از شبکه ایران پاسخ می‌دهد، پس پل باید روی دستگاه یا سروری با اینترنت ایران اجرا شود (راهنما: bridge/README.md). فقط‌خواندنی و برای استفاده شخصی؛ توصیه سرمایه‌گذاری نیست.'));
const grid=el('div','im-grid'),urlIn=el('input'),tokIn=el('input'),termIn=el('input');
urlIn.placeholder='http://127.0.0.1:8787';urlIn.dir='ltr';urlIn.value=cfg.url;tokIn.type='password';tokIn.dir='ltr';tokIn.autocomplete='off';tokIn.value=cfg.token;termIn.value=cfg.terms.join('، ');
const lab=(t,c)=>{const l=el('label','',t);l.append(c);return l};
grid.append(lab('نشانی پل',urlIn),lab('توکن (در صورت تنظیم)',tokIn));const termLab=lab('کالاهای پایش (با ویرگول جدا کنید)',termIn);termLab.style.marginTop='9px';
const row=el('div','im-row'),go=el('button','','دریافت قیمت‌ها'),sup=el('button','','عرضه‌های پیش‌رو'),status=el('p','im-note');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
row.append(go,sup);const out=el('div');
const tstat=el('p','im-note');tstat.setAttribute('role','status');tstat.setAttribute('aria-live','polite');
rootEl.append(grid,termLab,row,status,tstat,out);host.append(rootEl);
function apply(){const url=cleanUrl(urlIn.value);if(urlIn.value.trim()&&!url){status.textContent='نشانی نامعتبر است: فقط https یا آدرس شبکه محلی (http) مجاز است.';return null}cfg={url,token:tokIn.value.trim(),terms:cleanTerms(termIn.value)};if(!cfg.terms.length)cfg.terms=DEFAULTS.terms.slice();save(cfg);if(!cfg.url){status.textContent='ابتدا نشانی پل را وارد کنید.';return null}return cfg}
async function call(path,q){const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),45000);try{const r=await fetch(cfg.url+path+'?'+new URLSearchParams(q),{headers:cfg.token?{'X-Bridge-Token':cfg.token}:{},signal:ctl.signal,cache:'no-store'});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw Error(r.status===401?'توکن نادرست است.':(j.error||'خطای پل ('+r.status+')'));return j.data}finally{clearTimeout(t)}}
function pct(v){if(v==null)return el('span','im-small','—');return el('span',v>0?'im-up':v<0?'im-down':'',(v>0?'+':'')+fa(v,2)+'٪')}
function card(s){const c=el('div','im-card'),a=el('div');a.append(el('b','',s.commodity),el('div','im-small',s.symbol+' · '+s.date+' · '+fa(s.n)+' روز معامله'));
const b=el('div');b.style.textAlign='left';b.append(el('div','',priceLabel(s.avg,s.unit)));const d=el('div','im-small');d.append(document.createTextNode('نسبت به روز قبل '),pct(s.change1));b.append(d);
const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 110 34');svg.setAttribute('role','img');svg.setAttribute('aria-label','روند قیمت '+s.commodity);const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',sparkPath(s.points,110,34));p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.8');svg.append(p);
const track=el('button','','پایش در فولادبان');track.addEventListener('click',()=>{const app=root.FooladbanApp;if(!app?.upsertExternal){tstat.textContent='این نسخه از برنامه از ثبت محصول پشتیبانی نمی‌کند.';return}const pts=toPoints(s.raw);if(!pts.length){tstat.textContent='واحد یا ارز این نماد قابل تبدیل به تومان/کیلوگرم نیست.';return}const r=app.upsertExternal({productKey:'ime:'+s.symbol,name:s.commodity+' (بورس کالا)',group:groupFor(s.commodity),externalSymbol:s.symbol,externalQuery:s.symbol,points:pts});tstat.textContent=r.created?'محصول ساخته شد و '+fa(r.added)+' قیمت تاریخی ثبت شد. اکنون در محصولات، نبض بازار، هشدارها و TOPSIS دیده می‌شود.':fa(r.added)+' قیمت جدید به محصول موجود افزوده شد.'});const foot=el('div','im-small','حجم کل دوره: '+fa(s.volume,1)+' · بازه: '+priceLabel(s.low,s.unit).replace(/ .*/,'')+' تا '+priceLabel(s.high,s.unit));c.append(a,b,svg,foot,track);return c}
async function prices(){if(!apply())return;go.disabled=true;status.textContent='در حال دریافت از بورس کالا…';out.replaceChildren();let ok=0,errs=[];
for(const term of cfg.terms){try{const d=await call('/v1/prices',{q:term,days:'21'});const list=(d.series||[]).map(summarize).filter(Boolean).slice(0,3);if(!list.length){errs.push(term+': معامله‌ای نبود');continue}const h=el('h3','',term);out.append(h);for(const s of list)out.append(card(s));ok++}catch(e){errs.push(term+': '+(e.name==='AbortError'?'مهلت تمام شد':e.message));if(/توکن/.test(e.message))break}}
status.textContent=(ok?'به‌روزرسانی شد. ':'')+(errs.length?'مشکل: '+errs.join(' | '):'');go.disabled=false}
async function supply(){if(!apply())return;sup.disabled=true;status.textContent='در حال دریافت عرضه‌ها…';out.replaceChildren();try{const q=cfg.terms[0];const d=await call('/v1/supply',{q,days:'7'});const offers=(d.offers||[]).slice(0,15);if(!offers.length){status.textContent='عرضه‌ای برای «'+q+'» در هفته پیش‌رو یافت نشد.';sup.disabled=false;return}
out.append(el('h3','','عرضه‌های هفته پیش‌رو: '+q));for(const o of offers){const c=el('div','im-card'),a=el('div');a.append(el('b','',o.commodity||o.symbol),el('div','im-small',[o.producer,o.hall,o.date].filter(Boolean).join(' · ')));const b=el('div');b.style.textAlign='left';b.append(el('div','',priceLabel(o.base_price,o.unit)),el('div','im-small','حجم: '+fa(o.volume,1)+' '+(o.unit||'')));c.append(a,b);out.append(c)}status.textContent=''}catch(e){status.textContent='مشکل: '+(e.name==='AbortError'?'مهلت تمام شد':e.message)}sup.disabled=false}
go.addEventListener('click',prices);sup.addEventListener('click',supply);
})(typeof globalThis!=='undefined'?globalThis:this);
