// Tax figures for the Analyser, built on the same engine as the Gains tab (computeRealised), so the numbers agree.
import { financialYear } from "../../domain/dates";
import { allocateFifo, type Lot } from "../../domain/fifo";
import { computeRealised, round2, type GainEvent, type RealisedRow, type SaleEvent } from "../../domain/gains";
import { equityExemptionFor } from "../../domain/taxRules";
import type { Position } from "./positions";

export interface FyTax {
  fy: string;
  /** Net short-term and long-term capital gain (losses included). */
  stcg: number;
  ltcg: number;
  /** Dividends and other slab-rate income. */
  income: number;
  /** The yearly equity LTCG exemption, how much was used and what is left. */
  exemptionTotal: number;
  exemptionUsed: number;
  exemptionLeft: number;
  /** Estimated tax with cess. */
  tax: number;
  rows: RealisedRow[];
}

/** One financial year from the engine's rows: what was gained, how much exemption is used and the tax. */
export function fyTax(all: RealisedRow[], fy: string): FyTax {
  const rows = all.filter((r) => r.fy === fy).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const sum = (f: (r: RealisedRow) => number) => round2(rows.reduce((s, r) => s + f(r), 0));
  const exemptionTotal = equityExemptionFor(`${fy.slice(0, 4)}-04-01`);
  const exemptionUsed = sum((r) => r.exemptionUsed);
  return {
    fy,
    stcg: sum((r) => r.stcg),
    ltcg: sum((r) => r.ltcg),
    income: sum((r) => r.income),
    exemptionTotal,
    exemptionUsed,
    exemptionLeft: round2(Math.max(0, exemptionTotal - exemptionUsed)),
    tax: sum((r) => r.tax),
    rows,
  };
}

/**
 * Pretend sales of whole holdings at today's value, using the oldest lots first, exactly as a real sale would.
 * `only` limits it to some holdings. Holdings with no value are skipped.
 */
export function simulatedSales(
  positions: Position[],
  lots: Lot[],
  sold: Map<string, number>,
  unitsNow: Map<string, number>,
  today: string,
  only?: Set<string>,
): SaleEvent[] {
  const remaining = new Map(lots.map((l) => [l.id, l.qty - (sold.get(l.id) ?? 0)]));
  const out: SaleEvent[] = [];
  for (const p of positions) {
    if (p.price === null || (only && !only.has(p.assetId))) continue;
    const u = unitsNow.get(p.assetId) ?? 1;
    const { allocations, shortfall } = allocateFifo(
      lots.filter((l) => l.assetId === p.assetId),
      remaining,
      p.qty,
      today,
      u,
    );
    if (shortfall > 1e-6) continue;
    out.push({
      kind: "sale",
      id: `sim:${p.assetId}`,
      assetId: p.assetId,
      assetName: p.name,
      assetType: p.type,
      date: today,
      qty: p.qty,
      price: p.price,
      fees: 0,
      applyTax: true,
      exemptRedemption: false,
      allocations,
      u,
    });
  }
  return out;
}

const taxIn = (rows: RealisedRow[], fy: string) => rows.filter((r) => r.fy === fy).reduce((s, r) => s + r.tax, 0);

/**
 * How much the tax for today's financial year changes if these pretend sales happened today. The engine decides:
 * losses offset gains, the exemption is used up, and the same year's real sales count. Negative means tax goes down.
 */
export function taxChangeIfSold(events: GainEvent[], lots: Lot[], slabRate: number, sim: SaleEvent[], today: string): number {
  if (!sim.length) return 0;
  const fy = financialYear(today);
  const before = taxIn(computeRealised(events, lots, slabRate), fy);
  const after = taxIn(computeRealised([...events, ...sim], lots, slabRate), fy);
  return round2(after - before);
}

export type TaxEventKind = "gain" | "loss";

/**
 * The biggest tax events of a year. "gain": events that made money (including dividends and other income), the most tax
 * first, then the biggest gain. "loss": events that lost money, the biggest loss first. Also returns how many exist.
 */
export function topTaxEvents(rows: RealisedRow[], kind: TaxEventKind, n: number): { shown: RealisedRow[]; total: number } {
  const pool = rows.filter((r) => (kind === "gain" ? r.gain > 0 : r.gain < 0));
  const sorted = [...pool].sort((a, b) => (kind === "gain" ? b.tax - a.tax || b.gain - a.gain : a.gain - b.gain));
  return { shown: sorted.slice(0, n), total: pool.length };
}
