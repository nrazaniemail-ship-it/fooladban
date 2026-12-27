import {describe,expect,it} from "vitest";
import {analyzePriceHistory} from "./price-history-analysis";
const now=Date.parse("2026-12-27T12:00:00Z");
function row(id:string,source:string,price:number,time:number){return{id,source_id:source,product_key:"rebar",source_kind:"factory",raw_price:price,currency:"IRT",measure_unit:"kg",irr_per_kg:price*10,observed_at:time,recorded_at:time,product_name:"میلگرد"};}
describe("source-separated historical price analysis",()=>{
 it("sorts observations and computes movement and volatility per source",()=>{const result=analyzePriceHistory([row("3","a",120,now-1000),row("1","a",100,now-3000),row("2","a",110,now-2000)],now);expect(result).toHaveLength(1);expect(result[0].count).toBe(3);expect(result[0].pctChange).toBeCloseTo(9.09,1);expect(result[0].trend).toBe("up");expect(result[0].basis).toContain("نرمال‌شده");});
 it("never mixes different sources into one price series",()=>{const result=analyzePriceHistory([row("1","a",100,now-2000),row("2","b",500,now-1000)],now);expect(result).toHaveLength(2);expect(result.map(x=>x.sourceId).sort()).toEqual(["a","b"]);});
 it("flags insufficient history and stale series instead of forecasting",()=>{const short=analyzePriceHistory([row("1","a",100,now-1000),row("2","a",101,now-500)],now);expect(short[0].status).toBe("INSUFFICIENT_HISTORY");const stale=analyzePriceHistory([row("1","a",100,now-100*60*60*1000)],now);expect(stale[0].status).toBe("STALE");});
 it("deduplicates repeated source timestamps",()=>{const result=analyzePriceHistory([row("1","a",100,now-1000),row("2","a",101,now-1000)],now);expect(result[0].count).toBe(1);});
});
