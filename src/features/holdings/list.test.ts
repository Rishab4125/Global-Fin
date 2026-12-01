import { describe, expect, it } from "vitest";
import {
  buildHoldingRows,
  filterOptions,
  groupHoldingRows,
  searchRows,
  sortHoldingRows,
  summarise,
  type ListAsset,
  type ListLot,
} from "./list";

const asset = (id: string, type: ListAsset["type"], name: string, tags: string[] = []): ListAsset => ({ id, type, name, tags });
const assets = new Map<string, ListAsset>([
  ["rel", asset("rel", "equity", "RELIANCE", ["Core"])],
  ["hdfc", asset("hdfc", "equity", "HDFCBANK", ["Core", "Retirement"])],
  ["gold", asset("gold", "gold_etf", "GOLDBEES")],
  ["coin", asset("coin", "gold_physical", "Gold coin")],
  ["fd", asset("fd", "fd", "HDFC FD", ["Retirement"])],
]);

const lot = (id: string, assetId: string, qty: number, unitPrice: number, platform: string, buyDate = "2024-01-01", fees = 0, u = 1): ListLot => ({
  id,
  assetId,
  qty,
  unitPrice,
  fees,
  platform,
  buyDate,
  u,
});

const lots = [
  lot("l1", "rel", 100, 2000, "Zerodha", "2023-02-10"),
  lot("l2", "hdfc", 50, 1500, "Zerodha", "2024-05-14"),
  lot("l3", "hdfc", 30, 1600, "Groww", "2025-03-12", 20),
  lot("l4", "gold", 500, 60, "Zerodha", "2025-01-20"),
  lot("l5", "coin", 10, 6000, "Self / locker", "2024-11-02"),
  lot("l6", "fd", 1, 500000, "HDFC Bank", "2025-04-01"),
];
const none = new Map<string, number>();
const build = (f = {}, sold = none, now = new Map<string, number>()) => buildHoldingRows(lots, sold, assets, now, f);

describe("buildHoldingRows", () => {
  const { rows, portfolioTotal } = build();
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));

  it("has one row per holding with the cost of what is left", () => {
    expect(rows).toHaveLength(5);
    expect(by.RELIANCE.cost).toBe(200000);
    expect(by.HDFCBANK.cost).toBe(75000 + 48020);
    expect(portfolioTotal).toBe(200000 + 123020 + 30000 + 60000 + 500000);
  });

  it("shows every platform a holding is on, with the part held on each", () => {
    expect(by.HDFCBANK.platforms).toEqual(["Groww", "Zerodha"]);
    expect(by.HDFCBANK.byPlatform.map((p) => [p.platform, p.cost])).toEqual([
      ["Zerodha", 75000],
      ["Groww", 48020],
    ]);
    expect(by.HDFCBANK.qty).toBe(80);
  });

  it("includes fees in cost and divides by quantity for the average", () => {
    expect(by.HDFCBANK.avgCost).toBeCloseTo(123020 / 80, 8);
  });

  it("reports the latest purchase date", () => {
    expect(by.HDFCBANK.lastBuy).toBe("2025-03-12");
  });

  it("counts what remains after a sale and drops a fully sold holding", () => {
    const part = build({}, new Map([["l1", 40]]));
    expect(part.rows.find((r) => r.id === "rel")!.qty).toBe(60);
    expect(part.rows.find((r) => r.id === "rel")!.cost).toBe(120000);
    const all = build({}, new Map([["l1", 100]]));
    expect(all.rows.find((r) => r.id === "rel")).toBeUndefined();
  });

  it("shows quantity in today's units after a split but keeps the cost", () => {
    const now = new Map([["rel", 5]]);
    const split = buildHoldingRows([lot("l1", "rel", 10, 1000, "Zerodha", "2023-01-01", 0, 1)], none, assets, now);
    expect(split.rows[0].qty).toBe(50);
    expect(split.rows[0].cost).toBe(10000);
    expect(split.rows[0].avgCost).toBe(200);
  });

  it("does not rescale a lot bought after the split", () => {
    const now = new Map([["rel", 5]]);
    const r = buildHoldingRows([lot("l1", "rel", 20, 220, "Zerodha", "2025-04-01", 0, 5)], none, assets, now);
    expect(r.rows[0].qty).toBe(20);
  });
});

