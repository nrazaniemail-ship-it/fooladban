const base=(process.env.API_URL||"https://fooladban-steel-api.n-razaniemail.workers.dev").replace(/\/+$/, "");
const origin=process.env.APP_ORIGIN||"https://nrazaniemail-ship-it.github.io";
async function get(path){
 const response=await fetch(base+path,{headers:{accept:"application/json",origin},signal:AbortSignal.timeout(25000)});
 const allow=response.headers.get("access-control-allow-origin");
 if(allow!==origin)throw new Error(path+"_cors_mismatch_"+String(allow));
 if(!response.ok){
  const body=(await response.text()).replace(/[\\r\\n\\t]+/g," ").slice(0,240);
  throw new Error(path+"_http_"+response.status+(body?"_body_"+body:""));
 }
 return response.json();
}
const health=await get("/health");
if(health.ok!==true)throw new Error("api_health_not_ok");
// Keep public D1 reads sequential to avoid a burst of simultaneous row reads on the free tier.
const market=await get("/public/market");
const sources=await get("/public/sources");
const events=await get("/public/events");
const evidenceKey=market[0]?.product_key||sources[0]?.product_key;
const evidence=evidenceKey?await get("/public/evidence?product_key="+encodeURIComponent(evidenceKey)):[];
if(!Array.isArray(market)||!Array.isArray(sources)||!Array.isArray(events)||!Array.isArray(evidence))throw new Error("public_api_response_must_be_array");
for(const row of market){for(const key of ["id","source_id","product_key","raw_price","currency","measure_unit","observed_at"])if(row[key]===undefined||row[key]===null)throw new Error("market_missing_"+key);}
for(const row of sources){for(const key of ["id","product_key","product_name","enabled"])if(row[key]===undefined||row[key]===null)throw new Error("source_missing_"+key);}
let historyRows=0;if(market[0]?.product_key){const history=await get("/public/observations?product_key="+encodeURIComponent(market[0].product_key));if(!Array.isArray(history))throw new Error("observations_must_be_array");historyRows=history.length;}
console.log(JSON.stringify({ok:true,api:base,market_rows:market.length,sources:sources.length,events:events.length,verified_evidence:evidence.length,history_rows:historyRows,cors_origin:origin},null,2));
