import { describe, expect, it } from "vitest";
import type { NavPoint } from "../analyser/benchmarks";
import { buildFundCards, type FundRow } from "./cards";
import { fetchOrder, fullName, wantedSchemes } from "./plan";
import { MIN_PEERS, median, rateFund, ratingFor } from "./rating";
import { cagr, fundReturns, isDirectGrowth, planOf, yearsBefore } from "./returns";

/** A daily NAV series growing steadily at `annual` per year, from `from` to `to`. */
function series(from: string, to: string, annual: number): NavPoint[] {
  const out: NavPoint[] = [];
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  for (let t = start; t <= end; t += 86_400_000) {
    const years = (t - start) / (365 * 86_400_000);
    out.push({ date: new Date(t).toISOString().slice(0, 10), nav: 100 * Math.pow(1 + annual, years) });
  }
  return out;
}

describe("returns", () => {
  it("steps back whole years and handles 29 Feb", () => {
    expect(yearsBefore("2026-12-02", 3)).toBe("2023-12-02");
    expect(yearsBefore("2024-02-29", 1)).toBe("2023-02-28");
  });

  it("annualises over the window", () => {
    const s = series("2019-01-01", "2026-12-01", 0.12);
    expect(cagr(s, 1)).toBeCloseTo(12, 0);
    expect(cagr(s, 3)).toBeCloseTo(12, 0);
    expect(cagr(s, 5)).toBeCloseTo(12, 0);
  });

  it("gives null where the history is too short", () => {
    const s = series("2025-06-01", "2026-12-01", 0.1);
    expect(cagr(s, 1)).toBeCloseTo(10, 0);
    expect(cagr(s, 3)).toBeNull();
    expect(cagr([], 1)).toBeNull();
    expect(fundReturns([{ date: "2026-01-01", nav: 10 }])).toBeNull();
  });

  it("summarises a fund", () => {
    const r = fundReturns(series("2023-01-01", "2026-12-01", 0.1))!;
    expect(r.asOf).toBe("2026-12-01");
    expect(r.firstNav).toBe("2023-01-01");
    expect(r.r3).toBeCloseTo(10, 0);
    expect(r.r5).toBeNull();
  });
});

describe("scheme names", () => {
  it("keeps Direct Growth only", () => {
    expect(isDirectGrowth("Parag Parikh Flexi Cap Fund - Direct Plan - Growth")).toBe(true);
    expect(isDirectGrowth("Axis Midcap Fund - Direct Plan - Growth Option")).toBe(true);
    expect(isDirectGrowth("Axis Midcap Fund - Direct Plan - IDCW")).toBe(false);
    expect(isDirectGrowth("Axis Midcap Fund - Regular Plan - Growth")).toBe(false);
    expect(isDirectGrowth("Axis Midcap Fund - Growth")).toBe(false);
  });
  it("tells the plan from the name", () => {
    expect(planOf("X - Regular Plan - Growth")).toBe("Regular");
    expect(planOf("X - Direct Plan - Growth")).toBe("Direct");
    expect(planOf("X")).toBe("Unknown");
  });
});

