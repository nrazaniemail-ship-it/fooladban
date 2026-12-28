import { handleAuthRoutes, getPrincipal, allowed, audit } from './auth.js';
import { identifyAdapter, extractStructuredPrice, extractPivanTablePrice } from './source-adapters.js';
import { normalizeEvidence, evidenceInsertStatement } from './evidence.js';
import { collectEiaFeed, DEFAULT_EIA_PRODUCT_MAP } from './evidence-feeds.js';
import { searchInstruments, getInstrumentQuote } from './tsetmc.js';
const now = () => Date.now();
async function evidenceId(item) {
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(item.product_key+'|'+item.source_url));
 return 'eia-'+[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,48);
}
function json(data, status = 200, cors = {}) {
 return new Response(JSON.stringify(data), { status, headers: { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', ...cors } });
}
function originAllowed(origin, env) {
 const list = String(env.APP_ORIGIN || '').split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);
 return !!origin && list.includes(origin.replace(/\/+$/, ''));
}
function corsHeaders(req, env) {
 const origin = req.headers.get('origin') || '';
 return originAllowed(origin, env) ? { 'access-control-allow-origin':origin, 'access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-allow-headers':'content-type,authorization', 'vary':'Origin' } : {};
}
function validPublicUrl(raw, allowed) {
 let u; try { u = new URL(raw); } catch { throw Error('invalid_url'); }
 if (u.protocol !== 'https:' || u.username || u.password) throw Error('https_required');
 if (u.port && u.port !== '443') throw Error('port_not_allowed');
 const h = u.hostname.toLowerCase();
 const bare = x => String(x).toLowerCase().replace(/^www\./, '');
 if (!allowed.some(a => bare(a) === bare(h))) throw Error('host_not_allowlisted');
 if (h.startsWith('[') || /^\d+(\.\d+){0,3}$/.test(h)) throw Error('ip_literal_blocked');
 if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') ||
     /^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === '::1') throw Error('private_host_blocked');
 return u;
}
function normalize(value) {
 const s = String(value ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,\s]/g, '')
  .replace('٫', '.').replace(/[^0-9.+-]/g, '');
 const n = Number(s); if (!(n > 0 && Number.isFinite(n))) throw Error('invalid_price'); return n;
}
function attr(attrs, name) {
 const re = /([a-z-]+)\s*=\s*["']([^"']*)["']/gi; for (const m of attrs.matchAll(re)) if (m[1].toLowerCase() === name.toLowerCase()) return m[2]; return '';
}
function selectorText(body, selector) {
 const q = String(selector || '').trim();
 if (!/^(#[\w-]+|\.[\w-]+|\[data-price\]|\[itemprop=price\])$/.test(q)) throw Error('supported_selectors: #id, .class, [data-price], [itemprop=price]');
 const open = /<([a-z][a-z0-9:-]*)\b([^>]*)>/gi;
 let m;
 while ((m = open.exec(body))) {
  const tag = m[1].toLowerCase(), attrs = m[2] || '';
  if (tag === 'script' || tag === 'style') continue;
  let ok = false;
  if (q.startsWith('#')) ok = attr(attrs, 'id') === q.slice(1);
  else if (q.startsWith('.')) ok = attr(attrs, 'class').split(/\s+/).includes(q.slice(1));
  else if (q === '[data-price]') ok = /\bdata-price(?:\s|=|>|\/|$)/i.test(attrs);
  else ok = attr(attrs, 'itemprop') === 'price';
  if (!ok) continue;
  const direct = attr(attrs, 'content') || attr(attrs, 'data-price');
  if (direct) return direct;
  const rest = body.slice(open.lastIndex);
  const close = rest.search(new RegExp('</' + tag + '\\s*>', 'i'));
  if (close < 0) continue;
  const inner = rest.slice(0, close).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').trim();
  if (inner) return inner;
 }
 throw Error('selector_no_match');
}
function parse(body, source) {
 if (source.parser_mode === 'json') {
  let value = JSON.parse(body);
  for (const key of (source.json_path || 'price').split('.')) value = value?.[key];
  return normalize(value);
 }
 if (source.parser_mode === 'regex') {
  const m = body.match(new RegExp(source.regex)); if (!m) throw Error('regex_no_match');
  return normalize(m[1] || m[0]);
 }
 if (source.parser_mode === 'selector') return normalize(selectorText(body, source.selector));
 if (source.parser_mode === 'auto') {
  const adapter=identifyAdapter(source.url);
  if(adapter.id==='pivan'){
   const matched=extractPivanTablePrice(body,source);
   if(matched===null)throw Error(['hot-rolled-black-flat','hot-rolled-black-coil','black-sheet','hot-rolled'].includes(source.product_key)?'pivan_specification_not_matched':'pivan_product_not_supported');
   return normalize(matched);
  }
  const structured=extractStructuredPrice(body,adapter.id);
  if(structured!==null)return normalize(structured);
  try { return normalize(selectorText(body, '[data-price]')); } catch {}
  for (const cls of ['.price', '.price-value', '.last-price']) {
   try { return normalize(selectorText(body, cls)); } catch {}
  }
 }
 if(source.parser_mode==='auto' && identifyAdapter(source.url).id!=='custom') throw Error('adapter_price_not_found');
 const m = body.match(/(?:قیمت|price|آخرین نرخ)[^0-9۰-۹٠-٩]{0,30}([0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬.٫]*)/i);
 if (!m) throw Error('price_not_found'); return normalize(m[1]);
}
async function fetchSafe(source, env) {
 const allowed = (env.ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
 let target = validPublicUrl(source.url, allowed), response;
 for (let hop = 0; hop < 4; hop++) {
  for (let attempt=0; attempt<3; attempt++) {
   try {
    response = await fetch(target, { redirect:'manual', signal:AbortSignal.timeout(15000),
     headers:{ 'user-agent':'FooladbanBot/1.1 (+authorized-price-monitor)', 'accept':'text/html,application/json,text/plain' } });
    break;
   } catch (error) {
    if (attempt===2) throw Error(error?.name==='TimeoutError'?'upstream_timeout':'upstream_fetch_failed');
    await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
   }
  }
  if ([301,302,303,307,308].includes(response.status)) {
   const location = response.headers.get('location'); if (!location) throw Error('redirect_without_location');
   target = validPublicUrl(new URL(location, target).toString(), allowed); continue;
  }
  break;
 }
 if (!response?.ok) throw Error('upstream_http_' + (response?.status || 0));
 if (!/text\/html|application\/json|text\/plain/i.test(response.headers.get('content-type') || '')) throw Error('unsupported_content_type');
 const body = await response.text(); if (body.length > 1500000) throw Error('response_too_large'); return body;
}
async function safeEqual(a, b) {
 const enc = new TextEncoder(), [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
 const u = new Uint8Array(x), v = new Uint8Array(y); let d = 0; for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i]; return d === 0;
}
const CLIENT_ERRORS = new Set(['invalid_url','https_required','port_not_allowed','host_not_allowlisted','ip_literal_blocked','private_host_blocked']);
// Reject implausible jumps so one bad scrape cannot poison the append-only ledger.
function plausible(price, previous) {
 const p = Number(previous?.raw_price);
 if (!(p > 0)) return;
 if (price / p > 4 || price / p < 0.25) throw Error('implausible_price_change');
}
async function recordObservation(env, source, price, observedAt, responseHash = null) {
 const rates = { IRR:1, IRT:10, USD:Number(env.USD_IRR), AED:Number(env.AED_IRR), EUR:Number(env.EUR_IRR), CNY:Number(env.CNY_IRR), INR:Number(env.INR_IRR), TRY:Number(env.TRY_IRR), GBP:Number(env.GBP_IRR) };
 const fx = rates[source.currency] || 0, factor = source.measure_unit === 'ton' ? 0.001 : 1;
 const normalized = fx > 0 ? price * factor * fx : null;
 const previous = await env.DB.prepare('SELECT raw_price FROM observations WHERE source_id=? ORDER BY observed_at DESC LIMIT 1').bind(source.id).first();
 plausible(price, previous);
 const stmts = [env.DB.prepare('INSERT INTO observations(id,source_id,product_key,source_kind,raw_price,currency,measure_unit,irr_per_kg,observed_at,recorded_at,response_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), source.id, source.product_key, source.source_kind, price, source.currency, source.measure_unit, normalized, observedAt, now(), responseHash)];
 if (previous && Number(previous.raw_price) !== price) {
  const pct = (price - Number(previous.raw_price)) / Number(previous.raw_price) * 100;
  stmts.push(env.DB.prepare('INSERT INTO market_events(id,product_key,source_id,old_price,new_price,change_pct,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(), source.product_key, source.id, previous.raw_price, price, pct, observedAt));
 }
 stmts.push(env.DB.prepare('UPDATE sources SET last_attempt_at=?,last_success_at=?,last_error=NULL,consecutive_failures=0 WHERE id=?').bind(observedAt, observedAt, source.id));
 if (typeof env.DB.batch === 'function') await env.DB.batch(stmts); else for (const s of stmts) await s.run();
 return { normalized };
}
async function recordFailure(env, id, error) {
 try { await env.DB.prepare('UPDATE sources SET last_attempt_at=?,last_error=?,consecutive_failures=consecutive_failures+1 WHERE id=?').bind(now(), String(error?.message || error).slice(0, 300), id).run(); } catch {}
}
export default {
 async fetch(request, env) {
  const u = new URL(request.url), cors = corsHeaders(request, env);
  if (request.method === 'OPTIONS') return new Response(null, { headers:cors });
  if (u.pathname === '/health') return json({ ok:true, service:'fooladban-steel-api', time:now() }, 200, cors);
  // Public, read-only TSETMC proxy. It only targets the fixed official CDN host.
  if (u.pathname === '/public/tsetmc/search' && request.method === 'GET') {
   const origin=request.headers.get('origin')||'';
   if(origin&&!originAllowed(origin,env))return json({error:'origin_not_allowed'},403,cors);
   try {
    const results=await searchInstruments(u.searchParams.get('q')||'');
    return json({ok:true,results,source:'TSETMC',currency:'IRR'},200,{...cors,'cache-control':'public, max-age=60'});
   } catch(error) {
    const message=String(error?.message||'tsetmc_search_failed');
    const status=message==='tsetmc_query_length_invalid'?400:502;
    return json({ok:false,error:message},status,cors);
   }
  }
  if (u.pathname === '/public/tsetmc/quote' && request.method === 'GET') {
   const origin=request.headers.get('origin')||'';
   if(origin&&!originAllowed(origin,env))return json({error:'origin_not_allowed'},403,cors);
   try {
    const quote=await getInstrumentQuote(u.searchParams.get('ins_code')||'');
    return json({ok:true,quote},200,{...cors,'cache-control':'public, max-age=15'});
   } catch(error) {
    const message=String(error?.message||'tsetmc_quote_failed');
    const status=message==='tsetmc_ins_code_invalid'?400:502;
    return json({ok:false,error:message},status,cors);
   }
  }
  if (!env.DB) return json({ error:'D1 binding DB is not configured' }, 503, cors);
  const authorized = !!env.API_TOKEN && await safeEqual(request.headers.get('authorization') || '', 'Bearer ' + env.API_TOKEN);
  const imeIngestAuthorized = !!env.IME_INGEST_TOKEN && await safeEqual(request.headers.get('authorization') || '', 'Bearer ' + env.IME_INGEST_TOKEN);
  try {
   const authResponse = await handleAuthRoutes({ request, u, env, cors, json, legacyAuthorized:authorized });
   if (authResponse) return authResponse;
   // Who is calling: the legacy API token (full access) or a signed-in user whose role is checked per resource.
   const principal = authorized ? { kind:'service', name:'API token', role:'admin' } : (request.headers.get('authorization') ? await getPrincipal(request, env, false).catch(() => null) : null);
   const may = (resource, action) => allowed(principal, resource, action);
   const deny = () => json({ error: principal ? 'forbidden' : 'unauthorized' }, principal ? 403 : 401, cors);
   // IME bridge is a trusted machine integration. Its dedicated token is never exposed to browsers.
   if (u.pathname === '/integrations/ime/register' && request.method === 'POST') {
    if (!imeIngestAuthorized) return json({error:'unauthorized'},401,cors);
    const body=await request.json().catch(()=>null);
    if(!body||typeof body!=='object')return json({error:'invalid_json'},400,cors);
    const id=String(body.id||''),key=String(body.product_key||''),name=String(body.product_name||''),symbol=String(body.symbol||'').trim();
    const specification=String(body.specification||''),delivery=String(body.delivery||''),taxBasis=String(body.tax_basis||'');
    if(!/^[A-Za-z0-9._:-]{1,120}$/.test(id)||!['slab','billet-bloom','alloy-billet-bloom','long-sections','rebar','alloy-rebar','wire-rod','rail','hot-rolled','hot-rolled-black-flat','hot-rolled-black-coil','black-sheet','cold-rolled','galvanized','tinplate','prepainted','iron-ore-lump','iron-ore-fines','iron-concentrate','pellet','sponge-iron','hbi'].includes(key)||!name||name.length>160||!symbol||symbol.length>100||/[\r\n]/.test(symbol)||specification.length>500||delivery.length>160||taxBasis!=='ime_trade_price')
     return json({error:'invalid_ime_mapping'},400,cors);
    await env.DB.prepare(`INSERT INTO sources(id,product_key,product_name,specification,source_kind,market,url,parser_mode,selector,regex,json_path,currency,measure_unit,delivery,tax_basis,interval_minutes,enabled,created_at)
     VALUES(?,?,?,?,?,'Iran','https://www.ime.co.ir/','auto',?,NULL,'price','IRT','kg',?,?,1440,1,?)
     ON CONFLICT(id) DO UPDATE SET product_key=excluded.product_key,product_name=excluded.product_name,specification=excluded.specification,source_kind='ime',market='Iran',url='https://www.ime.co.ir/',parser_mode='auto',selector=excluded.selector,currency='IRT',measure_unit='kg',delivery=excluded.delivery,tax_basis=excluded.tax_basis,interval_minutes=1440,enabled=1`)
     .bind(id,key,name,specification,'ime',symbol,delivery,taxBasis,now()).run();
    await audit(env,{kind:'service',name:'IME bridge',role:'admin'},'ime_symbol_register','sources',id,{product_key:key,symbol},request);
    return json({ok:true,id,product_key:key,symbol,registered:true},200,cors);
   }
   if (u.pathname === '/integrations/ime/observation' && request.method === 'POST') {
    if (!imeIngestAuthorized) return json({error:'unauthorized'},401,cors);
    const body=await request.json().catch(()=>null);
    if(!body||typeof body!=='object')return json({error:'invalid_json'},400,cors);
    const id=String(body.id||''),symbol=String(body.symbol||''),tradeDate=String(body.trade_date||'');
    const price=normalize(body.price),observedAt=Number(body.observed_at);
    if(!/^[A-Za-z0-9._:-]{1,120}$/.test(id)||!symbol||symbol.length>100||!/^\d{4}\/\d{2}\/\d{2}$/.test(tradeDate)||!Number.isSafeInteger(observedAt)||observedAt<=0||observedAt>now()+300000||observedAt<now()-45*86400000)
     return json({error:'invalid_ime_observation'},400,cors);
    const source=await env.DB.prepare("SELECT * FROM sources WHERE id=? AND source_kind='ime' AND selector=? AND enabled=1").bind(id,symbol).first();
    if(!source)return json({error:'ime_symbol_mapping_not_registered'},404,cors);
    if(source.currency!=='IRT'||source.measure_unit!=='kg'||source.tax_basis!=='ime_trade_price')return json({error:'ime_source_contract_mismatch'},409,cors);
    const responseHash='ime:'+symbol+':'+tradeDate;
    const duplicate=await env.DB.prepare('SELECT raw_price FROM observations WHERE source_id=? AND response_hash=? ORDER BY recorded_at DESC LIMIT 1').bind(id,responseHash).first();
    if(duplicate&&Number(duplicate.raw_price)===price)return json({ok:true,id,price,currency:'IRT',measure_unit:'kg',observed_at:observedAt,d1_saved:true,duplicate:true},200,cors);
    const {normalized}=await recordObservation(env,source,price,observedAt,responseHash);
    return json({ok:true,id,price,currency:'IRT',measure_unit:'kg',irr_per_kg:normalized,observed_at:observedAt,trade_date:tradeDate,d1_saved:true},200,cors);
   }
   // Browser-triggered price refresh is separate from account authentication.
   // It is restricted to the configured app origin, allowlisted source hosts and a per-IP rate limit.
   if (u.pathname === '/public/refresh' && request.method === 'POST') {
    const origin=request.headers.get('origin')||'';
    if(!originAllowed(origin,env))return json({error:'origin_not_allowed'},403,cors);
    const ip=request.headers.get('cf-connecting-ip')||'';
    if(!ip)return json({error:'client_ip_unavailable'},403,cors);
    const ipDigest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip));
    const ipKey=[...new Uint8Array(ipDigest)].map(x=>x.toString(16).padStart(2,'0')).join('');
    const started=now();
    const throttle=await env.DB.prepare(`INSERT INTO public_refresh_limits(id,window_started_at,request_count) VALUES(?,?,1)
     ON CONFLICT(id) DO UPDATE SET
      window_started_at=CASE WHEN public_refresh_limits.window_started_at<=excluded.window_started_at-60000 THEN excluded.window_started_at ELSE public_refresh_limits.window_started_at END,
      request_count=CASE WHEN public_refresh_limits.window_started_at<=excluded.window_started_at-60000 THEN 1 ELSE public_refresh_limits.request_count+1 END
     RETURNING request_count`).bind(ipKey,started).first();
    if(Number(throttle?.request_count||0)>6)return json({error:'refresh_rate_limited',retry_after_seconds:60},429,cors);
    const contentLength=Number(request.headers.get('content-length')||0);if(contentLength>32768)return json({error:'request_too_large'},413,cors);
    let payload;
    try{payload=await request.json()}catch{return json({error:'invalid_json'},400,cors)}
    if(!Array.isArray(payload?.sources)||payload.sources.length<1||payload.sources.length>10)return json({error:'sources_must_contain_1_to_10_items'},400,cors);
    const seen=new Set(),results=[];
    for(const item of payload.sources){
     try{
      const id=String(item?.id||'');
      if(!/^[A-Za-z0-9._:-]{1,120}$/.test(id)||seen.has(id))throw Error('invalid_or_duplicate_source_id');
      seen.add(id);
      const existing=await env.DB.prepare('SELECT * FROM sources WHERE id=?').bind(id).first();
      const source={
       id,product_key:String(item?.product_key??existing?.product_key??''),product_name:String(item?.product_name??existing?.product_name??''),
       specification:String(item?.specification??existing?.specification??''),source_kind:String(item?.source_kind??existing?.source_kind??'other'),
       market:String(item?.market??existing?.market??'Iran'),url:String(item?.url??existing?.url??''),parser_mode:String(item?.parser_mode??existing?.parser_mode??'auto'),
       selector:String(item?.selector??existing?.selector??''),regex:String(item?.regex??existing?.regex??''),json_path:String(item?.json_path??existing?.json_path??'price'),
       currency:String(item?.currency??existing?.currency??'IRR'),measure_unit:String(item?.measure_unit??existing?.measure_unit??'kg'),
       delivery:String(item?.delivery??existing?.delivery??''),tax_basis:String(item?.tax_basis??existing?.tax_basis??''),
       interval_minutes:Math.max(15,Math.min(1440,Number(item?.interval_minutes??existing?.interval_minutes)||15)),enabled:existing?Number(existing.enabled):1
      };
      if(!/^[A-Za-z0-9._:-]{1,120}$/.test(source.product_key)||!source.product_name||source.product_name.length>160)throw Error('invalid_product_identity');
      if(!['factory','ime','free_market','export','other'].includes(source.source_kind))throw Error('invalid_source_kind');
      if(!['IRR','IRT','USD','AED','EUR','CNY','INR','TRY','GBP'].includes(source.currency))throw Error('invalid_currency');
      if(!['kg','ton'].includes(source.measure_unit))throw Error('invalid_measure_unit');
      if(!['auto','json','regex','selector'].includes(source.parser_mode))throw Error('invalid_parser_mode');
      if(source.regex.length>300||source.json_path.length>200||source.selector.length>120||source.specification.length>500)throw Error('parser_config_too_long');
      validPublicUrl(source.url,(env.ALLOWED_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));
      if(source.url.length>2048||source.market.length>80||source.delivery.length>160||source.tax_basis.length>80)throw Error('source_field_too_long');
      await env.DB.prepare(`INSERT INTO sources(id,product_key,product_name,specification,source_kind,market,url,parser_mode,selector,regex,json_path,currency,measure_unit,delivery,tax_basis,interval_minutes,enabled,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET product_key=excluded.product_key,product_name=excluded.product_name,specification=excluded.specification,source_kind=excluded.source_kind,market=excluded.market,url=excluded.url,parser_mode=excluded.parser_mode,selector=excluded.selector,regex=excluded.regex,json_path=excluded.json_path,currency=excluded.currency,measure_unit=excluded.measure_unit,delivery=excluded.delivery,tax_basis=excluded.tax_basis,interval_minutes=excluded.interval_minutes`)
       .bind(source.id,source.product_key,source.product_name,source.specification,source.source_kind,source.market,source.url,source.parser_mode,source.selector||null,source.regex||null,source.json_path,source.currency,source.measure_unit,source.delivery,source.tax_basis,source.interval_minutes,source.enabled,started).run();
      const stored=await env.DB.prepare('SELECT * FROM sources WHERE id=?').bind(source.id).first();
      if(!stored.enabled)throw Error('source_disabled');
      Object.assign(source,stored);
      const body=await fetchSafe(source,env),price=parse(body,source),observedAt=now();
      const { normalized }=await recordObservation(env,source,price,observedAt);
      results.push({id:source.id,ok:true,price,currency:source.currency,measure_unit:source.measure_unit,irr_per_kg:normalized,observed_at:observedAt});
     }catch(error){
      if(item?.id)await recordFailure(env,String(item.id),error);
      results.push({id:String(item?.id||''),ok:false,error:String(error?.message||'source_check_failed').slice(0,160)});
     }
    }
    await env.DB.prepare('DELETE FROM public_refresh_limits WHERE window_started_at<?').bind(started-86400000).run();
    return json({ok:results.some(x=>x.ok),results},200,cors);
   }
   if (u.pathname === '/admin/diagnostics/d1' && request.method === 'POST') {
    if (!may('users','list')) return deny();
    const id=crypto.randomUUID(), nonce=crypto.randomUUID(), checkedAt=now();
    try {
     await env.DB.prepare('INSERT INTO d1_diagnostics(id,nonce,checked_at) VALUES(?,?,?)').bind(id,nonce,checkedAt).run();
     const row=await env.DB.prepare('SELECT nonce,checked_at FROM d1_diagnostics WHERE id=?').bind(id).first();
     if (!row || row.nonce!==nonce || Number(row.checked_at)!==checkedAt) throw Error('d1_roundtrip_mismatch');
     await env.DB.prepare('DELETE FROM d1_diagnostics WHERE id=?').bind(id).run();
     const remaining=await env.DB.prepare('SELECT id FROM d1_diagnostics WHERE id=?').bind(id).first();
     if (remaining) throw Error('d1_cleanup_failed');
     return json({ok:true,read:true,write:true,cleanup:true,checked_at:checkedAt},200,cors);
    } catch (error) {
     try { await env.DB.prepare('DELETE FROM d1_diagnostics WHERE id=?').bind(id).run(); } catch {}
     return json({ok:false,error:'d1_roundtrip_failed'},500,cors);
    }
   }
   if (u.pathname === '/admin/diagnostics/sheets' && request.method === 'POST') {
    if (!may('users','list')) return deny();
    const keys=['hot-rolled-black-flat','hot-rolled-black-coil'];
    const [sourceRows,observationRows]=await Promise.all([
     env.DB.prepare('SELECT id,product_key,last_success_at,last_error,consecutive_failures FROM sources WHERE product_key IN (?,?) ORDER BY product_key').bind(...keys).all(),
     env.DB.prepare('SELECT product_key,COUNT(*) AS observation_count,MAX(observed_at) AS latest_observed_at FROM observations WHERE product_key IN (?,?) GROUP BY product_key').bind(...keys).all()
    ]);
    const products=keys.map(key=>{
     const matched=(sourceRows.results||[]).filter(row=>row.product_key===key);
     const history=(observationRows.results||[]).find(row=>row.product_key===key);
     return {product_key:key,source_count:matched.length,sources:matched,observation_count:Number(history?.observation_count||0),latest_observed_at:history?.latest_observed_at||null};
    });
    return json({ok:true,products},200,cors);
   }
   if (u.pathname === '/public/market' && request.method === 'GET') {
    const r = await env.DB.prepare(`SELECT o.id,o.source_id,o.product_key,o.source_kind,o.raw_price,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN 'IRT' ELSE o.currency END AS currency,o.measure_unit,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN o.raw_price*10 ELSE o.irr_per_kg END AS irr_per_kg,o.observed_at,o.recorded_at,s.product_name,s.specification,s.market,s.delivery,s.tax_basis,s.enabled,s.last_attempt_at,s.last_success_at,s.last_error,s.consecutive_failures
     FROM observations o JOIN sources s ON s.id=o.source_id
     WHERE s.enabled=1 AND o.observed_at=(SELECT MAX(o2.observed_at) FROM observations o2 WHERE o2.source_id=o.source_id)
     ORDER BY o.product_key,s.source_kind`).all();
    return json(r.results,200,cors);
   }
   if (u.pathname === '/public/sources' && request.method === 'GET') {
    const r = await env.DB.prepare("SELECT id,product_key,product_name,specification,source_kind,market,currency,measure_unit,delivery,tax_basis,CASE WHEN source_kind='ime' THEN selector ELSE NULL END AS external_symbol,enabled,last_attempt_at,last_success_at,last_error,consecutive_failures,interval_minutes FROM sources ORDER BY product_name").all();
    return json(r.results,200,cors);
   }
   if (u.pathname === '/public/observations' && request.method === 'GET') {
    const key=u.searchParams.get('product_key'); if(!key)return json({error:'product_key_required'},400,cors);
    const r=await env.DB.prepare(`SELECT o.id,o.source_id,o.product_key,o.source_kind,o.raw_price,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN 'IRT' ELSE o.currency END AS currency,o.measure_unit,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN o.raw_price*10 ELSE o.irr_per_kg END AS irr_per_kg,o.observed_at,o.recorded_at,s.product_name,s.specification,s.market FROM observations o JOIN sources s ON s.id=o.source_id WHERE o.product_key=? ORDER BY o.observed_at DESC LIMIT 1500`).bind(key).all();
    return json(r.results,200,cors);
   }
   if (u.pathname === '/public/events' && request.method === 'GET') {
    const r=await env.DB.prepare('SELECT id,product_key,source_id,old_price,new_price,change_pct,created_at FROM market_events ORDER BY created_at DESC LIMIT 100').all();
    return json(r.results,200,cors);
   }
   if (u.pathname === '/evidence/ingest' && request.method === 'POST') {
    // Only the machine service token may ingest; signed-in users cannot self-assert evidence.
    if (principal?.kind !== 'service') return deny();
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100)
     return json({error:'items_array_required_max_100'},400,cors);
    const allowedHosts=(env.ALLOWED_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    const normalized=body.items.map(item=>normalizeEvidence(item,{allowedHosts,now:now()}));
    const valid=normalized.filter(x=>x.ok).map(x=>x.evidence);
    if(valid.length){
     const statements=valid.map(item=>evidenceInsertStatement(env.DB,item));
     if(typeof env.DB.batch==='function')await env.DB.batch(statements);else for(const statement of statements)await statement.run();
    }
    await audit(env,principal,'evidence_ingest','market','batch',{accepted:valid.length,rejected:normalized.length-valid.length},request);
    return json({ok:true,accepted:valid.length,rejected:normalized.length-valid.length,items:normalized.map(x=>x.ok?{id:x.evidence.id,status:'candidate'}:{ok:false,reason:x.reason})},202,cors);
   }
   if (u.pathname === '/admin/evidence/feed-health' && request.method === 'GET') {
    if(!may('sources','edit'))return deny();
    const since=now()-24*60*60*1000;
    const [runs,summary]=await Promise.all([
     env.DB.prepare('SELECT id,feed_id,started_at,finished_at,status,fetched_items,candidate_count,inserted_count,error,duration_ms FROM evidence_feed_runs ORDER BY started_at DESC LIMIT 10').all(),
     env.DB.prepare('SELECT COUNT(*) AS runs,SUM(CASE WHEN status=\'success\' THEN 1 ELSE 0 END) AS successful,SUM(CASE WHEN status=\'error\' THEN 1 ELSE 0 END) AS failed,SUM(inserted_count) AS inserted,SUM(candidate_count) AS candidates FROM evidence_feed_runs WHERE started_at>=?').bind(since).first()
    ]);
    return json({runs:runs.results||[],latest:(runs.results||[])[0]||null,last_24h:{runs:Number(summary?.runs||0),successful:Number(summary?.successful||0),failed:Number(summary?.failed||0),inserted:Number(summary?.inserted||0),candidates:Number(summary?.candidates||0)}},200,cors);
   }
   if (u.pathname === '/admin/evidence' && request.method === 'GET') {
    if(!may('sources','edit'))return deny();
    const status=u.searchParams.get('status')||'candidate';
    if(!['candidate','verified','rejected'].includes(status))return json({error:'invalid_evidence_status'},400,cors);
    const limit=Math.min(100,Math.max(1,Number(u.searchParams.get('limit'))||50));
    const rows=await env.DB.prepare('SELECT id,product_key,domain,source_id,source_name,source_url,independence_group,observed_at,published_at,expires_at,numeric_value,unit,market_basis,confidence,payload_json,status,review_note,reviewed_by,reviewed_at,created_at FROM evidence_records WHERE status=? ORDER BY observed_at DESC LIMIT ?').bind(status,limit).all();
    return json((rows.results||[]).map(row=>({...row,payload:JSON.parse(row.payload_json||'{}'),payload_json:undefined})),200,cors);
   }
   if (u.pathname.startsWith('/evidence/') && u.pathname.endsWith('/review') && request.method === 'POST') {
    if(!may('sources','edit'))return deny();
    const id=decodeURIComponent(u.pathname.slice('/evidence/'.length,-'/review'.length));
    const body=await request.json().catch(()=>null);
    if(!body||!['verified','rejected'].includes(body.status))return json({error:'review_status_must_be_verified_or_rejected'},400,cors);
    const note=String(body.note||'').trim().slice(0,500);
    if(body.status==='rejected'&&!note)return json({error:'rejection_note_required'},400,cors);
    const result=await env.DB.prepare("UPDATE evidence_records SET status=?,review_note=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status='candidate'")
     .bind(body.status,note,principal.name,now(),id).run();
    if(result?.meta&&result.meta.changes===0)return json({error:'candidate_evidence_not_found'},404,cors);
    await audit(env,principal,'evidence_review','market',id,{status:body.status},request);
    return json({ok:true,id,status:body.status},200,cors);
   }
   if (u.pathname === '/public/evidence' && request.method === 'GET') {
    const key=u.searchParams.get('product_key'),domain=u.searchParams.get('domain');
    if(domain&&!['supply','demand','landed_cost','cross_commodity','event'].includes(domain))return json({error:'invalid_domain'},400,cors);
    const limit=Math.min(250,Math.max(1,Number(u.searchParams.get('limit'))||100));
    const where=["status='verified'","(expires_at IS NULL OR expires_at>?)"],args=[now()];
    if(key){where.unshift('product_key=?');args.unshift(key);}
    if(domain){where.push('domain=?');args.push(domain);}
    const rows=await env.DB.prepare(`SELECT id,product_key,domain,source_id,source_name,source_url,independence_group,observed_at,published_at,expires_at,numeric_value,unit,market_basis,confidence,payload_json,status,reviewed_at FROM evidence_records WHERE ${where.join(' AND ')} ORDER BY observed_at DESC LIMIT ?`)
     .bind(...args,limit).all();
    return json((rows.results||[]).map(row=>({...row,payload:JSON.parse(row.payload_json||'{}'),payload_json:undefined})),200,cors);
   }
   if (u.pathname === '/sources' && request.method === 'POST') {
    if (!may('sources','create')) return deny();
    const s = await request.json();
    if (!s.id || !s.product_key || !s.product_name || !s.url || !s.source_kind) return json({ error:'missing_required_fields' }, 400, cors);
    if (!['factory','ime','free_market','export','other'].includes(s.source_kind)) return json({error:'invalid_source_kind'},400,cors);
    if (!['IRR','IRT','USD','AED','EUR','CNY','INR','TRY','GBP'].includes(s.currency||'IRR')) return json({error:'invalid_currency'},400,cors);
    if (!['kg','ton'].includes(s.measure_unit||'kg')) return json({error:'invalid_measure_unit'},400,cors);
    if (!['auto','json','regex','selector'].includes(s.parser_mode||'auto')) return json({error:'invalid_parser_mode'},400,cors);
    if ((s.regex||'').length>300 || (s.json_path||'').length>200 || (s.selector||'').length>120) return json({error:'parser_config_too_long'},400,cors);
    validPublicUrl(s.url, (env.ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean));
    await env.DB.prepare(`INSERT INTO sources(id,product_key,product_name,specification,source_kind,market,url,parser_mode,selector,regex,json_path,currency,measure_unit,delivery,tax_basis,interval_minutes,enabled,created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)
     ON CONFLICT(id) DO UPDATE SET product_key=excluded.product_key,product_name=excluded.product_name,specification=excluded.specification,source_kind=excluded.source_kind,market=excluded.market,url=excluded.url,parser_mode=excluded.parser_mode,selector=excluded.selector,regex=excluded.regex,json_path=excluded.json_path,currency=excluded.currency,measure_unit=excluded.measure_unit,delivery=excluded.delivery,tax_basis=excluded.tax_basis,interval_minutes=excluded.interval_minutes,enabled=1`)
     .bind(s.id,s.product_key,s.product_name,s.specification||'',s.source_kind,s.market||'Iran',s.url,s.parser_mode||'auto',s.selector||null,s.regex||null,s.json_path||'price',s.currency||'IRR',s.measure_unit||'kg',s.delivery||'',s.tax_basis||'',Math.max(15,Number(s.interval_minutes)||15),now()).run();
    await audit(env, principal, 'source_save', 'sources', s.id, { product_key:s.product_key }, request);
    return json({ ok:true, id:s.id }, 201, cors);
   }
   if (u.pathname.startsWith('/sources/') && u.pathname.endsWith('/check') && request.method === 'POST') {
    if(!may('sources','check'))return deny();
    const id=decodeURIComponent(u.pathname.slice('/sources/'.length,-6).replace(/\/$/,''));
    const source=await env.DB.prepare('SELECT * FROM sources WHERE id=? AND enabled=1').bind(id).first();
    if(!source)return json({error:'source_not_found'},404,cors);
    const attempted=now();
    try {
     const body=await fetchSafe(source,env),price=parse(body,source);
     const { normalized }=await recordObservation(env,source,price,attempted);
     return json({ok:true,price,currency:source.currency,measure_unit:source.measure_unit,irr_per_kg:normalized,observed_at:attempted},200,cors);
    }catch(error){await recordFailure(env,id,error);return json({error:error.message||'source_check_failed'},502,cors);}
   }
   if (u.pathname.startsWith('/sources/') && request.method === 'PATCH') {
    if(!may('sources','edit'))return deny();
    const id=decodeURIComponent(u.pathname.slice('/sources/'.length)); const body=await request.json();
    if(body.enabled===false){await env.DB.prepare('UPDATE sources SET enabled=0 WHERE id=?').bind(id).run();await audit(env,principal,'source_disable','sources',id,{},request);return json({ok:true,id,enabled:false},200,cors);}
    return json({error:'unsupported_patch'},400,cors);
   }
   if (u.pathname === '/sources' && request.method === 'GET') {
    if (!may('sources','list')) return deny();
    const r = await env.DB.prepare('SELECT id,product_key,product_name,specification,source_kind,market,url,parser_mode,selector,regex,json_path,currency,measure_unit,delivery,tax_basis,interval_minutes,enabled,last_attempt_at,last_success_at,last_error,consecutive_failures FROM sources ORDER BY product_name').all();
    return json(r.results, 200, cors);
   }
   if (u.pathname === '/observations' && request.method === 'GET') {
    if (!may('market','view')) return deny();
    const key = u.searchParams.get('product_key'); if (!key) return json({ error:'product_key_required' }, 400, cors);
    const r = await env.DB.prepare(`SELECT o.id,o.source_id,o.product_key,o.source_kind,o.raw_price,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN 'IRT' ELSE o.currency END AS currency,o.measure_unit,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN o.raw_price*10 ELSE o.irr_per_kg END AS irr_per_kg,o.observed_at,o.recorded_at,o.response_hash,s.product_name,s.specification,s.market,s.delivery,s.tax_basis FROM observations o JOIN sources s ON s.id=o.source_id WHERE o.product_key=? ORDER BY o.observed_at DESC LIMIT 1000`).bind(key).all();
    return json(r.results, 200, cors);
   }
   if (u.pathname === '/events' && request.method === 'GET') {
    if(!may('market','view'))return deny();
    const r=await env.DB.prepare('SELECT * FROM market_events ORDER BY created_at DESC LIMIT 100').all();
    return json(r.results,200,cors);
   }
   if (u.pathname === '/compare' && request.method === 'GET') {
    if (!may('market','view')) return deny();
    const key = u.searchParams.get('product_key'); if (!key) return json({ error:'product_key_required' }, 400, cors);
    const r = await env.DB.prepare(`SELECT o.id,o.source_id,o.product_key,o.source_kind,o.raw_price,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN 'IRT' ELSE o.currency END AS currency,o.measure_unit,CASE WHEN s.currency='IRT' AND o.currency='IRR' AND s.url LIKE '%pivan.co/product-category/sheet/st37-sheet/%' THEN o.raw_price*10 ELSE o.irr_per_kg END AS irr_per_kg,o.observed_at,o.recorded_at,o.response_hash,s.product_name,s.specification,s.delivery,s.tax_basis FROM observations o JOIN sources s ON s.id=o.source_id WHERE o.product_key=? ORDER BY o.observed_at DESC LIMIT 100`).bind(key).all();
    return json(r.results, 200, cors);
   }
   return json({ error:'not_found' }, 404, cors);
  } catch (error) { const m = error?.message || 'internal_error'; const bad = CLIENT_ERRORS.has(m) || error instanceof SyntaxError; return json({ error: bad ? m : 'internal_error' }, bad ? 400 : 500, cors); }
 },
 async scheduled(event, env, ctx) {
  if (!env.DB) return;
  ctx.waitUntil((async () => {
   const time = now();
   // slack of 90s: cron ticks start slightly earlier than the previous attempt finished
   const { results = [] } = await env.DB.prepare("SELECT * FROM sources WHERE enabled=1 AND source_kind!='ime' AND (last_attempt_at IS NULL OR last_attempt_at <= ? - interval_minutes * 60000 + 90000) ORDER BY COALESCE(last_attempt_at,0) ASC LIMIT 20").bind(time).all();
   for (const source of results) {
    // claim atomically so overlapping cron runs do not duplicate observations
    const claim = await env.DB.prepare('UPDATE sources SET last_attempt_at=? WHERE id=? AND (last_attempt_at IS NULL OR last_attempt_at<=?)').bind(time, source.id, time - source.interval_minutes * 60000 + 90000).run();
    if (claim?.meta && claim.meta.changes === 0) continue;
    try {
     const body = await fetchSafe(source, env), price = parse(body, source);
     await recordObservation(env, source, price, now());
    } catch (error) { await recordFailure(env, source.id, error); }
   }
   // Public EIA headlines are candidate evidence only. Record each scheduled attempt
   // so operators can distinguish an empty feed from a failed fetch or D1 write.
   const feedStartedAt=now();
   const feedRun={status:'success',fetched_items:0,candidate_count:0,inserted_count:0,error:null};
   try {
    const configuredMap=env.EVIDENCE_PRODUCT_MAP ? JSON.parse(env.EVIDENCE_PRODUCT_MAP) : DEFAULT_EIA_PRODUCT_MAP;
    const productMap=Array.isArray(configuredMap) ? configuredMap : [];
    const {items,candidates}=await collectEiaFeed({productMap,now:now()});
    feedRun.fetched_items=items.length;
    feedRun.candidate_count=candidates.length;
    const allowedHosts=[...new Set([...(env.ALLOWED_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean),'www.eia.gov'])];
    const normalized=(await Promise.all(candidates.map(async item=>normalizeEvidence({...item,id:await evidenceId(item)},{allowedHosts,now:now()})))).filter(x=>x.ok).map(x=>x.evidence);
    if(normalized.length){
     const statements=normalized.map(item=>evidenceInsertStatement(env.DB,item));
     if(typeof env.DB.batch==='function'){
      const results=await env.DB.batch(statements);
      feedRun.inserted_count=results.reduce((sum,result)=>sum+Number(result?.meta?.changes||0),0);
     }else{
      for(const statement of statements){const result=await statement.run();feedRun.inserted_count+=Number(result?.meta?.changes||0);}
     }
    }
   } catch (error) {
    feedRun.status='error';
    feedRun.error=String(error?.message||error).slice(0,300);
    // Feed failures must not interrupt the existing price-source scheduler.
    console.error('eia_evidence_ingestion_failed',feedRun.error);
   } finally {
    try {
     const finishedAt=now();
     await env.DB.prepare('INSERT INTO evidence_feed_runs(id,feed_id,started_at,finished_at,status,fetched_items,candidate_count,inserted_count,error,duration_ms) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),'eia-today-in-energy',feedStartedAt,finishedAt,feedRun.status,feedRun.fetched_items,feedRun.candidate_count,feedRun.inserted_count,feedRun.error,Math.max(0,finishedAt-feedStartedAt)).run();
    } catch (telemetryError) {
     console.error('eia_feed_telemetry_write_failed',String(telemetryError?.message||telemetryError).slice(0,200));
    }
   }
  })());
 }
};
export { normalize, parse, selectorText, validPublicUrl };