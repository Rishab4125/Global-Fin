// Annualised returns of a mutual fund from its own NAV history, and which scheme names count as Direct Growth. Pure.
import { navOn, type NavPoint } from "../analyser/benchmarks";

/** The same calendar day `years` earlier (29 Feb falls back to 28 Feb). */
export function yearsBefore(iso: string, years: number): string {
  const [y, m, d] = iso.split("-");
  const target = `${Number(y) - years}-${m}-${d}`;
  const t = new Date(`${target}T00:00:00Z`);
  return Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== target ? `${Number(y) - years}-${m}-28` : target;
}

/** Annualised return in percent over the last `years` years, or null when the history does not reach back that far. */
export function cagr(series: NavPoint[], years: number): number | null {
  if (series.length < 2) return null;
  const last = series[series.length - 1];
  const start = yearsBefore(last.date, years);
  if (series[0].date > start) return null;
  const from = navOn(series, start);
  if (from === null || from <= 0) return null;
  return (Math.pow(last.nav / from, 1 / years) - 1) * 100;
}

export interface FundReturns {
  asOf: string;
  firstNav: string;
  r1: number | null;
  r3: number | null;
  r5: number | null;
}

/** Null when there is no usable history. */
export function fundReturns(series: NavPoint[]): FundReturns | null {
  if (series.length < 2) return null;
  return { asOf: series[series.length - 1].date, firstNav: series[0].date, r1: cagr(series, 1), r3: cagr(series, 3), r5: cagr(series, 5) };
}

/** The scheme listing names every plan and option; the comparison set is Direct plans with the Growth option. */
export function isDirectGrowth(name: string): boolean {
  return /direct/i.test(name) && /growth/i.test(name) && !/idcw|dividend|bonus|payout|reinvest|regular/i.test(name);
}

export type PlanKind = "Direct" | "Regular" | "Unknown";
export const planOf = (name: string): PlanKind => (/regular/i.test(name) ? "Regular" : /direct/i.test(name) ? "Direct" : "Unknown");
