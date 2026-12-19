import { describe, expect, it } from "vitest";
import { compactCodeSearch, formatCardFitments, isHiddenOwnCode, oemSearchKeys, productImageUrl, stemToken } from "./index";

describe("stemToken", () => {
  it("strips common Turkish suffixes", () => {
    expect(stemToken("diski")).toBe("disk");
    expect(stemToken("DİSKİ")).toBe("disk");
    expect(stemToken("balatası")).toBe("balata");
    expect(stemToken("balatasi")).toBe("balata");
    expect(stemToken("filtresi")).toBe("filtre");
    expect(stemToken("hortumu")).toBe("hortum");
    expect(stemToken("balataları")).toBe("balata");
  });

  it("keeps vehicle names and short words intact", () => {
    expect(stemToken("qashqai")).toBe("qashqai");
    expect(stemToken("megane")).toBe("megane");
    expect(stemToken("fren")).toBe("fren");
    expect(stemToken("clio")).toBe("clio");
    expect(stemToken("mini")).toBe("mini");
  });
});

describe("productImageUrl", () => {
  it("uses product image first", () => {
    expect(productImageUrl("/p.jpg", "/t.jpg", "/g.svg")).toBe("/p.jpg");
  });
  it("falls back to tenant placeholder", () => {
    expect(productImageUrl(null, "/t.jpg", "/g.svg")).toBe("/t.jpg");
  });
  it("falls back to global placeholder", () => {
    expect(productImageUrl(undefined, null, "/g.svg")).toBe("/g.svg");
  });
});

describe("formatCardFitments", () => {
  it("groups extra models of the same brand", () => {
    const { items, extra } = formatCardFitments([
      { brandName: "Toyota", brandSlug: "toyota", modelName: "Hilux", modelSlug: "hilux", modelSort: 1 },
      { brandName: "Toyota", brandSlug: "toyota", modelName: "Corolla", modelSlug: "corolla", modelSort: 2 },
      { brandName: "Toyota", brandSlug: "toyota", modelName: "Hilux", modelSlug: "hilux" },
    ]);
    expect(items.map((i) => i.label)).toEqual(["Toyota Hilux", "Corolla"]);
    expect(items[0]?.href).toBe("/toyota/hilux");
    expect(extra).toBe(0);
  });

  it("caps visible pairs and reports extras", () => {
    const { items, extra } = formatCardFitments(
      [
        { brandName: "Toyota", brandSlug: "toyota", brandSort: 1, modelName: "Hilux", modelSlug: "hilux" },
        { brandName: "Honda", brandSlug: "honda", brandSort: 2, modelName: "Civic", modelSlug: "civic" },
        { brandName: "Mazda", brandSlug: "mazda", brandSort: 3, modelName: "3", modelSlug: "3" },
        { brandName: "Ford", brandSlug: "ford", brandSort: 4, modelName: "Focus", modelSlug: "focus" },
      ],
      3,
    );
    expect(items.map((i) => i.label)).toEqual(["Toyota Hilux", "Honda Civic", "Mazda 3"]);
    expect(extra).toBe(1);
  });
});

describe("oemSearchKeys", () => {
  it("splits dash-joined OEM pairs and keeps the whole", () => {
    expect(oemSearchKeys("31690986-32296297")).toEqual(["3169098632296297", "31690986", "32296297"]);
  });
  it("does not split short dashed segments", () => {
    expect(oemSearchKeys("1K0-615-301")).toEqual(["1K0615301"]);
  });
  it("handles a single number and ignores short words", () => {
    expect(oemSearchKeys("32296297")).toEqual(["32296297"]);
    expect(oemSearchKeys("fren")).toEqual([]);
  });
});

describe("compactCodeSearch", () => {
  it("offers the first group of a number typed without spaces", () => {
    const r = compactCodeSearch("bk216d315ba");
    expect(r?.code).toBe("BK216D315BA");
    expect(r?.words).toContain("BK21");
  });
  it("handles partly spaced numbers and a leading Mercedes letter", () => {
    expect(compactCodeSearch("BK21 6D315BA")?.code).toBe("BK216D315BA");
    expect(compactCodeSearch("A0004201720")?.words).toContain("000");
  });
  it("ignores ordinary searches", () => {
    expect(compactCodeSearch("fren balatası")).toBeNull();
    expect(compactCodeSearch("golf 2012 1.6")).toBeNull();
    expect(compactCodeSearch("BK21")).toBeNull();
  });
});

describe("isHiddenOwnCode", () => {
  it("KYB'nin kendi parça numarasını gizler, gerçek OEM'i göstermez", () => {
    expect(isHiddenOwnCode("KYB", "KYB 344811", "344811")).toBe(true);
    expect(isHiddenOwnCode("kyb", "KYB 344811", "344811")).toBe(true);
    expect(isHiddenOwnCode("KYB", "KYB 344811", "4853080501")).toBe(false);
  });
  it("diğer markalara dokunmaz", () => {
    expect(isHiddenOwnCode("GVA", "GVA 3443210", "3443210")).toBe(false);
    expect(isHiddenOwnCode(null, "X 12345", "12345")).toBe(false);
  });
});