describe("rating", () => {
  const field = (n: number, base = 10) => Array.from({ length: n }, (_, i) => ({ r1: base + i, r3: base + i }));

  it("cuts at quarters", () => {
    expect(ratingFor(1, 8)).toBe("Excellent");
    expect(ratingFor(2, 8)).toBe("Excellent");
    expect(ratingFor(3, 8)).toBe("Good");
    expect(ratingFor(4, 8)).toBe("Good");
    expect(ratingFor(5, 8)).toBe("Average");
    expect(ratingFor(6, 8)).toBe("Average");
    expect(ratingFor(7, 8)).toBe("Poor");
    expect(ratingFor(8, 8)).toBe("Poor");
  });

  it("ranks by 3-year return among peers", () => {
    const peers = field(11); // 10..20
    const top = rateFund({ r1: 30, r3: 30 }, peers);
    expect(top).toEqual({ kind: "rated", rating: "Excellent", basis: "3Y", rank: 1, of: 12 });
    const bottom = rateFund({ r1: 1, r3: 1 }, peers);
    expect(bottom).toMatchObject({ rating: "Poor", rank: 12, of: 12 });
    const mid = rateFund({ r1: 0, r3: 14.5 }, peers);
    expect(mid).toMatchObject({ rank: 7, of: 12, rating: "Average" });
  });

  it("uses 1 year for a young fund and says too new under a year", () => {
    expect(rateFund({ r1: 50, r3: null }, field(9))).toMatchObject({ kind: "rated", basis: "1Y", rating: "Excellent" });
    expect(rateFund({ r1: null, r3: null }, field(9))).toEqual({ kind: "too-new" });
  });

  it("needs enough peers and data", () => {
    expect(rateFund({ r1: 5, r3: 5 }, field(MIN_PEERS - 2))).toEqual({ kind: "few-peers", peers: MIN_PEERS - 1 });
    expect(rateFund({ r1: 5, r3: 5 }, field(MIN_PEERS - 1))).toMatchObject({ kind: "rated" });
    expect(rateFund(null, field(20))).toEqual({ kind: "no-data" });
  });

  it("takes the median", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("buildFundCards", () => {
  const row = (code: string, name: string, r3: number | null, isins: string[] = [`IN${code}`], r1: number | null = r3): FundRow => ({
    code, isins, name, category: "Equity Scheme - Mid Cap Fund", r1, r3, r5: null, asOf: "2026-12-01", firstNav: "2015-01-01",
  });
  const peers = Array.from({ length: 10 }, (_, i) => row(String(100 + i), `Peer ${i} - Direct Plan - Growth`, 20 + i));
  const mine = row("1", "Mine - Regular Plan - Growth", 12);

  it("rates a Regular holding against the Direct field and lists higher peers it does not hold", () => {
    const [c] = buildFundCards([{ assetId: "a", name: "Mine", isin: "IN1", value: 1000 }], [mine, ...peers]);
    expect(c.plan).toBe("Regular");
    expect(c.result).toMatchObject({ kind: "rated", rating: "Poor", rank: 11, of: 11 });
    expect(c.peers.map((p) => p.name)).toEqual(["Peer 9 - Direct Plan - Growth", "Peer 8 - Direct Plan - Growth", "Peer 7 - Direct Plan - Growth"]);
    expect(c.median3).toBeCloseTo(24.5, 6);
  });

  it("leaves out peers already held", () => {
    const [c] = buildFundCards(
      [{ assetId: "a", name: "Mine", isin: "IN1", value: null }, { assetId: "b", name: "Peer 9", isin: "IN109", value: null }],
      [mine, ...peers],
    );
    expect(c.peers.map((p) => p.code)).toEqual(["108", "107", "106"]);
  });

  it("gives no peers to a fund rated Excellent and no data to an unknown fund", () => {
    const star = row("2", "Star - Direct Plan - Growth", 99);
    const [a, b] = buildFundCards([{ assetId: "a", name: "Star", isin: "IN2", value: 1 }, { assetId: "z", name: "Unknown", isin: "INZZZ", value: 1 }], [star, ...peers]);
    expect(a.result).toMatchObject({ rating: "Excellent" });
    expect(a.peers).toEqual([]);
    expect(b.result).toEqual({ kind: "no-data" });
    expect(b.category).toBeNull();
  });
});

describe("fetch plan", () => {
  const nav = (code: string, name: string, category: string, isin?: string) => ({ code, isins: isin ? [isin] : [], name, nav: 1, asOf: "2026-12-01", category });
  const list = [
    nav("1", "Mine - Regular Plan - Growth", "Mid", "INMINE"),
    nav("2", "A - Direct Plan - Growth", "Mid"),
    nav("3", "B - Direct Plan - IDCW", "Mid"),
    nav("4", "C - Direct Plan - Growth", "Large"),
    nav("5", "D - Direct Plan - Growth", "Mid"),
  ];
  it("wants the held scheme and the Direct Growth schemes of its categories only", () => {
    expect(wantedSchemes(list, new Set(["INMINE"])).map((r) => r.code).sort()).toEqual(["1", "2", "5"]);
    expect(wantedSchemes(list, new Set())).toEqual([]);
  });
  it("fetches held first, skips recent ones, oldest first", () => {
    const now = new Date("2026-12-04T00:00:00Z");
    const wanted = wantedSchemes(list, new Set(["INMINE"]));
    const updated = new Map<string, Date>([["2", new Date("2026-12-03T00:00:00Z")], ["5", new Date("2026-11-01T00:00:00Z")]]);
    expect(fetchOrder(wanted, updated, new Set(["INMINE"]), now).map((r) => r.code)).toEqual(["1", "5"]);
  });
});

describe("fullName", () => {
  it("adds the plan and option the listing keeps in separate columns, so Direct Growth can be told", () => {
    const row = { code: "1", isins: [], name: "Axis Midcap Fund", nav: 1, asOf: "2026-12-01", category: "Mid", plan: "Direct Plan", option: "Growth Option" };
    expect(fullName(row)).toBe("Axis Midcap Fund - Direct Plan - Growth Option");
    expect(isDirectGrowth(fullName(row))).toBe(true);
    expect(isDirectGrowth(fullName({ ...row, option: "Monthly IDCW Payout" }))).toBe(false);
    expect(isDirectGrowth(fullName({ ...row, plan: "Regular Plan" }))).toBe(false);
    expect(fullName({ ...row, plan: undefined, option: undefined })).toBe("Axis Midcap Fund");
  });
});
