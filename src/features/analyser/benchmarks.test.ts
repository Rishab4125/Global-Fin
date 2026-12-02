import { describe, expect, it } from "vitest";
import { benchmarkById, benchmarkXirr, navOn, parseMfapi, type NavPoint } from "./benchmarks";

const series: NavPoint[] = [
  { date: "2024-01-01", nav: 100 },
  { date: "2025-01-01", nav: 110 },
  { date: "2026-01-01", nav: 121 },
];

describe("parseMfapi", () => {
  it("reads dd-mm-yyyy dates, sorts oldest first and skips bad rows", () => {
    const s = parseMfapi({
      data: [
        { date: "01-01-2026", nav: "121.0" },
        { date: "bad", nav: "5" },
        { date: "01-01-2024", nav: "100.0" },
        { date: "01-01-2025", nav: "0" },
      ],
    });
    expect(s).toEqual([
      { date: "2024-01-01", nav: 100 },
      { date: "2026-01-01", nav: 121 },
    ]);
    expect(parseMfapi(null)).toEqual([]);
    expect(parseMfapi({ data: "x" })).toEqual([]);
  });
});

describe("navOn", () => {
  it("returns the NAV on the day, or the last one before it", () => {
    expect(navOn(series, "2025-01-01")).toBe(110);
    expect(navOn(series, "2025-06-15")).toBe(110);
    expect(navOn(series, "2030-01-01")).toBe(121);
  });
  it("is null before the series begins", () => {
    expect(navOn(series, "2023-12-31")).toBeNull();
    expect(navOn([], "2025-01-01")).toBeNull();
  });
});

describe("benchmarkXirr", () => {
  it("is the index return for one investment held to today", () => {
    // 1000 in on 2024-01-01 grows 21% over two years: 10% a year.
    const r = benchmarkXirr([{ date: "2024-01-01", amount: -1000 }], series, "2026-01-01");
    expect(r.kind).toBe("ok");
    expect(r.kind === "ok" && r.xirr).toBeCloseTo(10, 0); // 731 days over 365, so 9.97%
  });

  it("follows the dates of each flow, so a late buy earns less than an early one", () => {
    const late = benchmarkXirr([{ date: "2025-01-01", amount: -1000 }], series, "2026-01-01");
    expect(late.kind === "ok" && late.xirr).toBeCloseTo(10, 3); // 110 -> 121 is 10% in a year
    const mixed = benchmarkXirr(
      [{ date: "2024-01-01", amount: -1000 }, { date: "2025-01-01", amount: -1000 }],
      series,
      "2026-01-01",
    );
    expect(mixed.kind === "ok" && mixed.xirr).toBeCloseTo(10, 0);
  });

  it("counts a sale as units sold out of the index", () => {
    // Buy 1000 at 100 (10 units), sell 1100 on 2025-01-01 at 110 (10 units): nothing left, 10% earned in a year.
    const r = benchmarkXirr(
      [{ date: "2024-01-01", amount: -1000 }, { date: "2025-01-01", amount: 1100 }],
      series,
      "2026-01-01",
    );
    expect(r.kind === "ok" && r.xirr).toBeCloseTo(10, 0);
  });

  it("says so when the index fund is younger than the first investment", () => {
    expect(benchmarkXirr([{ date: "2023-01-01", amount: -1000 }], series, "2026-01-01")).toEqual({ kind: "short", from: "2024-01-01" });
  });

  it("gives nothing without flows, data or enough history", () => {
    expect(benchmarkXirr([], series, "2026-01-01")).toEqual({ kind: "none" });
    expect(benchmarkXirr([{ date: "2024-01-01", amount: -1 }], [], "2026-01-01")).toEqual({ kind: "none" });
    expect(benchmarkXirr([{ date: "2025-12-01", amount: -1000 }], series, "2026-01-01")).toEqual({ kind: "none" }); // under 90 days
  });
});

describe("benchmarkById", () => {
  it("defaults to Nifty 50 for anything unknown", () => {
    expect(benchmarkById("sensex").label).toBe("Sensex");
    expect(benchmarkById("nope").label).toBe("Nifty 50");
    expect(benchmarkById(undefined).label).toBe("Nifty 50");
  });
});
