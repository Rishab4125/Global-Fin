// Downloads the free end-of-day files and stores the prices of securities someone holds. Never throws for a bad
// source: each failure is reported, and the last good price stays in place.
import { inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { assets, prices } from "@/db/schema";
import { addDays, todayIso } from "@/domain/dates";
import { isAssetType } from "@/domain/taxRules";
import { priceTarget, type PriceTarget } from "./keys";
import { parseAmfiNav, parseEquityList, parseNseBhavcopy, type CloseRow, type NavRow } from "./parsers";
import { planPriceWrites, type StoredPrice } from "./plan";

const AMFI_URL = "https://portal.amfiindia.com/spages/NAVAll.txt";
const NSE_FILE = (d: string) => {
  const [y, m, day] = d.split("-");
  return `https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_${day}${m}${y}.csv`;
};
const NSE_EQUITY_LIST = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv";
const UA = "Mozilla/5.0 (compatible; GlobalFin/1.0; personal portfolio tracker)";

export interface RefreshResult {
  updated: number;
  /** Holdings looked up and not found, as price keys. */
  missing: string[];
  errors: string[];
  navDate: string | null;
  closeDate: string | null;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(25_000), cache: "no-store" });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res.text();
}

/** The latest NSE file: today's if it is out, else the last trading day within a week. */
async function fetchLatestClose(today: string): Promise<CloseRow[]> {
  for (let back = 0; back < 8; back++) {
    const day = addDays(today, -back);
    try {
      const rows = parseNseBhavcopy(await fetchText(NSE_FILE(day)));
      if (rows.length) return rows;
    } catch {
      // holiday or not published yet: try the day before
    }
  }
  throw new Error("No NSE end-of-day file found in the last week");
}

export async function refreshPrices(today = todayIso()): Promise<RefreshResult> {
  const result: RefreshResult = { updated: 0, missing: [], errors: [], navDate: null, closeDate: null };

  const held = await db.select({ type: assets.type, name: assets.name, isin: assets.isin }).from(assets);
  const byKey = new Map<string, PriceTarget>();
  for (const a of held) {
    const t = isAssetType(a.type) ? priceTarget({ type: a.type, name: a.name, isin: a.isin }) : null;
    if (t) byKey.set(t.keys.join("|"), t);
  }
  const targets = [...byKey.values()];
  if (!targets.length) return result;

  let nav: NavRow[] = [];
  let closes: CloseRow[] = [];
  let equityIsins = new Map<string, string>();

  if (targets.some((t) => t.source === "amfi")) {
    try {
      nav = parseAmfiNav(await fetchText(AMFI_URL));
      if (!nav.length) throw new Error("AMFI file had no NAV rows");
      result.navDate = nav.reduce((d, r) => (r.asOf > d ? r.asOf : d), "");
    } catch (e) {
      result.errors.push(`Mutual fund NAVs: ${(e as Error).message}`);
    }
  }
  if (targets.some((t) => t.source === "nse")) {
    try {
      closes = await fetchLatestClose(today);
      result.closeDate = closes[0]?.asOf ?? null;
    } catch (e) {
      result.errors.push(`Stock prices: ${(e as Error).message}`);
    }
    // Only needed to match holdings saved with an ISIN; symbol matching still works without it.
    if (closes.length && targets.some((t) => t.source === "nse" && t.isin)) {
      try {
        equityIsins = parseEquityList(await fetchText(NSE_EQUITY_LIST));
      } catch {
        // fine: fall back to symbol matching
      }
    }
  }
  if (!nav.length && !closes.length) return result;

  const wanted = [...new Set(targets.flatMap((t) => t.keys))];
  const stored = await db.select().from(prices).where(inArray(prices.key, wanted));
  const existing = new Map<string, StoredPrice>(
    stored.map((r) => [r.key, { price: Number(r.price), asOf: r.asOf, prevPrice: r.prevPrice === null ? null : Number(r.prevPrice), prevAsOf: r.prevAsOf }]),
  );

  const usable = targets.filter((t) => (t.source === "amfi" ? nav.length : closes.length) > 0);
  const { writes, missing } = planPriceWrites({ targets: usable, nav, closes, equityIsins, existing });
  result.missing = missing;

  for (let i = 0; i < writes.length; i += 500) {
    const chunk = writes.slice(i, i + 500).map((w) => ({
      key: w.key,
      price: String(w.price),
      prevPrice: w.prevPrice === null ? null : String(w.prevPrice),
      asOf: w.asOf,
      prevAsOf: w.prevAsOf,
      source: w.source,
      name: w.name,
      category: w.category,
      updatedAt: new Date(),
    }));
    await db
      .insert(prices)
      .values(chunk)
      .onConflictDoUpdate({
        target: prices.key,
        set: {
          price: sql`excluded.price`,
          prevPrice: sql`excluded.prev_price`,
          asOf: sql`excluded.as_of`,
          prevAsOf: sql`excluded.prev_as_of`,
          source: sql`excluded.source`,
          name: sql`excluded.name`,
          category: sql`excluded.category`,
          updatedAt: sql`excluded.updated_at`,
        },
      });
    result.updated += chunk.length;
  }
  return result;
}
