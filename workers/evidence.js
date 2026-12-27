const DOMAINS = new Set(['supply','demand','landed_cost','cross_commodity','event']);
const MAX_PAYLOAD_BYTES = 16000;
function text(value, max=240) { return String(value ?? '').trim().slice(0,max); }
function timestamp(value) {
 const n=Number(value);
 return Number.isSafeInteger(n) && n>0 ? n : null;
}
export function normalizeEvidence(raw, {allowedHosts=[], now=Date.now()}={}) {
 if(!raw || typeof raw!=='object' || Array.isArray(raw)) return {ok:false,reason:'invalid_record'};
 const productKey=text(raw.product_key,100), domain=text(raw.domain,40);
 if(!productKey) return {ok:false,reason:'product_key_required'};
 if(!DOMAINS.has(domain)) return {ok:false,reason:'invalid_domain'};
 const sourceId=text(raw.source_id,120), sourceName=text(raw.source_name,160), independenceGroup=text(raw.independence_group,120);
 if(!sourceId||!sourceName||!independenceGroup) return {ok:false,reason:'source_identity_required'};
 let url;
 try { url=new URL(String(raw.source_url||'')); } catch { return {ok:false,reason:'invalid_source_url'}; }
 const hosts=allowedHosts.map(x=>String(x).trim().toLowerCase().replace(/^www\\./,'')).filter(Boolean);
 if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443'||!hosts.includes(url.hostname.toLowerCase().replace(/^www\\./,''))) return {ok:false,reason:'source_url_not_allowlisted'};
 const observedAt=timestamp(raw.observed_at);
 if(!observedAt||observedAt>now+5*60*1000) return {ok:false,reason:'invalid_observed_at'};
 const publishedAt=raw.published_at==null?null:timestamp(raw.published_at);
 const expiresAt=raw.expires_at==null?null:timestamp(raw.expires_at);
 if(raw.published_at!=null&&!publishedAt||raw.expires_at!=null&&!expiresAt) return {ok:false,reason:'invalid_evidence_time'};
 if(expiresAt&&expiresAt<=observedAt) return {ok:false,reason:'expiry_before_observation'};
 const confidence=Number(raw.confidence);
 if(!Number.isFinite(confidence)||confidence<0||confidence>1) return {ok:false,reason:'invalid_confidence'};
 const numericValue=raw.numeric_value==null?null:Number(raw.numeric_value);
 if(raw.numeric_value!=null&&!Number.isFinite(numericValue)) return {ok:false,reason:'invalid_numeric_value'};
 const payload=raw.payload==null?{}:raw.payload;
 if(!payload||typeof payload!=='object'||Array.isArray(payload)) return {ok:false,reason:'invalid_payload'};
 let payloadJson;
 try { payloadJson=JSON.stringify(payload); } catch { return {ok:false,reason:'invalid_payload'}; }
 if(new TextEncoder().encode(payloadJson).length>MAX_PAYLOAD_BYTES) return {ok:false,reason:'payload_too_large'};
 return {ok:true,evidence:{
  id:text(raw.id,120)||crypto.randomUUID(),product_key:productKey,domain,source_id:sourceId,source_name:sourceName,
  source_url:url.href,independence_group:independenceGroup,observed_at:observedAt,published_at:publishedAt,
  expires_at:expiresAt,numeric_value:numericValue,unit:text(raw.unit,40),market_basis:text(raw.market_basis,120),
  confidence,payload_json:payloadJson,status:'candidate',created_at:now
 }};
}
export function evidenceInsertStatement(db,e) {
 return db.prepare(`INSERT OR IGNORE INTO evidence_records
 (id,product_key,domain,source_id,source_name,source_url,independence_group,observed_at,published_at,expires_at,numeric_value,unit,market_basis,confidence,payload_json,status,created_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'candidate',?)`).bind(
  e.id,e.product_key,e.domain,e.source_id,e.source_name,e.source_url,e.independence_group,e.observed_at,
  e.published_at,e.expires_at,e.numeric_value,e.unit,e.market_basis,e.confidence,e.payload_json,e.created_at
 );
}
export { DOMAINS };
