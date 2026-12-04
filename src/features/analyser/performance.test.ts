import { describe, expect, it } from "vitest";
import type { Lot } from "../../domain/fifo";
import type { SaleEvent } from "../../domain/gains";
import type { AssetTypeId } from "../../domain/taxRules";
import type { Valuation } from "../prices/valuation";
import { buildAllocation, profileOf } from "./allocation";
import { categoryRows, concentration, contributors, rankCategories, type CategoryRow } from "./performance";
import { buildPositions } from "./positions";

const TODAY = "2026-12-02";
const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number): Lot => ({ id, assetId, buyDate, qty, unitPrice, fees: 0, u: 1 });
const price = (p: number) => ({ kind: "price" as const, price: p, asOf: "2026-11-30", prevPrice: null, source: "nse" as const });
const manual = (v: number) => ({ kind: "manual" as const, value: v, asOf: "2026-10-01" });
type A = { id: string; type: AssetTypeId; name: string };
const none = new Map<string, number>();

const assets: A[] = [
  { id: "s1", type: "equity", name: "STOCK1" },
  { id: "s2", type: "equity", name: "STOCK2" },
  { id: "mf", type: "equity_mf", name: "FUND" },
  { id: "gold", type: "gold_physical", name: "Coin" },
  { id: "fd", type: "fd", name: "FD" },
  { id: "plot", type: "land", name: "Plot" },
  { id: "btc", type: "crypto", name: "BTC" },
  { id: "bare", type: "equity", name: "NOPRICE" },
];
const lots = [
  lot("l1", "s1", "2024-01-01", 100, 100), // cost 10,000
  lot("l2", "s2", "2024-01-01", 100, 100), // cost 10,000
  lot("l3", "mf", "2024-01-01", 100, 100), // cost 10,000
  lot("l4", "gold", "2024-01-01", 10, 1000), // cost 10,000
  lot("l5", "fd", "2024-01-01", 1, 50000),
  lot("l6", "plot", "2020-01-01", 1, 1000000),
  lot("l7", "btc", "2024-01-01", 1, 5000),
  lot("l8", "bare", "2024-01-01", 5, 100),
];
const valuations = new Map<string, Valuation>([
  ["s1", price(200)], // 20,000: +10,000
  ["s2", price(50)], // 5,000: -5,000
  ["mf", price(150)], // 15,000
  ["gold", price(1200)], // 12,000
  ["fd", manual(55000)],
  ["plot", manual(2000000)],
  ["btc", price(8000)],
]);
const positions = buildPositions(assets, lots, none, none, valuations, TODAY);

describe("categoryRows", () => {
  const rows = categoryRows(positions, assets, lots, [], [], TODAY);
  const row = (c: string) => rows.find((r) => r.category === c)!;

  it("works out invested, value, gain and return % per category, over valued holdings only", () => {
    expect(row("Stocks & ETFs")).toMatchObject({ holdings: 2, invested: 20000, value: 25000, gain: 5000 });
    expect(row("Stocks & ETFs").returnPct).toBeCloseTo(25, 6);
    expect(row("Mutual Funds")).toMatchObject({ invested: 10000, value: 15000 });
    // The unpriced stock is in no category total.
    expect(rows.flatMap((r) => r.holdings).reduce((s, n) => s + n, 0)).toBe(positions.filter((p) => p.value !== null).length);
  });

  it("gives an annualised return from the dates of the flows, and none for real estate", () => {
    expect(row("Mutual Funds").xirr).not.toBeNull();
    expect(row("Mutual Funds").xirr as number).toBeGreaterThan(0);
    expect(row("Real Estate").xirr).toBeNull();
  });

  it("shares add up to 100 across valued holdings", () => {
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(100, 6);
  });

  it("counts realised sales in a category's XIRR", () => {
    const sale: SaleEvent = {
      kind: "sale", id: "x", assetId: "s1", assetName: "STOCK1", assetType: "equity", date: "2025-01-01", qty: 0, price: 0, fees: 0,
      applyTax: true, exemptRedemption: false, allocations: [],
    };
    const withSale = categoryRows(positions, assets, lots, [{ ...sale, qty: 10, price: 300 }], [], TODAY).find((r) => r.category === "Stocks & ETFs")!;
    expect(withSale.xirr).not.toBe(row("Stocks & ETFs").xirr);
  });
});

