import {describe,expect,it} from "vitest";
import {buildEvidenceSearchIndex} from "./evidence-search-index";
const row={id:"ev-1",product_key:"rebar",domain:"supply" as const,source_id:"s1",source_name:"بورس کالای ایران",source_url:"https://ime.co.ir/report",independence_group:"ime",observed_at:1798401600000,published_at:null,expires_at:null,numeric_value:12000,unit:"تن",market_basis:"عرضه فیزیکی",confidence:.92,payload:{title:"عرضه شمش فولادی",summary:"اطلاعیه عرضه در تالار صنعتی"},status:"verified" as const};
describe("verified evidence search index",()=>{
 it("indexes verified evidence with provenance, confidence and timestamp",()=>{const docs=buildEvidenceSearchIndex([row]);expect(docs).toHaveLength(1);expect(docs[0].kind).toBe("evidence");expect(docs[0].title).toContain("عرضه شمش");expect(docs[0].summary).toContain("۱۲٬۰۰۰");expect(docs[0].sourceName).toBe("بورس کالای ایران");expect(docs[0].verified).toBe(true);expect(docs[0].evidenceConfidence).toBe(.92);expect(docs[0].sourceTrust).toBeUndefined();});
 it("never indexes evidence that is not verified",()=>{expect(buildEvidenceSearchIndex([{...row,status:"candidate" as const}])).toHaveLength(0);});
});