describe("filters", () => {
  it("filters by category", () => {
    expect(build({ category: ["Metals"] }).rows.map((r) => r.name)).toEqual(["Gold coin"]);
  });

  it("filters by platform and shows only the part held there", () => {
    const r = build({ platform: ["Groww"] }).rows;
    expect(r.map((x) => x.name)).toEqual(["HDFCBANK"]);
    expect(r[0].cost).toBe(48020);
    expect(r[0].qty).toBe(30);
  });

  it("filters by exposure, so the commodity ETF counts as gold", () => {
    expect(build({ exposure: ["Gold"] }).rows.map((r) => r.name).sort()).toEqual(["GOLDBEES", "Gold coin"]);
  });

  it("filters by tag", () => {
    expect(build({ tag: ["Retirement"] }).rows.map((r) => r.name).sort()).toEqual(["HDFC FD", "HDFCBANK"]);
  });

  it("combines filters and leaves the portfolio total alone", () => {
    const r = build({ category: ["Stocks & ETFs"], platform: ["Zerodha"], tag: ["Core"] });
    expect(r.rows.map((x) => x.name).sort()).toEqual(["HDFCBANK", "RELIANCE"]);
    expect(r.portfolioTotal).toBe(913020);
  });

  it("returns nothing when no holding matches", () => {
    expect(build({ tag: ["Nope"] }).rows).toEqual([]);
  });

  it("offers the categories, exposures and tags present", () => {
    const o = filterOptions([...assets.values()]);
    expect(o.categories).toEqual(["Fixed Deposits", "Metals", "Stocks & ETFs"]);
    expect(o.exposures).toEqual(["Debt", "Equity", "Gold"]);
    expect(o.tags).toEqual(["Core", "Retirement"]);
  });
});

describe("searchRows", () => {
  const { rows } = build();
  it("matches name, category, platform and tag, ignoring case", () => {
    expect(searchRows(rows, "reli").map((r) => r.name)).toEqual(["RELIANCE"]);
    expect(searchRows(rows, "metals").map((r) => r.name)).toEqual(["Gold coin"]);
    expect(searchRows(rows, "groww").map((r) => r.name)).toEqual(["HDFCBANK"]);
    expect(searchRows(rows, "RETIREMENT").map((r) => r.name).sort()).toEqual(["HDFC FD", "HDFCBANK"]);
  });
  it("matches the sub-type", () => {
    expect(searchRows(rows, "commodity").map((r) => r.name)).toEqual(["GOLDBEES"]);
  });
  it("keeps everything for an empty search", () => {
    expect(searchRows(rows, "  ")).toHaveLength(5);
  });
});

describe("sortHoldingRows", () => {
  const { rows } = build();
  const names = (r: typeof rows) => r.map((x) => x.name);

  it("sorts by invested, both ways", () => {
    expect(names(sortHoldingRows(rows, "invested", "desc"))[0]).toBe("HDFC FD");
    expect(names(sortHoldingRows(rows, "invested", "asc"))[0]).toBe("GOLDBEES");
  });
  it("sorts by name A to Z", () => {
    expect(names(sortHoldingRows(rows, "name", "asc"))).toEqual(["Gold coin", "GOLDBEES", "HDFC FD", "HDFCBANK", "RELIANCE"]);
  });
  it("sorts by quantity and by recently bought", () => {
    expect(names(sortHoldingRows(rows, "qty", "desc"))[0]).toBe("GOLDBEES");
    expect(names(sortHoldingRows(rows, "recent", "desc"))[0]).toBe("HDFC FD");
  });
});

