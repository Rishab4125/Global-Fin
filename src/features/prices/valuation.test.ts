import { describe, expect, it } from "vitest";
import { pickValuations } from "./valuation";

const assets = [
  { id: "a", type: "equity" as const, name: "RELIANCE", isin: null },
  { id: "b", type: "fd" as const, name: "HDFC FD", isin: null },
  { id: "c", type: "equity" as const, name: "NOPRICE", isin: null },
  { id: "d", type: "equity_mf" as const, name: "Fund", isin: "INF879O01027" },
];
const priceRows = [
  { key: "nse:RELIANCE", price: 1383.4, prevPrice: 1382.6, asOf: "2026-11-30", source: "nse" },
  { key: "isin:INF879O01027", price: 97.78, prevPrice: null, asOf: "2026-11-30", source: "amfi" },
];

describe("pickValuations", () => {
  it("uses a market price where there is one and the newest manual value elsewhere", () => {
    const v = pickValuations(assets, priceRows, [
      { assetId: "b", value: 500000, asOf: "2026-06-01" },
      { assetId: "b", value: 540000, asOf: "2026-10-01" },
    ]);
    expect(v.get("a")).toEqual({ kind: "price", price: 1383.4, asOf: "2026-11-30", prevPrice: 1382.6, source: "nse" });
    expect(v.get("b")).toEqual({ kind: "manual", value: 540000, asOf: "2026-10-01" });
    expect(v.get("d")).toMatchObject({ kind: "price", source: "amfi" });
  });
  it("leaves a holding with neither a price nor a manual value out", () => {
    expect(pickValuations(assets, priceRows, []).has("c")).toBe(false);
  });
  it("falls back to a manual value for a listed holding with no price", () => {
    const v = pickValuations(assets, [], [{ assetId: "c", value: 1000, asOf: "2026-10-01" }]);
    expect(v.get("c")).toEqual({ kind: "manual", value: 1000, asOf: "2026-10-01" });
  });
});
