import { describe, expect, it } from "vitest";
import { priceTarget, symbolOf } from "./keys";

describe("priceTarget", () => {
  it("looks funds up by ISIN only", () => {
    expect(priceTarget({ type: "equity_mf", name: "Parag Parikh Flexi Cap", isin: "inf879o01027" })).toEqual({
      source: "amfi",
      keys: ["isin:INF879O01027"],
      isin: "INF879O01027",
      symbol: null,
    });
    expect(priceTarget({ type: "debt_mf", name: "Some fund", isin: null })).toBeNull();
  });
  it("tries ISIN then symbol for stocks and ETFs", () => {
    expect(priceTarget({ type: "equity", name: "Tata Steel", isin: "INE081A01020" })?.keys).toEqual(["isin:INE081A01020", "nse:TATASTEEL"]);
    expect(priceTarget({ type: "gold_etf", name: "GOLDBEES", isin: null })?.keys).toEqual(["nse:GOLDBEES"]);
  });
  it("has no target for unpriced types", () => {
    for (const type of ["fd", "rd", "ppf_epf", "land", "gold_physical", "crypto", "other"] as const) {
      expect(priceTarget({ type, name: "x", isin: null })).toBeNull();
    }
  });
  it("normalises symbols", () => {
    expect(symbolOf(" m&m ")).toBe("M&M");
  });
});
