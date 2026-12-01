// The Holdings list: what is held, where, and what it cost. Pure, so filters, search, sort and grouping are testable.
import { termState, type TermState } from "../../domain/longTerm";
import { ASSET_RULES, type AssetTypeId } from "../../domain/taxRules";
import { sortRows, type Dir } from "../../lib/sort";
import type { Valuation } from "../prices/valuation";

const EPS = 1e-9;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface ListLot {
  id: string;
  assetId: string;
  buyDate: string;
  qty: number;
  unitPrice: number;
  fees: number;
  platform?: string;
  /** Units factor of the buy date (splits). */
  u?: number;
}

export interface ListAsset {
  id: string;
  type: AssetTypeId;
  name: string;
  tags: string[];
}

export interface ListFilters {
  platform?: string[];
  category?: string[];
  exposure?: string[];
  tag?: string[];
}

export interface PlatformPart {
  platform: string;
  qty: number;
  cost: number;
}

/** A lot turning long-term within this many days is called out on its holding. */
export const TURNING_LONG_DAYS = 30;

export type TermSummary = "none" | "short" | "long" | "mixed";

/** What the holding is worth today. All null when no price or manual value is known. */
export interface HoldingValue {
  value: number | null;
  unrealised: number | null;
  returnPct: number | null;
  dayChange: number | null;
  dayPct: number | null;
  /** Date of the price, NAV or manual value used. */
  valueAsOf: string | null;
  valueSource: "amfi" | "nse" | "manual" | null;
  term: TermSummary;
  /** Fewest days until a lot that is in gain (or any lot, when unpriced) turns long-term. */
  nextLongDays: number | null;
}

export interface ListExtras {
  valuations?: Map<string, Valuation>;
  today?: string;
}

export interface HoldingRow extends HoldingValue {
  id: string;
  name: string;
  type: AssetTypeId;
  category: string;
  platforms: string[];
  /** Units held now, after any splits. */
  qty: number;
  /** What the units still held cost, with fees. */
  cost: number;
  avgCost: number;
  lastBuy: string;
  tags: string[];
  /** The same holding split by where it is held. */
  byPlatform: PlatformPart[];
}

export interface HoldingList {
  rows: HoldingRow[];
  /** Cost of the whole portfolio, ignoring filters, so "% of portfolio" means the same thing in any view. */
  portfolioTotal: number;
}

const passes = (sel: string[] | undefined, v: string | string[]) =>
  !sel?.length || (Array.isArray(v) ? v : [v]).some((x) => sel.includes(x));

const EMPTY_VALUE: HoldingValue = {
  value: null,
  unrealised: null,
  returnPct: null,
  dayChange: null,
  dayPct: null,
  valueAsOf: null,
  valueSource: null,
  term: "none",
  nextLongDays: null,
};

/**
 * Value, profit or loss, day change and tax term for one row. A market price is per unit; a manual value is for the
 * whole holding, so a row filtered to one platform gets its share by units. A holding with neither stays unvalued.
 */
export function valueRow(
  qty: number,
  cost: number,
  v: Valuation | undefined,
  lots: { qty: number; cost: number; term: TermState }[],
  holdingQty: number,
  termKnown: boolean,
): HoldingValue {
  const out: HoldingValue = { ...EMPTY_VALUE };
  const unitValue = v?.kind === "price" ? v.price : v?.kind === "manual" && holdingQty > 0 ? v.value / holdingQty : null;
  if (v && unitValue !== null) {
    const value = round2(qty * unitValue);
    out.value = value;
    out.unrealised = round2(value - cost);
    out.returnPct = cost > 0 ? (out.unrealised / cost) * 100 : null;
    out.valueAsOf = v.asOf;
    out.valueSource = v.kind === "price" ? v.source : "manual";
    if (v.kind === "price" && v.prevPrice !== null && v.prevPrice > 0) {
      out.dayChange = round2(qty * (v.price - v.prevPrice));
      out.dayPct = (v.price / v.prevPrice - 1) * 100;
    }
  }
  if (termKnown) {
    const termed = lots.filter((l) => l.term.kind !== "none");
    if (termed.length) {
      const longs = termed.filter((l) => l.term.kind === "long").length;
      out.term = longs === termed.length ? "long" : longs === 0 ? "short" : "mixed";
      const gainOf = (l: { qty: number; cost: number }) => (unitValue === null ? null : l.qty * unitValue - l.cost);
      const days = termed
        .filter((l) => l.term.kind === "short" && (gainOf(l) === null || (gainOf(l) as number) > 0))
        .map((l) => (l.term as { daysToLong: number }).daysToLong);
      out.nextLongDays = days.length ? Math.min(...days) : null;
    }
  }
  return out;
}

