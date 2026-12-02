import { describe, expect, it } from "vitest";
import type { Lot } from "../../domain/fifo";
import { computeRealised, type MiscEvent, type SaleEvent } from "../../domain/gains";
import { costsFor, earlySaleTax, MIN_COVERAGE } from "./costs";

const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number, platform: string, fees = 0, eventId?: string): Lot => ({
  id, assetId, buyDate, qty, unitPrice, fees, platform, eventId, u: 1,
});
const sale = (id: string, assetId: string, date: string, qty: number, price: number, allocations: { lotId: string; qty: number }[], fees = 0): SaleEvent => ({
  kind: "sale", id, assetId, assetName: assetId, assetType: "equity", date, qty, price, fees, applyTax: true, exemptRedemption: false, allocations, u: 1,
});
const misc = (date: string, brokerage: number): MiscEvent => ({
  kind: "misc", id: `m${date}`, entryType: "general", brokerage, assetType: "other", date, amount: 0, taxAdjusted: false, term: "STCG", note: "",
});

describe("costsFor", () => {
  const lots = [
    lot("a", "x", "2026-05-01", 10, 100, "Zerodha", 20), // 1,000 turnover, fee recorded
    lot("b", "x", "2026-06-01", 10, 100, "Zerodha"), //     1,000, no fee
    lot("c", "y", "2026-07-01", 5, 200, "Groww"), //        1,000, no fee
    lot("bonus", "x", "2026-08-01", 10, 0, "Zerodha", 0, "evt"), // a bonus lot is not a trade
    lot("old", "x", "2025-05-01", 10, 100, "Zerodha", 99), // another year
  ];

  it("totals turnover, trades and recorded fees by platform for one year", () => {
    const c = costsFor("2026-27", lots, [], []);
    expect(c.platforms.map((p) => p.platform)).toEqual(["Zerodha", "Groww"]); // by turnover
    expect(c.platforms[0]).toMatchObject({ trades: 2, recorded: 1, turnover: 2000, fees: 20 });
    expect(c.platforms[1]).toMatchObject({ trades: 1, recorded: 0, turnover: 1000, fees: 0 });
    expect(c).toMatchObject({ trades: 3, recorded: 1, turnover: 3000, fees: 20 });
  });

  it("gives no fee percentage when most trades have no fee recorded", () => {
    expect(costsFor("2026-27", lots, [], []).feePct).toBeNull(); // 1 of 3 trades
    const full = costsFor("2026-27", [lot("a", "x", "2026-05-01", 10, 100, "Zerodha", 5), lot("b", "x", "2026-05-02", 10, 100, "Zerodha", 5)], [], []);
    expect(full.feePct).toBeCloseTo((10 / 2000) * 100, 6);
    expect(MIN_COVERAGE).toBe(0.5);
  });

  it("adds sales, and splits one across the platforms its lots came from", () => {
    const two = [lot("p", "x", "2025-01-01", 10, 100, "Zerodha"), lot("q", "x", "2025-02-01", 10, 100, "Groww")];
    const s = sale("s", "x", "2026-09-01", 20, 150, [{ lotId: "p", qty: 10 }, { lotId: "q", qty: 10 }], 40);
    const c = costsFor("2026-27", two, [s], []);
    const z = c.platforms.find((p) => p.platform === "Zerodha")!;
    const g = c.platforms.find((p) => p.platform === "Groww")!;
    expect(z).toMatchObject({ trades: 0.5, turnover: 1500, fees: 20 });
    expect(g).toMatchObject({ trades: 0.5, turnover: 1500, fees: 20 });
    expect(c.fees).toBe(40);
    expect(c.turnover).toBe(3000);
    expect(c.trades).toBe(1);
  });

  it("counts brokerage typed on misc entries, in that year only", () => {
    const c = costsFor("2026-27", [], [], [misc("2026-06-01", 650), misc("2025-06-01", 100), misc("2026-07-01", 0)]);
    expect(c.platforms).toEqual([{ platform: "Misc entries", trades: 0, recorded: 0, turnover: 0, fees: 650 }]);
    expect(c.fees).toBe(650);
  });

  it("is empty for a year with nothing", () => {
    expect(costsFor("2020-21", lots, [], [])).toMatchObject({ platforms: [], fees: 0, turnover: 0, trades: 0, feePct: null });
  });
});

describe("earlySaleTax", () => {
  const lots = [lot("a", "x", "2026-03-01", 100, 100, "Zerodha"), lot("b", "y", "2023-01-01", 100, 100, "Zerodha")];

  it("is the gap between the short-term and long-term rate on gains made by selling early", () => {
    const early = sale("s1", "x", "2026-09-01", 100, 200, [{ lotId: "a", qty: 100 }]); // short-term gain 10,000
    const late = sale("s2", "y", "2026-09-02", 100, 200, [{ lotId: "b", qty: 100 }]); // long-term: not counted
    const rows = computeRealised([early, late], lots, 0.3);
    const r = earlySaleTax(rows, "2026-27", 0.3);
    expect(r.sales).toHaveLength(1);
    expect(r.total).toBeCloseTo((0.2 - 0.125) * 10000 * 1.04, 4); // 780
    expect(r.sales[0]).toMatchObject({ id: "s1", gain: 10000 });
  });

  it("ignores losses and other years", () => {
    const loss = sale("s3", "x", "2026-09-01", 100, 50, [{ lotId: "a", qty: 100 }]);
    expect(earlySaleTax(computeRealised([loss], lots, 0.3), "2026-27", 0.3).total).toBe(0);
    const early = sale("s1", "x", "2026-09-01", 100, 200, [{ lotId: "a", qty: 100 }]);
    expect(earlySaleTax(computeRealised([early], lots, 0.3), "2025-26", 0.3).total).toBe(0);
  });

  it("lists the biggest first", () => {
    const l2 = [lot("a", "x", "2026-03-01", 100, 100, "Z"), lot("c", "z", "2026-03-01", 100, 100, "Z")];
    const big = sale("big", "x", "2026-09-01", 100, 300, [{ lotId: "a", qty: 100 }]);
    const small = sale("small", "z", "2026-09-02", 100, 150, [{ lotId: "c", qty: 100 }]);
    const r = earlySaleTax(computeRealised([small, big], l2, 0.3), "2026-27", 0.3);
    expect(r.sales.map((s) => s.id)).toEqual(["big", "small"]);
  });
});
