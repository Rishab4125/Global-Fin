import { describe, expect, it } from "vitest";
import type { Lot } from "../../domain/fifo";
import type { AssetTypeId } from "../../domain/taxRules";
import type { FundCard } from "../funds/cards";
import { BUCKETS } from "./allocation";
import { buildPositions } from "./positions";
import { buildSignalIdeas, type SignalInput } from "./signals";

const TODAY = "2026-12-02";
const lot = (id: string, assetId: string, buyDate: string, qty: number, unitPrice: number): Lot => ({ id, assetId, buyDate, qty, unitPrice, fees: 0, u: 1 });
const price = (p: number) => ({ kind: "price" as const, price: p, asOf: "2026-11-30", prevPrice: null, source: "nse" as const });
const none = new Map<string, number>();
type A = { id: string; type: AssetTypeId; name: string };

function input(assets: A[], lots: Lot[], prices: Record<string, number>, over: Partial<SignalInput> = {}): SignalInput {
  const positions = buildPositions(assets, lots, none, none, new Map(Object.entries(prices).map(([k, v]) => [k, price(v)])), TODAY);
  return { positions, lots, sold: none, unitsNow: none, events: [], slabRate: 0.3, today: TODAY, profile: "Balanced", buckets: [...BUCKETS], funds: [], ...over };
}

const card = (over: Partial<FundCard>): FundCard => ({
  assetId: "f", name: "Fund", value: 1000, plan: "Direct", category: "Equity Scheme - Mid Cap Fund",
  result: { kind: "rated", rating: "Poor", basis: "3Y", rank: 20, of: 24 }, r1: 10, r3: 12, r5: 14, median3: 20, asOf: "2026-12-01", peers: [], ...over,
});

describe("mix idea", () => {
  // Equity 20,000, debt 80,000: Balanced wants 50 / 30 / 15 / 5, so equity is 30 below and debt 50 above.
  const assets: A[] = [
    { id: "e", type: "equity", name: "EQ" },
    { id: "d", type: "fd", name: "FD" },
    { id: "p", type: "ppf_epf", name: "PPF" },
  ];
  const lots = [lot("e1", "e", "2024-01-01", 100, 100), lot("d1", "d", "2024-01-01", 1, 50000), lot("p1", "p", "2020-01-01", 1, 20000)];

  it("names the direction, the amount to move and what is cheapest to trim", () => {
    const ideas = buildSignalIdeas(input(assets, lots, { e: 200, d: 55000, p: 25000 }));
    const mix = ideas.find((i) => i.kind === "mix")!;
    expect(mix.key).toBe("mix:Balanced");
    expect(mix.title).toContain("Debt is");
    expect(mix.title).toContain("Equity is");
    expect(mix.title).toContain("Balanced reference");
    expect(mix.impact).toBe(0);
    expect(mix.signal).toMatch(/^About ₹/);
    const labels = mix.details.map((d) => d.label);
    expect(labels).toContain("FD");
    expect(labels).toContain("PPF");
    // The FD (early exit) comes before the PPF (locked in).
    expect(labels.indexOf("FD")).toBeLessThan(labels.indexOf("PPF"));
    expect(mix.details.find((d) => d.label === "PPF")?.text).toMatch(/cannot be trimmed/);
  });

  it("shows nothing when the mix is near the reference", () => {
    const even: A[] = [
      { id: "e", type: "equity", name: "EQ" },
      { id: "d", type: "fd", name: "FD" },
      { id: "g", type: "gold_physical", name: "Gold" },
      { id: "c", type: "crypto", name: "BTC" },
    ];
    const l = [lot("e1", "e", "2024-01-01", 1, 50), lot("d1", "d", "2024-01-01", 1, 30), lot("g1", "g", "2024-01-01", 1, 15), lot("c1", "c", "2024-01-01", 1, 5)];
    expect(buildSignalIdeas(input(even, l, { e: 50, d: 30, g: 15, c: 5 })).find((i) => i.kind === "mix")).toBeUndefined();
  });

  it("uses the buckets the user chose", () => {
    // Only equity and debt: 62.5 / 37.5, so 20,000 vs 80,000 is still off, but gold and crypto are not asked for.
    const ideas = buildSignalIdeas(input(assets, lots, { e: 200, d: 55000, p: 25000 }, { buckets: ["Equity", "Debt"] }));
    const mix = ideas.find((i) => i.kind === "mix")!;
    expect(mix.details.find((d) => d.label === "Gold")?.text).toContain("0% reference");
  });

  it("puts a holding at a loss first in the trim order", () => {
    const a: A[] = [{ id: "e", type: "equity", name: "EQ" }, { id: "l", type: "equity", name: "LOSER" }, { id: "w", type: "equity", name: "WINNER" }];
    const l = [lot("e1", "e", "2024-01-01", 1, 100), lot("l1", "l", "2024-01-01", 100, 100), lot("w1", "w", "2020-01-01", 100, 10)];
    // Equity is far above a Conservative reference, so equity holdings are the ones to trim.
    const ideas = buildSignalIdeas(input(a, l, { e: 100, l: 50, w: 100 }, { profile: "Conservative", buckets: ["Equity", "Debt"] }));
    const mix = ideas.find((i) => i.kind === "mix")!;
    const labels = mix.details.map((d) => d.label);
    expect(labels.indexOf("LOSER")).toBeLessThan(labels.findIndex((x) => x.startsWith("WINNER")));
    expect(mix.details.find((d) => d.label === "LOSER")?.text).toMatch(/At a loss/);
  });
});