/**
 * One row per holding with something left. Cost is the FIFO remaining lots plus fees, each lot rounded once to the
 * paisa (the same rule as the dashboard mix, so the totals agree). Quantity is in today's units after splits.
 * Filters narrow the lots, so a platform filter shows only what is held there.
 */
export function buildHoldingRows(
  lots: ListLot[],
  sold: Map<string, number>,
  assets: Map<string, ListAsset>,
  unitsNow: Map<string, number>,
  filters: ListFilters = {},
  extras: ListExtras = {},
): HoldingList {
  const acc = new Map<string, HoldingRow>();
  const parts = new Map<string, { qty: number; cost: number; term: TermState }[]>();
  const totalQty = new Map<string, number>();
  let portfolioTotal = 0;

  for (const l of lots) {
    const rem = l.qty - (sold.get(l.id) ?? 0);
    const a = assets.get(l.assetId);
    if (rem <= EPS || !a) continue;
    const rule = ASSET_RULES[a.type];
    const platform = l.platform ?? "Other";
    const cost = round2(rem * (l.unitPrice + l.fees / l.qty));
    portfolioTotal += cost;
    const unitsLeft = (rem * (unitsNow.get(l.assetId) ?? 1)) / (l.u ?? 1);
    totalQty.set(a.id, (totalQty.get(a.id) ?? 0) + unitsLeft);

    if (
      !passes(filters.platform, platform) ||
      !passes(filters.category, rule.category) ||
      !passes(filters.exposure, rule.exposure) ||
      !passes(filters.tag, a.tags)
    ) {
      continue;
    }

    const qty = (rem * (unitsNow.get(l.assetId) ?? 1)) / (l.u ?? 1);
    const row = acc.get(a.id) ?? {
      id: a.id,
      name: a.name,
      type: a.type,
      category: rule.category,
      platforms: [],
      qty: 0,
      cost: 0,
      avgCost: 0,
      lastBuy: l.buyDate,
      tags: a.tags,
      byPlatform: [],
      ...EMPTY_VALUE,
    };
    parts.set(a.id, [...(parts.get(a.id) ?? []), { qty, cost, term: termState(l.buyDate, a.type, extras.today ?? "9999-12-31") }]);
    row.qty += qty;
    row.cost += cost;
    row.lastBuy = l.buyDate > row.lastBuy ? l.buyDate : row.lastBuy;
    const part = row.byPlatform.find((p) => p.platform === platform);
    if (part) {
      part.qty += qty;
      part.cost += cost;
    } else row.byPlatform.push({ platform, qty, cost });
    acc.set(a.id, row);
  }

  const rows = [...acc.values()].map((r) => {
    const byPlatform = r.byPlatform
      .map((p) => ({ ...p, cost: round2(p.cost) }))
      .sort((x, y) => y.cost - x.cost || x.platform.localeCompare(y.platform));
    const cost = round2(byPlatform.reduce((s, p) => s + p.cost, 0));
    return {
      ...r,
      cost,
      avgCost: r.qty > 0 ? cost / r.qty : 0,
      platforms: byPlatform.map((p) => p.platform).sort(),
      byPlatform,
      ...valueRow(r.qty, cost, extras.valuations?.get(r.id), parts.get(r.id) ?? [], totalQty.get(r.id) ?? r.qty, !!extras.today),
    };
  });
  return { rows, portfolioTotal: round2(portfolioTotal) };
}

/** Rows whose name, category, platform or tag contains the text, ignoring case. An empty search keeps everything. */
export function searchRows(rows: HoldingRow[], text: string): HoldingRow[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((r) =>
    [r.name, r.category, ASSET_RULES[r.type].subType, ...r.platforms, ...r.tags].some((s) => s.toLowerCase().includes(needle)),
  );
}

export const SORT_KEYS = ["value", "pl", "plp", "day", "invested", "name", "qty", "avg", "recent"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

const getters: Record<SortKey, (r: HoldingRow) => string | number> = {
  // Unvalued holdings sort last when high to low.
  value: (r) => r.value ?? -Infinity,
  pl: (r) => r.unrealised ?? -Infinity,
  plp: (r) => r.returnPct ?? -Infinity,
  day: (r) => r.dayPct ?? -Infinity,
  invested: (r) => r.cost,
  name: (r) => r.name,
  qty: (r) => r.qty,
  avg: (r) => r.avgCost,
  recent: (r) => r.lastBuy,
};

export const sortHoldingRows = (rows: HoldingRow[], key: SortKey, dir: Dir) => sortRows(rows, getters[key], dir);

export type GroupBy = "none" | "category" | "platform";
export const GROUP_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: "none", label: "No grouping" },
  { value: "category", label: "Group by category" },
  { value: "platform", label: "Group by platform" },
];

