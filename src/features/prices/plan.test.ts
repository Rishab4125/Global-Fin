import { describe, expect, it } from "vitest";
import { priceTarget } from "./keys";
import { planPriceWrites, type StoredPrice } from "./plan";

const nav = [{ code: "1", isins: ["INF879O01027"], name: "PPFAS Flexi", nav: 97.78, asOf: "2026-11-30", category: "Equity Scheme - Flexi Cap Fund" }];
const closes = [{ symbol: "RELIANCE", series: "EQ", close: 1383.4, prevClose: 1382.6, asOf: "2026-11-30" }];
const mf = priceTarget({ type: "equity_mf", name: "PPFAS", isin: "INF879O01027" })!;
const stock = priceTarget({ type: "equity", name: "Reliance", isin: null })!;
const none = new Map<string, StoredPrice>();

describe("planPriceWrites", () => {
  it("writes a fund NAV with its category and a stock close with the file's previous close", () => {
    const { writes, missing } = planPriceWrites({ targets: [mf, stock], nav, closes, equityIsins: new Map(), existing: none });
    expect(missing).toEqual([]);
    expect(writes.find((w) => w.key === "isin:INF879O01027")).toMatchObject({ price: 97.78, source: "amfi", category: "Equity Scheme - Flexi Cap Fund", prevPrice: null });
    expect(writes.find((w) => w.key === "nse:RELIANCE")).toMatchObject({ price: 1383.4, prevPrice: 1382.6, source: "nse" });
  });

  it("keeps the old NAV as the previous one when a newer date arrives", () => {
    const existing = new Map([["isin:INF879O01027", { price: 96, asOf: "2026-11-27", prevPrice: 95, prevAsOf: "2026-11-26" }]]);
    const { writes } = planPriceWrites({ targets: [mf], nav, closes: [], equityIsins: new Map(), existing });
    expect(writes[0]).toMatchObject({ price: 97.78, prevPrice: 96, prevAsOf: "2026-11-27" });
  });

  it("does not shift the previous price when the same day is fetched twice", () => {
    const existing = new Map([["isin:INF879O01027", { price: 97.7, asOf: "2026-11-30", prevPrice: 96, prevAsOf: "2026-11-27" }]]);
    const { writes } = planPriceWrites({ targets: [mf], nav, closes: [], equityIsins: new Map(), existing });
    expect(writes[0]).toMatchObject({ price: 97.78, prevPrice: 96, prevAsOf: "2026-11-27" });
  });

  it("never moves a stored price back in time", () => {
    const existing = new Map([["isin:INF879O01027", { price: 99, asOf: "2026-12-02", prevPrice: 98, prevAsOf: "2026-12-01" }]]);
    expect(planPriceWrites({ targets: [mf], nav, closes: [], equityIsins: new Map(), existing }).writes).toEqual([]);
  });

  it("finds a stock by ISIN through the equity list and stores both keys", () => {
    const t = priceTarget({ type: "equity", name: "Reliance Industries Ltd", isin: "INE002A01018" })!;
    const { writes } = planPriceWrites({ targets: [t], nav: [], closes, equityIsins: new Map([["RELIANCE", "INE002A01018"]]), existing: none });
    expect(writes.map((w) => w.key).sort()).toEqual(["isin:INE002A01018", "nse:RELIANCE", "nse:RELIANCEINDUSTRIESLTD"].sort());
  });

  it("reports what it could not find", () => {
    const lost = priceTarget({ type: "equity", name: "NOSUCH", isin: null })!;
    const noNav = priceTarget({ type: "equity_mf", name: "x", isin: "INF000000000" })!;
    const { writes, missing } = planPriceWrites({ targets: [lost, noNav], nav, closes, equityIsins: new Map(), existing: none });
    expect(writes).toEqual([]);
    expect(missing.sort()).toEqual(["isin:INF000000000", "nse:NOSUCH"]);
  });
});
