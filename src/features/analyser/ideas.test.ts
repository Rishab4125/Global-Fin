import { describe, expect, it } from "vitest";
import type { Lot } from "../../domain/fifo";
import { computeRealised, type SaleEvent } from "../../domain/gains";
import type { AssetTypeId } from "../../domain/taxRules";
import { buildTaxIdeas, MIN_IMPACT, type IdeaInput } from "./ideas";
import { buildPositions } from "./positions";
import { fyTax } from "./tax";

const TODAY = "2026-12-02"; // FY 2026-27
const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number): Lot => ({ id, assetId, buyDate, qty, unitPrice, fees: 0, u: 1 });
const price = (p: number) => ({ kind: "price" as const, price: p, asOf: "2026-11-30", prevPrice: null, source: "nse" as const });
const sale = (id: string, assetId: string, date: string, qty: number, p: number, lotId: string): SaleEvent => ({
  kind: "sale", id, assetId, assetName: assetId, assetType: "equity", date, qty, price: p, fees: 0, applyTax: true, exemptRedemption: false, allocations: [{ lotId, qty }], u: 1,
});
const none = new Map<string, number>();
type A = { id: string; type: AssetTypeId; name: string };

function input(assets: A[], lots: Lot[], prices: Record<string, number>, events: SaleEvent[] = []): IdeaInput {
  const positions = buildPositions(assets, lots, none, none, new Map(Object.entries(prices).map(([k, v]) => [k, price(v)])), TODAY);
  return { positions, lots, sold: none, unitsNow: none, events, slabRate: 0.3, today: TODAY, fy: fyTax(computeRealised(events, lots, 0.3), "2026-27") };
}

const alpha: A = { id: "a", type: "equity", name: "ALPHA" };
const beta: A = { id: "b", type: "equity", name: "BETA" };

describe("harvest (book gains tax-free)", () => {
  it("offers the long-term gain that fits inside the exemption left, and prices the future saving", () => {
    const lots = [lot("a1", "a", "2023-01-01", 100, 100), lot("b1", "b", "2024-01-01", 100, 100)];
    const ideas = buildTaxIdeas(input([alpha, beta], lots, { a: 600, b: 400 })); // gains 50,000 and 30,000
    const h = ideas.find((x) => x.kind === "harvest")!;
    expect(h.title).toContain("₹80,000");
    expect(h.impact).toBe(Math.round(80000 * 0.125 * 1.04)); // 10,400
    expect(h.key).toBe("t1-harvest:2026-27");
  });

  it("caps it at the exemption left after real long-term gains this year", () => {
    const z: A = { id: "z", type: "equity", name: "Z" };
    const lots = [lot("a1", "a", "2023-01-01", 1000, 100), lot("z", "z", "2023-01-01", 100, 100)];
    const real = [sale("r", "z", "2026-05-01", 100, 1000, "z")]; // 90,000 of exemption used
    const ideas = buildTaxIdeas(input([alpha, z], lots, { a: 500 }, real)); // gain 4,00,000
    expect(ideas.find((x) => x.kind === "harvest")!.title).toContain("₹35,000"); // 1,25,000 less 90,000
  });

  it("offers nothing when the exemption is used up", () => {
    const lots = [lot("a1", "a", "2023-01-01", 100, 100), lot("big", "b", "2023-01-01", 2000, 100)];
    const used = [sale("r", "b", "2026-05-01", 2000, 200, "big")]; // 2,00,000 gain: exemption gone
    expect(buildTaxIdeas(input([alpha, beta], lots, { a: 600 }, used)).find((x) => x.kind === "harvest")).toBeUndefined();
  });

  it("leaves out assets the exemption does not cover", () => {
    const g: A = { id: "g", type: "gold_physical", name: "Gold coin" };
    expect(buildTaxIdeas(input([g], [lot("g1", "g", "2020-01-01", 10, 5000)], { g: 9000 })).find((x) => x.kind === "harvest")).toBeUndefined();
  });
});