export interface HoldingGroup {
  /** Empty for the single ungrouped list. */
  key: string;
  rows: HoldingRow[];
  /** Sum of the rows' cost. */
  cost: number;
}

/**
 * Split rows into groups, largest group first, keeping each group's rows in the order given. Grouping by platform puts a
 * holding on two platforms in both, each time showing only the part held there.
 */
export function groupHoldingRows(rows: HoldingRow[], by: GroupBy): HoldingGroup[] {
  if (by === "none") return [{ key: "", rows, cost: round2(rows.reduce((s, r) => s + r.cost, 0)) }];
  const groups = new Map<string, HoldingRow[]>();
  for (const r of rows) {
    if (by === "category") groups.set(r.category, [...(groups.get(r.category) ?? []), r]);
    else {
      for (const p of r.byPlatform) {
        const share = r.qty > 0 ? p.qty / r.qty : 0;
        const value = r.value === null ? null : round2(r.value * share);
        const part: HoldingRow = {
          ...r,
          platforms: [p.platform],
          qty: p.qty,
          cost: p.cost,
          avgCost: p.qty > 0 ? p.cost / p.qty : 0,
          byPlatform: [p],
          value,
          unrealised: value === null ? null : round2(value - p.cost),
          returnPct: value === null || p.cost <= 0 ? null : ((value - p.cost) / p.cost) * 100,
          dayChange: r.dayChange === null ? null : round2(r.dayChange * share),
        };
        groups.set(p.platform, [...(groups.get(p.platform) ?? []), part]);
      }
    }
  }
  return [...groups.entries()]
    .map(([key, rs]) => ({ key, rows: rs, cost: round2(rs.reduce((s, r) => s + r.cost, 0)) }))
    .sort((a, b) => b.cost - a.cost || a.key.localeCompare(b.key));
}

/** The exposures and tags present, for the filter menus. */
export function filterOptions(assets: ListAsset[]) {
  return {
    categories: [...new Set(assets.map((a) => ASSET_RULES[a.type].category))].sort(),
    exposures: [...new Set(assets.map((a) => ASSET_RULES[a.type].exposure))].sort(),
    tags: [...new Set(assets.flatMap((a) => a.tags))].sort((a, b) => a.localeCompare(b)),
  };
}

export interface HoldingSummary {
  /** Today's worth of the valued holdings. */
  value: number;
  /** What those same holdings cost. Always the cost of exactly the holdings counted in `value`. */
  invested: number;
  /** value − invested, so the three always add up. */
  returns: number;
  returnsPct: number | null;
  /** Change since the previous close, over holdings that have one. */
  dayChange: number;
  dayPct: number | null;
  valuedCount: number;
  /** Holdings with no price or manual value: left out of all the figures above and counted here. */
  unvaluedCount: number;
  unvaluedCost: number;
  /** Latest price or value date among the valued holdings. */
  asOf: string | null;
}

/**
 * Totals for a set of rows (already filtered and searched). Value, invested and returns come from the SAME holdings,
 * the valued ones, so returns is exactly value minus invested. Unvalued holdings are reported, never mixed in.
 */
export function summarise(rows: HoldingRow[]): HoldingSummary {
  const valued = rows.filter((r) => r.value !== null);
  const unvalued = rows.filter((r) => r.value === null);
  const value = round2(valued.reduce((s, r) => s + (r.value ?? 0), 0));
  const invested = round2(valued.reduce((s, r) => s + r.cost, 0));
  const withDay = valued.filter((r) => r.dayChange !== null);
  const dayChange = round2(withDay.reduce((s, r) => s + (r.dayChange ?? 0), 0));
  const prevValue = withDay.reduce((s, r) => s + (r.value ?? 0) - (r.dayChange ?? 0), 0);
  const returns = round2(value - invested);
  return {
    value,
    invested,
    returns,
    returnsPct: invested > 0 ? (returns / invested) * 100 : null,
    dayChange,
    dayPct: prevValue > 0 ? (dayChange / prevValue) * 100 : null,
    valuedCount: valued.length,
    unvaluedCount: unvalued.length,
    unvaluedCost: round2(unvalued.reduce((s, r) => s + r.cost, 0)),
    asOf: valued.reduce<string | null>((d, r) => (r.valueAsOf && (!d || r.valueAsOf > d) ? r.valueAsOf : d), null),
  };
}
