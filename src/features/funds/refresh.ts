// Fetches NAV history from mfapi.in for the funds people hold and the Direct Growth funds in the same categories, and
// stores 1, 3 and 5 year returns. Runs inside a time budget and picks up where it stopped on the next run.
import { inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { assets, fundReturns } from "@/db/schema";
import { parseMfapi } from "@/features/analyser/benchmarks";
import { parseAmfiNav, type NavRow } from "@/features/prices/parsers";
import { fetchOrder, fullName, wantedSchemes } from "./plan";
import { fundReturns as computeReturns } from "./returns";

const AMFI_URL = "https://portal.amfiindia.com/spages/NAVAll.txt";
const UA = "Mozilla/5.0 (compatible; GlobalFin/1.0; personal portfolio tracker)";
const CONCURRENCY = 5;

export interface FundRefreshResult {
  /** Funds fetched in this run. */
  fetched: number;
  /** Funds still waiting for a later run. */
  remaining: number;
  errors: string[];
}

async function fetchSeries(code: string) {
  const res = await fetch(`https://api.mfapi.in/mf/${code}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`mfapi answered ${res.status}`);
  return parseMfapi(await res.json());
}

export async function refreshFunds(budgetMs = 40_000, now = new Date()): Promise<FundRefreshResult> {
  const result: FundRefreshResult = { fetched: 0, remaining: 0, errors: [] };
  const started = Date.now();

  const rows = await db.select({ type: assets.type, isin: assets.isin }).from(assets);
  const held = new Set(rows.filter((r) => (r.type === "equity_mf" || r.type === "debt_mf") && r.isin).map((r) => (r.isin as string).trim().toUpperCase()));
  if (!held.size) return result;

  let nav: NavRow[];
  try {
    const res = await fetch(AMFI_URL, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(25_000), cache: "no-store" });
    if (!res.ok) throw new Error(`AMFI answered ${res.status}`);
    nav = parseAmfiNav(await res.text());
    if (!nav.length) throw new Error("AMFI file had no NAV rows");
  } catch (e) {
    result.errors.push(`Fund list: ${(e as Error).message}`);
    return result;
  }

  const wanted = wantedSchemes(nav, held);
  const stored = wanted.length
    ? await db.select({ code: fundReturns.code, at: fundReturns.updatedAt }).from(fundReturns).where(inArray(fundReturns.code, wanted.map((w) => w.code)))
    : [];
  const queue = fetchOrder(wanted, new Map(stored.map((s) => [s.code, s.at])), held, now);
  result.remaining = queue.length;

  let next = 0;
  const worker = async () => {
    while (next < queue.length && Date.now() - started < budgetMs) {
      const r = queue[next++];
      try {
        const out = computeReturns(await fetchSeries(r.code));
        result.remaining--;
        if (!out) continue;
        const values = {
          code: r.code,
          isins: r.isins.join(","),
          name: fullName(r),
          category: r.category ?? "",
          r1: out.r1 === null ? null : String(out.r1),
          r3: out.r3 === null ? null : String(out.r3),
          r5: out.r5 === null ? null : String(out.r5),
          asOf: out.asOf,
          firstNav: out.firstNav,
          updatedAt: new Date(),
        };
        await db.insert(fundReturns).values(values).onConflictDoUpdate({ target: fundReturns.code, set: values });
        result.fetched++;
      } catch (e) {
        if (result.errors.length < 3) result.errors.push(`${r.name}: ${(e as Error).message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return result;
}
