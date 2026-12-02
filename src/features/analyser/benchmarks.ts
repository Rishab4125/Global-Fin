// Benchmark comparison: what the same money would have earned in an index fund on the same days. Pure.
// The index funds' own NAV history stands in for the index. A Direct Growth index fund reinvests dividends and costs
// about 0.2% a year, so it tracks the index's total return closely.
import { xirr, type CashFlow } from "../../domain/xirr";

export interface Benchmark {
  id: string;
  label: string;
  /** AMFI scheme code of the Direct Growth index fund used as the stand-in. */
  code: number;
  proxy: string;
}

export const BENCHMARKS: Benchmark[] = [
  { id: "nifty50", label: "Nifty 50", code: 120716, proxy: "UTI Nifty 50 Index Fund, Direct Growth" },
  { id: "nifty500", label: "Nifty 500", code: 147625, proxy: "Motilal Oswal Nifty 500 Index Fund, Direct Growth" },
  { id: "midcap150", label: "Nifty Midcap 150", code: 147622, proxy: "Motilal Oswal Nifty Midcap 150 Index Fund, Direct Growth" },
  { id: "smallcap250", label: "Nifty Smallcap 250", code: 147623, proxy: "Motilal Oswal Nifty Smallcap 250 Index Fund, Direct Growth" },
  { id: "sensex", label: "Sensex", code: 119065, proxy: "HDFC BSE Sensex Index Fund, Direct Growth" },
];
export const DEFAULT_BENCHMARK = "nifty50";

export const benchmarkById = (id: string | undefined): Benchmark => BENCHMARKS.find((b) => b.id === id) ?? BENCHMARKS[0];

export interface NavPoint {
  date: string;
  nav: number;
}

/** mfapi.in history: `{ data: [{ date: "01-12-2026", nav: "182.42" }, ...] }`, newest first. Returns oldest first. */
export function parseMfapi(json: unknown): NavPoint[] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const out: NavPoint[] = [];
  for (const row of data) {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String((row as { date?: unknown })?.date ?? ""));
    const nav = Number((row as { nav?: unknown })?.nav);
    if (m && Number.isFinite(nav) && nav > 0) out.push({ date: `${m[3]}-${m[2]}-${m[1]}`, nav });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The NAV on a date, or the last one before it (weekends and holidays). Null before the series starts. */
export function navOn(series: NavPoint[], date: string): number | null {
  let lo = 0;
  let hi = series.length - 1;
  let found: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].date <= date) {
      found = series[mid].nav;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export type BenchmarkResult =
  | { kind: "ok"; xirr: number }
  /** The index fund is younger than some of your investments, so a fair comparison is not possible. */
  | { kind: "short"; from: string }
  | { kind: "none" };

/**
 * XIRR if every rupee you put in (and took out) had gone into the index fund on the same days. `past` is your cash flows
 * without today's value; the end value is the index units you would still hold, at today's NAV. Percentage.
 */
export function benchmarkXirr(past: CashFlow[], series: NavPoint[], today: string): BenchmarkResult {
  if (!series.length || !past.length) return { kind: "none" };
  if (past.some((f) => f.date < series[0].date)) return { kind: "short", from: series[0].date };
  let units = 0;
  for (const f of past) {
    const nav = navOn(series, f.date);
    if (nav === null) return { kind: "none" };
    units -= f.amount / nav;
  }
  const end = navOn(series, today);
  if (end === null) return { kind: "none" };
  const r = xirr([...past, { date: today, amount: units * end }], { minDays: 90 });
  return r === null ? { kind: "none" } : { kind: "ok", xirr: r * 100 };
}