describe("contributors", () => {
  it("lists the biggest gains and losses in rupees with return %", () => {
    const c = contributors(positions);
    expect(c.top[0]).toMatchObject({ name: "Plot", gain: 1000000 });
    expect(c.bottom).toEqual([{ assetId: "s2", name: "STOCK2", gain: -5000, returnPct: -50 }]);
    expect(c.top.length).toBeLessThanOrEqual(3);
  });
});

describe("concentration", () => {
  it("leaves real estate out and reports the top-5 share and the largest holding", () => {
    const c = concentration(positions);
    // 20,000 + 5,000 + 15,000 + 12,000 + 55,000 + 8,000 = 1,15,000
    expect(c.total).toBe(115000);
    expect(c.largest?.name).toBe("FD");
    expect(c.largest?.share).toBeCloseTo((55000 / 115000) * 100, 6);
    expect(c.top5Share).toBeCloseTo(((55000 + 20000 + 15000 + 12000 + 8000) / 115000) * 100, 6);
    expect(c.equityHoldings).toBe(3);
  });
  it("is empty with nothing valued", () => {
    expect(concentration([])).toEqual({ total: 0, top5Share: 0, largest: null, equityHoldings: 0 });
  });
});

describe("allocation", () => {
  it("measures the mix of investments against the profile and flags 10-point gaps", () => {
    const a = buildAllocation(positions, "Balanced");
    // Equity 20,000 + 5,000 + 15,000 = 40,000 of 1,15,000; debt 55,000; gold 12,000; crypto 8,000.
    expect(a.total).toBe(115000);
    const equity = a.rows.find((r) => r.bucket === "Equity")!;
    expect(equity.actual).toBeCloseTo((40000 / 115000) * 100, 6);
    expect(equity.target).toBe(50);
    expect(equity.flagged).toBe(true); // 34.8 vs 50
    expect(a.rows.find((r) => r.bucket === "Gold")!.flagged).toBe(false); // 10.4 vs 15
    expect(a.excludedValue).toBe(2000000); // the plot
  });
  it("changes the targets with the profile and falls back to Balanced", () => {
    expect(buildAllocation(positions, "Aggressive").rows.find((r) => r.bucket === "Equity")!.target).toBe(70);
    expect(profileOf("nonsense")).toBe("Balanced");
    expect(profileOf("Aggressive")).toBe("Aggressive");
  });
  it("is all zeros with nothing valued", () => {
    const a = buildAllocation([], "Balanced");
    expect(a.total).toBe(0);
    expect(a.rows.every((r) => r.actual === 0 && !r.flagged)).toBe(true);
  });
});

describe("rankCategories", () => {
  const row = (category: string, value: number, returnPct: number | null, xirr: number | null, gain = 0): CategoryRow => ({
    category, holdings: 1, invested: value, value, gain, returnPct, xirr, share: 0,
  });
  const rows = [row("Stocks", 500, 10, 12, 50), row("Funds", 300, 30, 9, 90), row("Property", 900, 5, null, 400), row("Crypto", 100, 40, 25, 40)];

  it("ranks by XIRR and lists categories without one apart", () => {
    const r = rankCategories(rows, "xirr");
    expect(r.ranked.map((x) => [x.category, x.rank])).toEqual([["Crypto", 1], ["Stocks", 2], ["Funds", 3]]);
    expect(r.unranked.map((x) => x.category)).toEqual(["Property"]);
    expect(r.fellBack).toBe(false);
  });

  it("ranks by Return % when asked", () => {
    expect(rankCategories(rows, "return").ranked.map((x) => x.category)).toEqual(["Crypto", "Funds", "Stocks", "Property"]);
  });

  it("sorts by gain but never numbers it", () => {
    const r = rankCategories(rows, "gain");
    expect(r.ranked.map((x) => x.category)).toEqual(["Property", "Funds", "Stocks", "Crypto"]);
    expect(r.ranked.every((x) => x.rank === null)).toBe(true);
    expect(r.unranked).toEqual([]);
  });

  it("falls back to Return % when no category has an XIRR", () => {
    const r = rankCategories(rows.map((x) => ({ ...x, xirr: null })), "xirr");
    expect(r.fellBack).toBe(true);
    expect(r.measure).toBe("return");
    expect(r.ranked[0].category).toBe("Crypto");
  });

  it("breaks ties with the larger category first and handles no rows", () => {
    const tie = rankCategories([row("Small", 100, 5, 10), row("Big", 900, 5, 10)], "xirr");
    expect(tie.ranked.map((x) => x.category)).toEqual(["Big", "Small"]);
    expect(rankCategories([], "xirr")).toEqual({ ranked: [], unranked: [], measure: "xirr", fellBack: false });
  });
});