describe("spread ideas", () => {
  const stocks = (big: number): { assets: A[]; lots: Lot[]; prices: Record<string, number> } => {
    const assets = ["A", "B", "C", "D", "E", "F", "G"].map((n) => ({ id: n, type: "equity" as const, name: n }));
    return {
      assets,
      lots: assets.map((a) => lot("l" + a.id, a.id, "2023-01-01", 100, 10)),
      prices: { A: big, B: 20, C: 20, D: 20, E: 20, F: 20, G: 20 },
    };
  };

  it("flags one stock above 15% with the rupees to trim and the tax on it", () => {
    const s = stocks(100);
    const ideas = buildSignalIdeas(input(s.assets, s.lots, s.prices));
    const idea = ideas.find((i) => i.key.startsWith("spread-stock"))!;
    expect(idea.title).toContain("A is 45% of your listed stocks"); // 10,000 of 22,000
    const trim = idea.details.find((d) => d.label.startsWith("To reach"))!;
    expect(trim.amount).toBe(Math.round(10000 - 0.15 * 22000));
    expect(idea.details.some((d) => d.label.includes("Extra tax"))).toBe(true);
  });

  it("shows nothing for an even spread", () => {
    const s = stocks(20);
    s.prices.A = 20;
    expect(buildSignalIdeas(input(s.assets, s.lots, s.prices)).filter((i) => i.kind === "spread")).toEqual([]);
  });

  it("flags two funds in one category and a heavy small-cap share", () => {
    const funds = [
      card({ assetId: "f1", name: "Fund 1", category: "Equity Scheme - Flexi Cap Fund", value: 100 }),
      card({ assetId: "f2", name: "Fund 2", category: "Equity Scheme - Flexi Cap Fund", value: 100 }),
      card({ assetId: "f3", name: "Small", category: "Equity Scheme - Small Cap Fund", value: 400 }),
    ];
    const ideas = buildSignalIdeas(input([], [], {}, { funds })).filter((i) => i.kind === "spread");
    expect(ideas.map((i) => i.key).sort()).toEqual(["spread-funds:Equity Scheme - Flexi Cap Fund", "spread-risky-funds"]);
    expect(ideas.find((i) => i.key.startsWith("spread-funds"))!.title).toBe("You hold 2 Flexi Cap funds: likely overlap");
    expect(ideas.find((i) => i.key === "spread-risky-funds")!.title).toContain("67%");
  });
});

describe("fund ideas", () => {
  const assets: A[] = [{ id: "f", type: "equity_mf", name: "Fund" }];
  const lots = [lot("f1", "f", "2024-01-01", 100, 100)];
  const peers = [{ code: "9", name: "Peer", r1: 20, r3: 25, r5: null }];

  it("offers an idea for a Poor or Average fund that has peers, with the tax to switch", () => {
    const ideas = buildSignalIdeas(input(assets, lots, { f: 150 }, { funds: [card({ peers })] }));
    const idea = ideas.find((i) => i.kind === "fund")!;
    expect(idea.key).toBe("fund:f");
    expect(idea.title).toContain("rated Poor: rank 20 of 24");
    expect(idea.details.some((d) => d.label === "Peer")).toBe(true);
    // A long-term gain of 5,000 sits inside the tax-free limit, so switching costs nothing in tax.
    expect(idea.details.find((d) => d.label.startsWith("Extra tax"))?.amount).toBe(0);
  });

  it("skips funds that are Good, unrated, or have no peers", () => {
    const funds = [
      card({ peers, result: { kind: "rated", rating: "Good", basis: "3Y", rank: 5, of: 24 } }),
      card({ peers, result: { kind: "too-new" } }),
      card({ peers: [] }),
    ];
    expect(buildSignalIdeas(input(assets, lots, { f: 150 }, { funds })).filter((i) => i.kind === "fund")).toEqual([]);
  });
});
