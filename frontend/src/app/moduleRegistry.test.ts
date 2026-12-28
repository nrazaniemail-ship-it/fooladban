import { describe, expect, it } from "vitest";
import { canonicalRoute, modules, moduleByKey } from "./moduleRegistry";
describe("Fooladban module registry",()=>{
 it("keeps all business domains under one module registry",()=>expect(modules.map(x=>x.key)).toEqual(["intelligence","procurement","sales","supply-chain"]));
 it("marks only the implemented intelligence center as active",()=>expect(modules.filter(x=>x.status==="active").map(x=>x.key)).toEqual(["intelligence"]));
 it("preserves legacy deep links",()=>{expect(canonicalRoute("/intelligence/search")).toBe("/modules/intelligence/search");expect(canonicalRoute("/evidence/review")).toBe("/modules/intelligence/evidence");});
 it("does not resolve unknown modules",()=>expect(moduleByKey("unknown")).toBeUndefined());
});
