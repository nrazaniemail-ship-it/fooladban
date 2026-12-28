import {describe,expect,it,vi} from "vitest";
import {buildMarketSearchIndex} from "../domain/market-search-index";
const market=[{id:"o1",source_id:"s1",product_key:"rebar",source_kind:"factory",raw_price:32000,currency:"IRT",measure_unit:"kg",irr_per_kg:32000,observed_at:1798329600000,recorded_at:1798329600000,product_name:"میلگرد",specification:"A3 سایز 16",market:"ایران"}];
const sources=[{id:"s1",product_key:"rebar",product_name:"کارخانه نمونه",source_kind:"factory",currency:"IRT",measure_unit:"kg",enabled:true}];
const events=[{id:"e1",product_key:"rebar",source_id:"s1",old_price:30000,new_price:32000,change_pct:6.66,created_at:1798329600000}];
describe("market API request diagnostics",()=>{
 it("turns a stalled endpoint into a visible timeout error",async()=>{const timeout=Object.assign(new Error("timed out"),{name:"TimeoutError"});vi.stubGlobal("fetch",vi.fn().mockRejectedValue(timeout));const {apiGet}=await import("./market-api");await expect(apiGet("/public/market")).rejects.toThrow("api_timeout_/public/market");vi.unstubAllGlobals();});
});
describe("live market search index",()=>{
 it("indexes prices, sources and recorded market events",()=>{const docs=buildMarketSearchIndex(market,sources,events);expect(docs).toHaveLength(3);expect(docs[0].kind).toBe("price");expect(docs[0].summary).toContain("۳۲٬۰۰۰");expect(docs[1].sourceName).toBe("کارخانه نمونه");expect(docs[2].kind).toBe("event");});
 it("preserves product key and observation timestamp for ranking",()=>{const docs=buildMarketSearchIndex(market,sources,events);expect(docs[0].productKey).toBe("rebar");expect(docs[0].observedAt).toBe("2026-12-27T00:00:00.000Z");});
});