describe("groupHoldingRows", () => {
  const { rows, portfolioTotal } = build();

  it("returns one list when not grouping", () => {
    const g = groupHoldingRows(rows, "none");
    expect(g).toHaveLength(1);
    expect(g[0].cost).toBe(portfolioTotal);
  });

  it("groups by category with a subtotal, largest first", () => {
    const g = groupHoldingRows(rows, "category");
    expect(g.map((x) => [x.key, x.cost])).toEqual([
      ["Fixed Deposits", 500000],
      ["Stocks & ETFs", 200000 + 123020 + 30000],
      ["Metals", 60000],
    ]);
    expect(g.reduce((s, x) => s + x.cost, 0)).toBe(portfolioTotal);
  });

  it("groups by platform, putting a two-platform holding in both with its own part", () => {
    const g = groupHoldingRows(rows, "platform");
    const zerodha = g.find((x) => x.key === "Zerodha")!;
    const groww = g.find((x) => x.key === "Groww")!;
    expect(zerodha.rows.find((r) => r.name === "HDFCBANK")!.cost).toBe(75000);
    expect(groww.rows.find((r) => r.name === "HDFCBANK")!.cost).toBe(48020);
    expect(g.reduce((s, x) => s + x.cost, 0)).toBe(portfolioTotal);
  });

  it("keeps the sort order inside each group", () => {
    const sorted = sortHoldingRows(rows, "name", "asc");
    const stocks = groupHoldingRows(sorted, "category").find((x) => x.key === "Stocks & ETFs")!;
    expect(stocks.rows.map((r) => r.name)).toEqual(["GOLDBEES", "HDFCBANK", "RELIANCE"]);
  });
});

describe("holding values", () => {
  const valuations = new Map<string, import("../prices/valuation").Valuation>([
    ["rel", { kind: "price", price: 2500, prevPrice: 2450, asOf: "2026-11-30", source: "nse" }],
    ["hdfc", { kind: "price", price: 1700, prevPrice: 1710, asOf: "2026-11-30", source: "nse" }],
    ["fd", { kind: "manual", value: 540000, asOf: "2026-10-01" }],
  ]);
  const build = (filters = {}) =>
    buildHoldingRows(lots, none, assets, none, filters, { valuations, today: "2026-12-02" }).rows;
  const row = (rows: ReturnType<typeof build>, id: string) => rows.find((r) => r.id === id)!;

  it("values units at the latest price and works out profit, return and day change", () => {
    const rel = row(build(), "rel");
    expect(rel.value).toBe(250000);
    expect(rel.unrealised).toBe(50000);
    expect(rel.returnPct).toBeCloseTo(25, 6);
    expect(rel.dayChange).toBe(5000);
    expect(rel.dayPct).toBeCloseTo((2500 / 2450 - 1) * 100, 6);
    expect(rel.valueSource).toBe("nse");
    expect(rel.valueAsOf).toBe("2026-11-30");
  });

  it("uses a manual value for the whole holding and has no day change for it", () => {
    const fd = row(build(), "fd");
    expect(fd.value).toBe(540000);
    expect(fd.unrealised).toBe(40000);
    expect(fd.valueSource).toBe("manual");
    expect(fd.dayChange).toBeNull();
  });

  it("leaves a holding with no price or manual value unvalued", () => {
    const gold = row(build(), "gold");
    expect(gold.value).toBeNull();
    expect(gold.unrealised).toBeNull();
    expect(gold.returnPct).toBeNull();
  });

  it("gives a platform-filtered row only its share of the value", () => {
    const hdfc = row(build({ platform: ["Groww"] }), "hdfc");
    expect(hdfc.qty).toBe(30);
    expect(hdfc.value).toBe(51000);
    expect(hdfc.unrealised).toBe(51000 - (30 * 1600 + 20));
  });

  it("shares a manual value by units when filtered to one platform", () => {
    const a = new Map([["x", asset("x", "gold_physical", "Coin")]]);
    const two = [lot("a", "x", 10, 6000, "Self / locker", "2024-01-01"), lot("b", "x", 10, 6000, "Bank locker", "2024-01-01")];
    const rows = buildHoldingRows(two, none, a, none, { platform: ["Bank locker"] }, { valuations: new Map([["x", { kind: "manual", value: 100000, asOf: "2026-10-01" }]]), today: "2026-12-02" }).rows;
    expect(rows[0].value).toBe(50000);
  });

  it("summarises the tax term and the days until the next long-term date", () => {
    const termLots = [lot("a", "rel", 10, 2000, "Zerodha", "2023-01-01"), lot("b", "rel", 10, 2000, "Zerodha", "2025-12-10")];
    const r = buildHoldingRows(termLots, none, assets, none, {}, { valuations, today: "2026-12-02" }).rows[0];
    expect(r.term).toBe("mixed");
    expect(r.nextLongDays).toBe(9); // long-term from 2026-12-11
    const long = buildHoldingRows([termLots[0]], none, assets, none, {}, { valuations, today: "2026-12-02" }).rows[0];
    expect(long.term).toBe("long");
    expect(long.nextLongDays).toBeNull();
  });

  it("ignores a short lot that is under water when looking for the next long-term date", () => {
    const under = new Map([["rel", { kind: "price" as const, price: 1000, prevPrice: null, asOf: "2026-11-30", source: "nse" as const }]]);
    const r = buildHoldingRows([lot("a", "rel", 10, 2000, "Zerodha", "2025-12-10")], none, assets, none, {}, { valuations: under, today: "2026-12-02" }).rows[0];
    expect(r.term).toBe("short");
    expect(r.nextLongDays).toBeNull();
  });

  it("has no term for FDs and sorts unvalued holdings last by value", () => {
    expect(row(build(), "fd").term).toBe("none");
    const sorted = sortHoldingRows(build(), "value", "desc").map((r) => r.id);
    expect(sorted.slice(-2).sort()).toEqual(["coin", "gold"]);
    expect(sorted[0]).toBe("fd");
  });
});

