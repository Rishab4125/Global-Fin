import { describe, expect, it } from "vitest";
import { parseAmfiNav, parseDmyMon, parseEquityList, parseNseBhavcopy } from "./parsers";

const AMFI = `Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date

Open Ended Schemes(Equity Scheme - Flexi Cap Fund)

Parag Parikh Mutual Fund

122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;97.7858;30-Nov-2026
153964;-;INF879O01308;Parag Parikh Flexi Cap Fund;Direct Plan;Monthly IDCW Payout;97.7858;30-Nov-2026
999999;INF000000000;-;Closed scheme;Direct Plan;Growth;N.A.;30-Nov-2026
Close Ended Schemes(Other Scheme - Fixed Term)
123456;INF111A01011;INF111A01029;Old format fund;12.5000;01-Dec-2026
`;

const NSE = `SYMBOL, SERIES, DATE1, PREV_CLOSE, OPEN_PRICE, HIGH_PRICE, LOW_PRICE, LAST_PRICE, CLOSE_PRICE, AVG_PRICE, TTL_TRD_QNTY, TURNOVER_LACS, NO_OF_TRADES, DELIV_QTY, DELIV_PER
RELIANCE, EQ, 30-Nov-2026, 1382.60, 1389.00, 1391.00, 1373.70, 1383.40, 1383.40, 1384.11, 13388167, 185306.69, 134333, 7844432, 58.59
21STCENMGM, BE, 30-Nov-2026, 49.44, 48.45, 48.45, 46.97, 48.00, 47.95, 47.36, 4569, 2.16, 62, -, -
SOMEBOND, N1, 30-Nov-2026, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1, 1, 1, -, -
`;

describe("parseAmfiNav", () => {
  const rows = parseAmfiNav(AMFI);
  it("reads code, ISINs, name, NAV, date and category", () => {
    expect(rows[0]).toEqual({
      code: "122639",
      isins: ["INF879O01027"],
      name: "Parag Parikh Flexi Cap Fund",
      nav: 97.7858,
      asOf: "2026-11-30",
      category: "Equity Scheme - Flexi Cap Fund",
      plan: "Direct Plan",
      option: "Growth",
    });
  });
  it("keeps the reinvestment ISIN when there is no growth ISIN", () => {
    expect(rows[1].isins).toEqual(["INF879O01308"]);
  });
  it("skips rows with no NAV and reads the older six-field layout", () => {
    expect(rows.map((r) => r.code)).toEqual(["122639", "153964", "123456"]);
    expect(rows[2]).toMatchObject({ nav: 12.5, asOf: "2026-12-01", isins: ["INF111A01011", "INF111A01029"] });
  });
});

describe("parseNseBhavcopy", () => {
  it("reads close and previous close for cash-market series only", () => {
    expect(parseNseBhavcopy(NSE)).toEqual([
      { symbol: "RELIANCE", series: "EQ", close: 1383.4, prevClose: 1382.6, asOf: "2026-11-30" },
      { symbol: "21STCENMGM", series: "BE", close: 47.95, prevClose: 49.44, asOf: "2026-11-30" },
    ]);
  });
  it("returns nothing for an unexpected file", () => {
    expect(parseNseBhavcopy("<html>blocked</html>")).toEqual([]);
    expect(parseNseBhavcopy("")).toEqual([]);
  });
});

describe("parseEquityList", () => {
  it("maps symbol to ISIN", () => {
    const m = parseEquityList("SYMBOL,NAME OF COMPANY, SERIES, DATE OF LISTING, PAID UP VALUE, MARKET LOT, ISIN NUMBER, FACE VALUE\n20MICRONS,20 Microns Limited,EQ,06-OCT-2008,5,1,INE144J01027,5\n");
    expect(m.get("20MICRONS")).toBe("INE144J01027");
  });
});

describe("parseDmyMon", () => {
  it("converts and rejects", () => {
    expect(parseDmyMon("01-Dec-2026")).toBe("2026-12-01");
    expect(parseDmyMon("1-jan-2025")).toBe("2025-01-01");
    expect(parseDmyMon("2026-12-01")).toBeNull();
  });
});
