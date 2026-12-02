import { describe, expect, it } from "vitest";
import type { Lot } from "../../domain/fifo";
import type { RealisedRow, SaleEvent } from "../../domain/gains";
import { computeRealised } from "../../domain/gains";
import { buildPositions } from "./positions";
import { fyTax, simulatedSales, taxChangeIfSold, topTaxEvents } from "./tax";

const TODAY = "2026-12-02"; // FY 2026-27
const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number): Lot => ({ id, assetId, buyDate, qty, unitPrice, fees: 0, u: 1 });
const sale = (id: string, assetId: string, date: string, qty: number, price: number, allocations: { lotId: string; qty: number }[]): SaleEvent => ({
  kind: "sale", id, assetId, assetName: assetId, assetType: "equity", date, qty, price, fees: 0, applyTax: true, exemptRedemption: false, allocations, u: 1,
});
const price = (p: number) => ({ kind: "price" as const, price: p, asOf: "2026-11-30", prevPrice: null, source: "nse" as const });
const A = [{ id: "a", type: "equity" as const, name: "A" }, { id: "b", type: "equity" as const, name: "B" }];
const none = new Map<string, number>();

describe("fyTax", () => {
  it("adds up one year's gains, exemption used and tax from the engine's rows", () => {
    const lots = [lot("l1", "a", "2024-01-01", 100, 100), lot("l2", "b", "2026-05-01", 10, 100)];
    const events = [
      sale("s1", "a", "2026-06-01", 100, 300, [{ lotId: "l1", qty: 100 }]), // long-term gain 20,000
      sale("s2", "b", "2026-09-01", 10, 150, [{ lotId: "l2", qty: 10 }]), // short-term gain 500
    ];
    const t = fyTax(computeRealised(events, lots, 0.3), "2026-27");
    expect(t.ltcg).toBe(20000);
    expect(t.stcg).toBe(500);
    expect(t.exemptionTotal).toBe(125000);
    expect(t.exemptionUsed).toBe(20000);
    expect(t.exemptionLeft).toBe(105000);
    expect(t.tax).toBeCloseTo(500 * 0.2 * 1.04, 6); // only the short-term gain is taxed
    expect(fyTax(computeRealised(events, lots, 0.3), "2025-26").rows).toEqual([]);
  });
});

describe("taxChangeIfSold", () => {
  const lots = [lot("l1", "a", "2023-01-01", 1000, 100)];
  const positions = buildPositions(A, lots, none, none, new Map([["a", price(400)]]), TODAY);

  it("prices a pretend sale with the same exemption and rates as a real one", () => {
    const sim = simulatedSales(positions, lots, none, none, TODAY);
    expect(sim).toHaveLength(1);
    // Gain 3,00,000 long-term; 1,25,000 exempt; 1,75,000 at 12.5% plus cess.
    expect(taxChangeIfSold([], lots, 0.3, sim, TODAY)).toBeCloseTo(175000 * 0.125 * 1.04, 4);
  });

  it("counts exemption already used by real sales this year", () => {
    const more = [...lots, lot("l2", "b", "2023-01-01", 100, 100)];
    const real = sale("r1", "b", "2026-05-01", 100, 1100, [{ lotId: "l2", qty: 100 }]); // 1,00,000 long-term gain, exempt
    const sim = simulatedSales(positions, more, none, none, TODAY);
    // Only 25,000 of exemption is left, so 2,75,000 is taxed.
    expect(taxChangeIfSold([real], more, 0.3, sim, TODAY)).toBeCloseTo(275000 * 0.125 * 1.04, 4);
  });

  it("is zero with nothing to sell and skips holdings with no value", () => {
    expect(taxChangeIfSold([], lots, 0.3, [], TODAY)).toBe(0);
    const unvalued = buildPositions(A, lots, none, none, new Map(), TODAY);
    expect(simulatedSales(unvalued, lots, none, none, TODAY)).toEqual([]);
  });

  it("can limit the pretend sale to some holdings", () => {
    const two = [...lots, lot("l2", "b", "2023-01-01", 10, 100)];
    const ps = buildPositions(A, two, none, none, new Map([["a", price(400)], ["b", price(400)]]), TODAY);
    expect(simulatedSales(ps, two, none, none, TODAY, new Set(["b"])).map((e) => e.assetId)).toEqual(["b"]);
  });
});

describe("topTaxEvents", () => {
  const row = (id: string, gain: number, tax: number) => ({ id, gain, tax }) as unknown as RealisedRow;
  const rows = [row("a", 100, 10), row("b", 500, 50), row("c", -300, 0), row("d", 500, 20), row("e", -900, 0), row("f", 0, 0), row("g", 50, 50)];

  it("gains: most tax first, then biggest gain, limited, zero excluded", () => {
    const { shown, total } = topTaxEvents(rows, "gain", 3);
    expect(shown.map((r) => r.id)).toEqual(["b", "g", "d"]);
    expect(total).toBe(4);
  });

  it("losses: biggest loss first", () => {
    const { shown, total } = topTaxEvents(rows, "loss", 5);
    expect(shown.map((r) => r.id)).toEqual(["e", "c"]);
    expect(total).toBe(2);
  });

  it("is empty when nothing qualifies and does not change the input", () => {
    expect(topTaxEvents([], "gain", 5)).toEqual({ shown: [], total: 0 });
    const copy = [...rows];
    topTaxEvents(rows, "gain", 5);
    expect(rows).toEqual(copy);
  });
});
