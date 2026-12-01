import { describe, expect, it } from "vitest";
import { xirr } from "./xirr";

describe("xirr", () => {
  it("matches a plain one-year return", () => {
    const r = xirr([
      { date: "2025-01-01", amount: -1000 },
      { date: "2026-01-01", amount: 1100 },
    ]);
    expect(r).toBeCloseTo(0.1, 4);
  });

  it("handles several buys and a final value", () => {
    // Textbook example: result is about 37.3%.
    const r = xirr([
      { date: "2008-01-01", amount: -10000 },
      { date: "2008-03-01", amount: 2750 },
      { date: "2008-10-30", amount: 4250 },
      { date: "2009-02-15", amount: 3250 },
      { date: "2009-04-01", amount: 2750 },
    ]);
    expect(r).toBeCloseTo(0.3734, 3);
  });

  it("gives a negative rate for a loss", () => {
    const r = xirr([
      { date: "2025-01-01", amount: -1000 },
      { date: "2026-01-01", amount: 900 },
    ]);
    expect(r).toBeCloseTo(-0.1, 4);
  });

  it("returns null without both an outflow and an inflow", () => {
    expect(xirr([{ date: "2025-01-01", amount: -1000 }])).toBeNull();
    expect(xirr([{ date: "2025-01-01", amount: 1000 }])).toBeNull();
    expect(xirr([])).toBeNull();
  });

  it("returns null when everything happens on one day", () => {
    expect(xirr([{ date: "2025-01-01", amount: -1000 }, { date: "2025-01-01", amount: 1100 }])).toBeNull();
  });

  it("returns null for a history shorter than minDays", () => {
    const flows = [
      { date: "2026-10-01", amount: -1000 },
      { date: "2026-10-28", amount: 1050 },
    ];
    expect(xirr(flows)).not.toBeNull();
    expect(xirr(flows, { minDays: 90 })).toBeNull();
  });

  it("ignores zero flows such as a bonus lot", () => {
    const r = xirr([
      { date: "2025-01-01", amount: -1000 },
      { date: "2025-06-01", amount: 0 },
      { date: "2026-01-01", amount: 1100 },
    ]);
    expect(r).toBeCloseTo(0.1, 4);
  });
});
