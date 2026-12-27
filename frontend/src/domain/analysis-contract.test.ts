import {describe,expect,it} from "vitest";
import {evaluateDecisionGate} from "./analysis-contract";
const now=Date.parse("2026-12-27T00:00:00Z");
const valid={coverage:.9,independentSources:3,priceObservedAt:"2026-12-26T20:00:00Z",conflictDetected:false,verifiedEvidenceCount:2,modelBacktestPassed:true,confidence:.8};
describe("evidence-first decision gate",()=>{
 it("allows only a fully qualified evidence packet",()=>expect(evaluateDecisionGate(valid,now).status).toBe("READY"));
 it("fails closed when evidence is insufficient",()=>expect(evaluateDecisionGate({...valid,coverage:.4},now).status).toBe("NO_SIGNAL"));
 it("blocks conflicting evidence",()=>expect(evaluateDecisionGate({...valid,conflictDetected:true},now).status).toBe("CONFLICTED"));
 it("blocks stale price inputs",()=>expect(evaluateDecisionGate({...valid,priceObservedAt:"2026-12-20T00:00:00Z"},now).status).toBe("STALE"));
});
