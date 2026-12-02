import { describe, expect, it } from "vitest";
import { BUCKETS, TARGETS, buildAllocation, parseBuckets, scaleTargets } from "./allocation";
import type { Position } from "./positions";

const sum = (r: Record<string, number>) => Object.values(r).reduce((s, v) => s + v, 0);

describe("scaleTargets", () => {
  it("is the profile's own mix when every bucket is chosen", () => {
    for (const p of ["Conservative", "Balanced", "Aggressive"] as const) expect(scaleTargets(p, BUCKETS)).toEqual(TARGETS[p]);
  });

  it("rescales to 100 over the chosen buckets and zeroes the rest", () => {
    const t = scaleTargets("Balanced", ["Equity", "Debt", "Gold"]); // 50/30/15 of 95: 52.6, 31.6, 15.8
    expect(t).toEqual({ Equity: 53, Debt: 31, Gold: 16, Crypto: 0 });
    expect(sum(t)).toBe(100);
  });

  it("gives 100 to a single bucket", () => {
    expect(scaleTargets("Aggressive", ["Gold"])).toEqual({ Equity: 0, Debt: 0, Gold: 100, Crypto: 0 });
  });

  it("always adds to 100, whatever the mix", () => {
    for (const p of ["Conservative", "Balanced", "Aggressive"] as const) {
      for (let m = 1; m < 16; m++) {
        const chosen = BUCKETS.filter((_, i) => m & (1 << i));
        expect(sum(scaleTargets(p, chosen))).toBe(100);
      }
    }
  });

  it("splits equally when the chosen buckets have no weight in the profile", () => {
    expect(scaleTargets("Conservative", ["Crypto"])).toEqual({ Equity: 0, Debt: 0, Gold: 0, Crypto: 100 });
  });

  it("treats an empty choice as every bucket", () => {
    expect(scaleTargets("Balanced", [])).toEqual(TARGETS.Balanced);
  });
});

describe("parseBuckets", () => {
  it("reads a stored list and falls back to all", () => {
    expect(parseBuckets("Equity,Gold")).toEqual(["Equity", "Gold"]);
    expect(parseBuckets("Gold,Equity")).toEqual(["Equity", "Gold"]);
    expect(parseBuckets(null)).toEqual([...BUCKETS]);
    expect(parseBuckets("")).toEqual([...BUCKETS]);
    expect(parseBuckets("Nonsense")).toEqual([...BUCKETS]);
  });
});

describe("buildAllocation with chosen buckets", () => {
  const pos = (type: Position["type"], value: number) => ({ type, value }) as unknown as Position;

  it("uses the scaled reference and flags a held bucket that was left out", () => {
    const a = buildAllocation([pos("equity", 60), pos("fd", 30), pos("crypto", 10)], "Balanced", ["Equity", "Debt"]);
    const byBucket = Object.fromEntries(a.rows.map((r) => [r.bucket, r]));
    expect(byBucket.Equity.target + byBucket.Debt.target).toBe(100);
    expect(byBucket.Gold.target).toBe(0);
    expect(byBucket.Crypto.target).toBe(0);
    expect(byBucket.Crypto.flagged).toBe(true); // 10% held, 0 wanted
    expect(byBucket.Gold.flagged).toBe(false);
  });
});
