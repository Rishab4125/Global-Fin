import { describe, expect, it } from "vitest";
import { freshnessBadge, termBadge } from "./badges";

const base = { type: "equity" as const, term: "none" as const, nextLongDays: null };

describe("termBadge", () => {
  it("calls out a lot turning long-term within 30 days, first", () => {
    expect(termBadge({ ...base, term: "short", nextLongDays: 16 })).toEqual({ label: "Long-term in 16d", tone: "warn" });
    expect(termBadge({ ...base, term: "mixed", nextLongDays: 30 })?.label).toBe("Long-term in 30d");
  });
  it("ignores one further away", () => {
    expect(termBadge({ ...base, term: "short", nextLongDays: 31 })).toEqual({ label: "Short-term", tone: "loss" });
  });
  it("labels long, part-long and none", () => {
    expect(termBadge({ ...base, term: "long" })).toEqual({ label: "Long-term", tone: "gain" });
    expect(termBadge({ ...base, term: "mixed" })?.label).toBe("Part long-term");
    expect(termBadge(base)).toBeNull();
  });
  it("shows crypto as a flat rate", () => {
    expect(termBadge({ ...base, type: "crypto" })).toEqual({ label: "Flat 30%", tone: "muted" });
  });
});

describe("freshnessBadge", () => {
  it("flags an old manual value and an old price, but not fresh ones", () => {
    expect(freshnessBadge({ valueSource: "manual", valueAsOf: "2026-06-01" }, "2026-12-02")).toEqual({ label: "Manual value · 184d old", tone: "warn" });
    expect(freshnessBadge({ valueSource: "manual", valueAsOf: "2026-11-01" }, "2026-12-02")).toEqual({ label: "Manual value", tone: "muted" });
    expect(freshnessBadge({ valueSource: "nse", valueAsOf: "2026-11-20" }, "2026-12-02")?.label).toBe("Price may be old");
    expect(freshnessBadge({ valueSource: "nse", valueAsOf: "2026-11-30" }, "2026-12-02")).toBeNull();
    expect(freshnessBadge({ valueSource: null, valueAsOf: null }, "2026-12-02")).toBeNull();
  });
});
