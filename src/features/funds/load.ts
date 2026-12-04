import { db } from "@/db/client";
import { fundReturns } from "@/db/schema";
import type { FundRow } from "./cards";

/** "unavailable" when the table cannot be read (the slice G database script has not been run). */
export type FundData = { kind: "ok"; rows: FundRow[] } | { kind: "unavailable" };

const num = (v: string | null) => (v === null ? null : Number(v));

export async function loadFundRows(): Promise<FundData> {
  try {
    const rows = await db.select().from(fundReturns);
    return {
      kind: "ok",
      rows: rows.map((r) => ({
        code: r.code,
        isins: r.isins ? r.isins.split(",") : [],
        name: r.name,
        category: r.category,
        r1: num(r.r1),
        r3: num(r.r3),
        r5: num(r.r5),
        asOf: r.asOf,
        firstNav: r.firstNav,
      })),
    };
  } catch (e) {
    console.error("Could not load fund returns.", e);
    return { kind: "unavailable" };
  }
}