describe("wait for long-term", () => {
  it("prices the saving for a share turning long-term in a few days", () => {
    const lots = [lot("a1", "a", "2025-12-10", 100, 100)]; // long-term from 2026-12-11, in 9 days
    const w = buildTaxIdeas(input([alpha], lots, { a: 200 })).find((x) => x.kind === "wait")!; // gain 10,000
    expect(w.title).toBe("Hold ALPHA for 9 more days before selling");
    expect(w.impact).toBe(Math.round((0.2 - 0.125) * 10000 * 1.04)); // 780
  });

  it("uses the slab rate for gold, and skips lots far away or in loss", () => {
    const g: A = { id: "g", type: "gold_physical", name: "Gold coin" };
    const lots = [
      lot("g1", "g", "2024-12-05", 10, 6000), // 24 months on 2026-12-05: 3 days away, gain 10,000
      lot("a1", "a", "2026-03-01", 10, 100), // months away
      lot("a2", "a", "2025-12-10", 10, 500), // close, but in loss at 300
    ];
    const w = buildTaxIdeas(input([g, alpha], lots, { g: 7000, a: 300 })).filter((x) => x.kind === "wait");
    expect(w).toHaveLength(1);
    expect(w[0].impact).toBe(Math.round((0.3 - 0.125) * 10000 * 1.04)); // slab 30% against 12.5%
  });
});

describe("loss harvest", () => {
  it("lowers this year's tax by what the engine says, when there are gains to offset", () => {
    const winner: A = { id: "w", type: "equity", name: "WINNER" };
    const loser: A = { id: "l", type: "equity", name: "LOSER" };
    const lots = [lot("w1", "w", "2026-06-01", 100, 100), lot("l1", "l", "2026-03-01", 100, 100)];
    const real = [sale("s1", "w", "2026-09-01", 100, 200, "w1")]; // short-term gain 10,000
    const ideas = buildTaxIdeas(input([winner, loser], lots, { l: 60 }, real)); // LOSER holds a 4,000 loss
    const l = ideas.find((x) => x.kind === "loss")!;
    expect(l.title).toContain("LOSER");
    expect(l.title).toContain("₹4,000");
    expect(l.impact).toBe(Math.round(4000 * 0.2 * 1.04)); // 832
  });

  it("offers nothing without gains to offset", () => {
    const loser: A = { id: "l", type: "equity", name: "LOSER" };
    const ideas = buildTaxIdeas(input([loser], [lot("l1", "l", "2026-03-01", 100, 100)], { l: 60 }));
    expect(ideas.filter((x) => x.kind === "loss")).toEqual([]);
  });

  it("skips crypto, where losses cannot be set off", () => {
    const btc: A = { id: "c", type: "crypto", name: "BTC" };
    const winner: A = { id: "w", type: "equity", name: "WINNER" };
    const lots = [lot("c1", "c", "2026-03-01", 1, 1000), lot("w1", "w", "2026-06-01", 100, 100)];
    const real = [sale("s1", "w", "2026-09-01", 100, 200, "w1")];
    expect(buildTaxIdeas(input([btc, winner], lots, { c: 100 }, real)).filter((x) => x.kind === "loss")).toEqual([]);
  });
});

describe("ordering", () => {
  it("lists the biggest saving first", () => {
    const lots = [lot("a1", "a", "2023-01-01", 100, 100), lot("b1", "b", "2025-12-10", 100, 100)];
    const ideas = buildTaxIdeas(input([alpha, beta], lots, { a: 600, b: 200 }));
    expect(ideas.map((x) => x.impact)).toEqual([...ideas.map((x) => x.impact)].sort((x, y) => y - x));
    expect(ideas.map((x) => x.kind)).toEqual(["harvest", "wait"]);
  });
});

describe("minimum saving", () => {
  it("drops an idea that would save next to nothing", () => {
    // A 100-unit lot turning long-term in 9 days with a gain of only 1,000 saves about 78 rupees.
    const lots = [lot("a1", "a", "2025-12-10", 100, 100)];
    const small = buildTaxIdeas(input([alpha], lots, { a: 110 }));
    expect(small.filter((x) => x.kind === "wait")).toEqual([]);
    expect(MIN_IMPACT).toBe(100);
    // The same lot with a bigger gain is shown.
    expect(buildTaxIdeas(input([alpha], lots, { a: 200 })).filter((x) => x.kind === "wait")).toHaveLength(1);
  });
});
