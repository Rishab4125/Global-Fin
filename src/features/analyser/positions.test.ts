import { describe, expect, it } from "vitest";
import type { Lot } from "../../domain/fifo";
import type { Valuation } from "../prices/valuation";
import { buildPositions } from "./positions";

const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number, fees = 0, u = 1): Lot => ({ id, assetId, buyDate, qty, unitPrice, fees, u });
const assets = [
  { id: "rel", type: "equity" as const, name: "RELIANCE" },
  { id: "fd", type: "fd" as const, name: "HDFC FD" },
  { id: "none", type: "equity" as const, name: "NOPRICE" },
];
const price = (p: number): Valuation => ({ kind: "price", price: p, asOf: "2026-11-30", prevPrice: null, source: "nse" });
const noSales = new Map<string, number>();
const noUnits = new Map<string, number>();

describe("buildPositions", () => {
  it("values each lot at today's price and marks its tax term", () => {
    const lots = [lot("b", "rel", "2025-12-10", 10, 2000), lot("a", "rel", "2023-01-01", 10, 1500)];
    const [p] = buildPositions(assets, lots, noSales, noUnits, new Map([["rel", price(2500)]]), "2026-12-02");
    expect(p.lots.map((l) => l.lotId)).toEqual(["a", "b"]); // oldest first
    expect(p.qty).toBe(20);
    expect(p.lots[0]).toMatchObject({ cost: 15000, value: 25000, gain: 10000, term: { kind: "long" } });
    expect(p.lots[1]).toMatchObject({ cost: 20000, gain: 5000, term: { kind: "short", daysToLong: 9 } });
    expect(p.gain).toBe(15000);
  });

  it("uses only what is left after sales, and counts fees in cost", () => {
    const lots = [lot("a", "rel", "2023-01-01", 10, 1500, 100)];
    const [p] = buildPositions(assets, lots, new Map([["a", 4]]), noUnits, new Map([["rel", price(2000)]]), "2026-12-02");
    expect(p.qty).toBe(6);
    expect(p.cost).toBe(6 * (1500 + 10)); // fees follow the units
    expect(p.value).toBe(12000);
  });

  it("works in today's units after a split", () => {
    const lots = [lot("a", "rel", "2023-01-01", 10, 1500, 0, 1)];
    const [p] = buildPositions(assets, lots, noSales, new Map([["rel", 5]]), new Map([["rel", price(300)]]), "2026-12-02");
    expect(p.qty).toBe(50);
    expect(p.value).toBe(15000);
    expect(p.cost).toBe(15000);
  });

  it("spreads a manual value over the units and leaves an unvalued holding without a price", () => {
    const lots = [lot("f", "fd", "2025-04-01", 1, 500000), lot("n", "none", "2024-01-01", 5, 100)];
    const ps = buildPositions(assets, lots, noSales, noUnits, new Map([["fd", { kind: "manual", value: 540000, asOf: "2026-10-01" } as Valuation]]), "2026-12-02");
    expect(ps.find((p) => p.assetId === "fd")).toMatchObject({ price: 540000, value: 540000, gain: 40000 });
    expect(ps.find((p) => p.assetId === "none")).toMatchObject({ price: null, value: null, gain: null });
  });

  it("skips fully sold holdings", () => {
    expect(buildPositions(assets, [lot("a", "rel", "2023-01-01", 10, 1500)], new Map([["a", 10]]), noUnits, new Map(), "2026-12-02")).toEqual([]);
  });
});
