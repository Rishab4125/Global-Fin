// Performance numbers: return by category, what drove the gains, and how concentrated the holdings are. Pure.
import type { CorporateAction } from "../../domain/corporateActions";
import type { Lot } from "../../domain/fifo";
import type { SaleEvent } from "../../domain/gains";
import { ASSET_RULES, type AssetTypeId } from "../../domain/taxRules";
import { portfolioXirr } from "../portfolio/returns";
import type { Position } from "./positions";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface CategoryRow {
  category: string;
  holdings: number;
  /** What the valued holdings in this category cost, are worth now, and the difference. */
  invested: number;
  value: number;
  gain: number;
  /** Gain over invested, on what is held now. */
  returnPct: number | null;
  /** Annualised, from every dated flow in the category including sales already made. Null when it cannot be worked out. */
  xirr: number | null;
  /** Share of everything valued. */
  share: number;
}

/**
 * One row per category, over valued holdings only (the same rule as the Holdings summary). Return % is on what is held
 * today; XIRR also counts sales and dividends already realised, so the two answer different questions.
 */
export function categoryRows(
  positions: Position[],
  assets: { id: string; type: AssetTypeId }[],
  lots: Lot[],
  sales: SaleEvent[],
  actions: CorporateAction[],
  today: string,
): CategoryRow[] {
  const valued = positions.filter((p) => p.value !== null);
  const total = valued.reduce((s, p) => s + (p.value ?? 0), 0);
  const valueNow = new Map(valued.map((p) => [p.assetId, p.value ?? 0]));
  const heldIds = new Set(positions.map((p) => p.assetId));

  const out: CategoryRow[] = [];
  for (const category of new Set(valued.map((p) => ASSET_RULES[p.type].category))) {
    const mine = valued.filter((p) => ASSET_RULES[p.type].category === category);
    const invested = round2(mine.reduce((s, p) => s + p.cost, 0));
    const value = round2(mine.reduce((s, p) => s + (p.value ?? 0), 0));
    const inCategory = assets.filter((a) => ASSET_RULES[a.type].category === category);
    out.push({
      category,
      holdings: mine.length,
      invested,
      value,
      gain: round2(value - invested),
      returnPct: invested > 0 ? ((value - invested) / invested) * 100 : null,
      xirr: portfolioXirr(inCategory, lots, sales, actions, valueNow, heldIds, today),
      share: total > 0 ? (value / total) * 100 : 0,
    });
  }
  return out;
}

export interface Contributor {
  assetId: string;
  name: string;
  gain: number;
  returnPct: number | null;
}

/** The holdings that added most, and cost most, in rupees. Valued holdings only. */
export function contributors(positions: Position[], each = 3): { top: Contributor[]; bottom: Contributor[] } {
  const rows: Contributor[] = positions
    .filter((p) => p.gain !== null)
    .map((p) => ({ assetId: p.assetId, name: p.name, gain: p.gain ?? 0, returnPct: p.cost > 0 ? ((p.gain ?? 0) / p.cost) * 100 : null }));
  return {
    top: rows.filter((r) => r.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, each),
    bottom: rows.filter((r) => r.gain < 0).sort((a, b) => a.gain - b.gain).slice(0, each),
  };
}

export interface Concentration {
  /** Valued investments counted (real estate excluded, since it cannot be sold in parts). */
  total: number;
  top5Share: number;
  largest: { name: string; share: number } | null;
  /** Shares and equity funds held. */
  equityHoldings: number;
}

export function concentration(positions: Position[]): Concentration {
  const inv = positions.filter((p) => p.value !== null && ASSET_RULES[p.type].exposure !== "Real estate");
  const total = inv.reduce((s, p) => s + (p.value ?? 0), 0);
  const sorted = [...inv].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const top5 = sorted.slice(0, 5).reduce((s, p) => s + (p.value ?? 0), 0);
  return {
    total,
    top5Share: total > 0 ? (top5 / total) * 100 : 0,
    largest: sorted[0] && total > 0 ? { name: sorted[0].name, share: ((sorted[0].value ?? 0) / total) * 100 } : null,
    equityHoldings: inv.filter((p) => ASSET_RULES[p.type].exposure === "Equity").length,
  };
}

export type Measure = "return" | "xirr" | "gain";
export type RankedRow = CategoryRow & { rank: number | null };

/**
 * Orders categories by the chosen measure and numbers them. XIRR is the rank (it counts when money went in and what was
 * already sold). A category with no value for the measure (under 90 days of history, or real estate) is not ranked and
 * is listed apart. Gain only shows size, so it is sorted but never numbered. If no category has an XIRR, Return % ranks
 * instead and `fellBack` says so.
 */
export function rankCategories(
  rows: CategoryRow[],
  measure: Measure,
): { ranked: RankedRow[]; unranked: CategoryRow[]; measure: Measure; fellBack: boolean } {
  const value = (r: CategoryRow, m: Measure) => (m === "return" ? r.returnPct : m === "xirr" ? r.xirr : r.gain);
  if (measure === "gain") {
    const sorted = [...rows].sort((a, b) => b.gain - a.gain);
    return { ranked: sorted.map((r) => ({ ...r, rank: null })), unranked: [], measure, fellBack: false };
  }
  let use = measure;
  let fellBack = false;
  if (use === "xirr" && rows.length > 0 && !rows.some((r) => r.xirr !== null)) {
    use = "return";
    fellBack = true;
  }
  const ok = rows.filter((r) => value(r, use) !== null);
  const sorted = [...ok].sort((a, b) => (value(b, use) as number) - (value(a, use) as number) || b.value - a.value);
  return {
    ranked: sorted.map((r, i) => ({ ...r, rank: i + 1 })),
    unranked: rows.filter((r) => value(r, use) === null),
    measure: use,
    fellBack,
  };
}
