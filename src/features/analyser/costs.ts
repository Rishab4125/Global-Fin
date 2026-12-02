// What trading costs: fees as recorded, by platform, and the extra tax paid for selling before the long-term date. Pure.
// Fees are only what the user's records hold. Many imports carry no brokerage, STT or other charges, so this reports
// how many trades have fee data and never presents a missing fee as zero cost.
import { financialYear } from "../../domain/dates";
import type { Lot } from "../../domain/fifo";
import type { MiscEvent, RealisedRow, SaleEvent } from "../../domain/gains";
import { ASSET_RULES, CESS, equityRatesFor, type Rate } from "../../domain/taxRules";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface PlatformCost {
  platform: string;
  /** Purchases and sales in the year. */
  trades: number;
  /** How many of them have a fee recorded. */
  recorded: number;
  /** Cash value traded (units times price), buys plus sells. */
  turnover: number;
  fees: number;
}

export interface CostsSummary {
  fy: string;
  platforms: PlatformCost[];
  fees: number;
  turnover: number;
  trades: number;
  recorded: number;
  /** Fees over turnover, only when most trades have a fee recorded; otherwise it would understate the cost. */
  feePct: number | null;
}

/** Fee coverage needed before a fee percentage is shown. */
export const MIN_COVERAGE = 0.5;

export function costsFor(fy: string, lots: Lot[], sales: SaleEvent[], misc: MiscEvent[]): CostsSummary {
  const acc = new Map<string, PlatformCost>();
  const at = (platform: string) => {
    const p = acc.get(platform) ?? { platform, trades: 0, recorded: 0, turnover: 0, fees: 0 };
    acc.set(platform, p);
    return p;
  };
  const lotById = new Map(lots.map((l) => [l.id, l]));

  for (const l of lots) {
    // A bonus lot cost nothing and is not a trade.
    if (financialYear(l.buyDate) !== fy || l.eventId || l.unitPrice <= 0) continue;
    const p = at(l.platform ?? "Other");
    p.trades += 1;
    p.turnover += l.qty * l.unitPrice;
    p.fees += l.fees;
    if (l.fees > 0) p.recorded += 1;
  }

  for (const s of sales) {
    if (financialYear(s.date) !== fy) continue;
    // A sale can draw on lots held in several places: share its value and fee by the units taken from each.
    const total = s.allocations.reduce((sum, a) => sum + a.qty, 0);
    const shares = new Map<string, number>();
    for (const a of s.allocations) {
      const platform = lotById.get(a.lotId)?.platform ?? "Other";
      shares.set(platform, (shares.get(platform) ?? 0) + (total > 0 ? a.qty / total : 0));
    }
    if (shares.size === 0) shares.set("Other", 1);
    for (const [platform, share] of shares) {
      const p = at(platform);
      p.trades += share;
      p.turnover += s.qty * s.price * share;
      p.fees += s.fees * share;
      if (s.fees > 0) p.recorded += share;
    }
  }

  // Brokerage typed on misc entries has no platform.
  for (const m of misc) {
    if (financialYear(m.date) !== fy || m.brokerage <= 0) continue;
    at("Misc entries").fees += m.brokerage;
  }

  const platforms = [...acc.values()]
    .map((p) => ({ ...p, trades: round2(p.trades), recorded: round2(p.recorded), turnover: round2(p.turnover), fees: round2(p.fees) }))
    .sort((a, b) => b.turnover - a.turnover || a.platform.localeCompare(b.platform));
  const sum = (f: (p: PlatformCost) => number) => round2(platforms.reduce((s, p) => s + f(p), 0));
  const trades = sum((p) => p.trades);
  const recorded = sum((p) => p.recorded);
  const turnover = sum((p) => p.turnover);
  const fees = sum((p) => p.fees);
  return {
    fy,
    platforms,
    fees,
    turnover,
    trades,
    recorded,
    feePct: turnover > 0 && trades > 0 && recorded / trades >= MIN_COVERAGE ? (fees / turnover) * 100 : null,
  };
}

const rateOf = (r: Rate, slab: number) => (r.kind === "flat" ? r.rate : r.kind === "slab" ? slab : 0);

export interface EarlySale {
  id: string;
  label: string;
  date: string;
  gain: number;
  /** Tax paid beyond what the same gain would cost after the long-term date. */
  extra: number;
}

/**
 * The extra tax from selling at a gain before the long-term date: the difference between the short-term and the
 * long-term rate on that gain, with cess. Only sales of types that have a long-term date. An estimate; the tax-free
 * yearly limit on long-term equity gains could make the real difference larger.
 */
export function earlySaleTax(rows: RealisedRow[], fy: string, slabRate: number): { total: number; sales: EarlySale[] } {
  const sales: EarlySale[] = [];
  for (const r of rows) {
    if (r.fy !== fy || r.kind !== "sale" || r.stcg <= 0) continue;
    const rule = ASSET_RULES[r.assetType];
    if (rule.longTermMonths === null) continue;
    const eq = rule.usesEquityExemption ? equityRatesFor(r.date) : null;
    const shortRate = eq ? eq.stcg : rateOf(rule.stcg, slabRate);
    const longRate = eq ? eq.ltcg : rateOf(rule.ltcg, slabRate);
    const extra = (shortRate - longRate) * r.stcg * (1 + CESS);
    if (extra > 0) sales.push({ id: r.id, label: r.label, date: r.date, gain: r.stcg, extra: round2(extra) });
  }
  sales.sort((a, b) => b.extra - a.extra);
  return { total: round2(sales.reduce((s, x) => s + x.extra, 0)), sales };
}