describe("summarise", () => {
  const valuations = new Map<string, import("../prices/valuation").Valuation>([
    ["rel", { kind: "price", price: 2500, prevPrice: 2450, asOf: "2026-11-30", source: "nse" }],
    ["hdfc", { kind: "price", price: 1700, prevPrice: 1710, asOf: "2026-11-27", source: "nse" }],
    ["fd", { kind: "manual", value: 540000, asOf: "2026-10-01" }],
  ]);
  const rowsOf = (filters = {}) => buildHoldingRows(lots, none, assets, none, filters, { valuations, today: "2026-12-02" }).rows;

  it("gives returns as exactly value minus invested, over the valued holdings only", () => {
    const rows = rowsOf();
    const s = summarise(rows);
    const gold = rows.find((r) => r.id === "gold")!; // no price: not valued
    expect(s.valuedCount).toBe(3);
    expect(s.unvaluedCount).toBe(2); // gold ETF and the coin
    expect(s.returns).toBe(s.value - s.invested);
    // Invested must leave out the unvalued holdings' cost.
    expect(s.invested).toBe(rows.filter((r) => r.value !== null).reduce((x, r) => x + r.cost, 0));
    expect(s.unvaluedCost).toBe(gold.cost + rows.find((r) => r.id === "coin")!.cost);
    expect(s.asOf).toBe("2026-11-30");
  });

  it("stays consistent when rows are filtered, such as to stocks only", () => {
    const stocks = summarise(rowsOf({ category: ["Stocks & ETFs"] }));
    expect(stocks.valuedCount).toBe(2); // RELIANCE and HDFCBANK; GOLDBEES has no price
    expect(stocks.unvaluedCount).toBe(1);
    expect(stocks.returns).toBe(stocks.value - stocks.invested);
    expect(stocks.value).toBe(250000 + 80 * 1700);
    expect(stocks.invested).toBe(100 * 2000 + 50 * 1500 + (30 * 1600 + 20));
  });

  it("works out the day change against yesterday's value", () => {
    const s = summarise(rowsOf({ category: ["Stocks & ETFs"] }));
    // RELIANCE +50 x 100 = +5000, HDFCBANK -10 x 80 = -800
    expect(s.dayChange).toBe(4200);
    const prev = 100 * 2450 + 80 * 1710;
    expect(s.dayPct).toBeCloseTo((4200 / prev) * 100, 6);
  });

  it("is all zeros and null percentages when nothing is valued", () => {
    const s = summarise(buildHoldingRows(lots, none, assets, none, {}, { today: "2026-12-02" }).rows);
    expect(s).toMatchObject({ value: 0, invested: 0, returns: 0, returnsPct: null, dayPct: null, valuedCount: 0, asOf: null });
    expect(s.unvaluedCount).toBe(5); // all five holdings are unvalued without prices
  });
});
