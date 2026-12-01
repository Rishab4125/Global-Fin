import { describe, expect, it } from "vitest";
import type { CorporateAction } from "../../domain/corporateActions";
import type { Lot } from "../../domain/fifo";
import type { SaleEvent } from "../../domain/gains";
import { assetFlows, assetXirr, portfolioXirr } from "./returns";

const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number, fees = 0): Lot => ({ id, assetId, buyDate, qty, unitPrice, fees });
const sale = (assetId: string, date: string, qty: number, price: number, fees = 0): SaleEvent => ({
  kind: "sale", id: `s-${assetId}-${date}`, assetId, assetName: assetId, assetType: "equity", date, qty, price, fees,
  applyTax: true, exemptRedemption: false, allocations: [],
});
const div = (assetId: string, date: string, amount: number, tds = 0): CorporateAction => ({ id: `d-${date}`, assetId, type: "dividend", date, ratioNew: 1, ratioOld: 1, amount, tds, note: "" });

describe("assetFlows", () => {
  it("buys out, sales and net dividends in, today's value last", () => {
    const f = assetFlows("a", [lot("1", "a", "2025-01-01", 10, 100, 10)], [sale("a", "2025-06-01", 2, 120, 5)], [div("a", "2025-09-01", 50, 5)], 1000, "2026-01-01");
    expect(f).toEqual([
      { date: "2025-01-01", amount: -1010 },
      { date: "2025-06-01", amount: 235 },
      { date: "2025-09-01", amount: 45 },
      { date: "2026-01-01", amount: 1000 },
    ]);
  });
  it("leaves out another asset and an unvalued holding's final value", () => {
    const f = assetFlows("a", [lot("1", "a", "2025-01-01", 1, 100), lot("2", "b", "2025-01-01", 1, 999)], [], [], null, "2026-01-01");
    expect(f).toEqual([{ date: "2025-01-01", amount: -100 }]);
  });
});

describe("assetXirr", () => {
  it("is a percentage, and null under 90 days of history", () => {
    expect(assetXirr(assetFlows("a", [lot("1", "a", "2025-01-01", 10, 100)], [], [], 1100, "2026-01-01"))).toBeCloseTo(10, 3);
    expect(assetXirr(assetFlows("a", [lot("1", "a", "2026-11-01", 10, 100)], [], [], 1100, "2026-12-01"))).toBeNull();
  });
});

describe("portfolioXirr", () => {
  const lots = [lot("1", "stock", "2025-01-01", 10, 100), lot("2", "plot", "2020-01-01", 1, 1_000_000), lot("3", "sold", "2025-01-01", 10, 100), lot("4", "noval", "2025-01-01", 1, 5000)];
  const assets = [
    { id: "stock", type: "equity" as const },
    { id: "plot", type: "land" as const },
    { id: "sold", type: "equity" as const },
    { id: "noval", type: "equity" as const },
  ];
  it("skips real estate and unvalued holdings, and keeps fully sold assets", () => {
    const r = portfolioXirr(
      assets, lots, [sale("sold", "2026-01-01", 10, 90)], [],
      new Map([["stock", 1200], ["plot", 3_000_000]]), new Set(["stock", "plot", "noval"]), "2026-01-01",
    );
    // stock +20%, sold -10%: both cost 1000, end at 1200 and 900 => 2100 on 2000.
    expect(r).toBeCloseTo(5, 3);
  });
  it("is null when nothing can be valued", () => {
    expect(portfolioXirr(assets, lots, [], [], new Map(), new Set(["stock", "plot", "noval", "sold"]), "2026-01-01")).toBeNull();
  });
});
