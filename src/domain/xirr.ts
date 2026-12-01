// XIRR: the annual rate that makes dated cash flows add up to zero (money-weighted return).
// Outflows (buys) are negative, inflows (sales, dividends, today's value) are positive.
import { daysBetween } from "./dates";

export interface CashFlow {
  date: string;
  amount: number;
}

export interface XirrOptions {
  /** Return null when the flows span fewer days than this (a few weeks annualise into silly numbers). */
  minDays?: number;
}

const npv = (flows: CashFlow[], t0: string, rate: number) =>
  flows.reduce((s, f) => s + f.amount / Math.pow(1 + rate, daysBetween(t0, f.date) / 365), 0);

/**
 * Annualised rate as a fraction (0.12 is 12%), or null when it cannot be worked out: no outflow or no inflow,
 * everything on one day, too short a history, or no solution. Solved by bisection, which cannot overshoot.
 */
export function xirr(input: CashFlow[], opts: XirrOptions = {}): number | null {
  const flows = input.filter((f) => Number.isFinite(f.amount) && f.amount !== 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const t0 = flows[0].date;
  const span = daysBetween(t0, flows[flows.length - 1].date);
  if (span <= 0 || span < (opts.minDays ?? 0)) return null;

  let lo = -0.9999;
  let hi = 10; // 1000% a year
  let fLo = npv(flows, t0, lo);
  const fHi = npv(flows, t0, hi);
  if (!Number.isFinite(fLo) || !Number.isFinite(fHi) || fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(flows, t0, mid);
    if (Math.abs(fMid) < 1e-7 || hi - lo < 1e-12) return mid;
    if (fLo * fMid < 0) hi = mid;
    else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}
