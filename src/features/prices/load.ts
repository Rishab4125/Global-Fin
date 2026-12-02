import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { manualValues, prices } from "@/db/schema";
import { priceTarget } from "./keys";
import { pickValuations, type Valuation } from "./valuation";

async function load(userId: string, assets: { id: string; type: import("@/domain/taxRules").AssetTypeId; name: string; isin: string | null }[]): Promise<Map<string, Valuation>> {
  const keys = [...new Set(assets.flatMap((a) => priceTarget(a)?.keys ?? []))];
  const [priceRows, manualRows] = await Promise.all([
    keys.length ? db.select().from(prices).where(inArray(prices.key, keys)) : Promise.resolve([]),
    db.select().from(manualValues).where(eq(manualValues.userId, userId)),
  ]);
  return pickValuations(
    assets,
    priceRows.map((p) => ({ key: p.key, price: Number(p.price), prevPrice: p.prevPrice === null ? null : Number(p.prevPrice), asOf: p.asOf, source: p.source })),
    manualRows.map((m) => ({ assetId: m.assetId, value: Number(m.value), asOf: m.asOf })),
  );
}

/**
 * Values for the given holdings. If the price tables cannot be read (for instance the P0 database script has not been
 * run yet), the app keeps working on cost alone instead of failing the page, and the problem is logged.
 */
export async function loadValuations(
  userId: string,
  assets: { id: string; type: import("@/domain/taxRules").AssetTypeId; name: string; isin: string | null }[],
): Promise<Map<string, Valuation>> {
  try {
    return await load(userId, assets);
  } catch (e) {
    console.error("Could not load prices or manual values; showing cost only.", e);
    return new Map();
  }
}

export interface ValueEntry {
  id: string;
  assetId: string;
  value: number;
  asOf: string;
}

/** Every value the user entered for a holding with no price, for the Activity feed. Empty if the table is unreadable. */
export async function loadValueHistory(userId: string): Promise<ValueEntry[]> {
  try {
    const rows = await db.select().from(manualValues).where(eq(manualValues.userId, userId));
    return rows.map((r) => ({ id: r.id, assetId: r.assetId, value: Number(r.value), asOf: r.asOf }));
  } catch (e) {
    console.error("Could not load value history.", e);
    return [];
  }
}
