import { describe, expect, it } from "vitest";
import { expandQuery, normalizePersian, searchDocuments } from "./intelligent-search";

describe("Persian steel search", () => {
  it("normalizes Arabic/Persian characters, digits and half spaces", () => {
    expect(normalizePersian("قيمتِ میلگرد ۱۲")).toBe("قیمت میلگرد 12");
  });
  it("expands steel-domain synonyms", () => {
    expect(expandQuery("قراضه")).toContain("scrap");
    expect(expandQuery("شمش")).toContain("billet");
  });
  it("ranks verified, trusted and fresh documents higher", () => {
    const now = Date.parse("2026-12-27T00:00:00Z");
    const docs = [
      { id:"old", kind:"price" as const, title:"قیمت میلگرد", sourceTrust:.4, verified:false, observedAt:"2026-10-01T00:00:00Z" },
      { id:"fresh", kind:"price" as const, title:"قیمت میلگرد", sourceTrust:.95, verified:true, observedAt:"2026-12-26T00:00:00Z" }
    ];
    expect(searchDocuments("میلگرد", docs, { now })[0].document.id).toBe("fresh");
  });
  it("excludes explicitly unverified evidence by default", () => {
    const docs = [{ id:"candidate", kind:"event" as const, title:"توقف تولید فولاد", verified:false }];
    expect(searchDocuments("توقف تولید", docs)).toHaveLength(0);
    expect(searchDocuments("توقف تولید", docs, { includeUnverified:true })).toHaveLength(1);
  });
});
