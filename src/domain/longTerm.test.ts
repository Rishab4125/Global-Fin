import { describe, expect, it } from "vitest";
import { longTermFrom, termState } from "./longTerm";

describe("longTermFrom", () => {
  it("is the day after the 12-month anniversary for equity", () => {
    expect(longTermFrom("2025-11-12", "equity")).toBe("2026-11-13");
    expect(longTermFrom("2024-02-29", "equity_mf")).toBe("2025-03-01");
  });
  it("uses 24 months for physical gold and land", () => {
    expect(longTermFrom("2024-11-02", "gold_physical")).toBe("2026-11-03");
    expect(longTermFrom("2020-08-20", "land")).toBe("2022-08-21");
  });
  it("has none for crypto, FD and debt funds", () => {
    expect(longTermFrom("2025-01-01", "crypto")).toBeNull();
    expect(longTermFrom("2025-01-01", "fd")).toBeNull();
    expect(longTermFrom("2025-01-01", "debt_mf")).toBeNull();
  });
});

describe("termState", () => {
  it("is short with the days left, then long from the first long-term day", () => {
    expect(termState("2025-11-12", "equity", "2026-10-28")).toEqual({ kind: "short", from: "2026-11-13", daysToLong: 16 });
    expect(termState("2025-11-12", "equity", "2026-11-12")).toMatchObject({ kind: "short", daysToLong: 1 });
    expect(termState("2025-11-12", "equity", "2026-11-13")).toEqual({ kind: "long", from: "2026-11-13" });
  });
  it("is none where there is no term", () => {
    expect(termState("2025-01-01", "fd", "2026-01-01")).toEqual({ kind: "none" });
  });
});
