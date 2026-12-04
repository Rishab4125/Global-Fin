"use server";

import { desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { fundReturns } from "@/db/schema";
import { requireUser } from "@/features/auth/session";
import type { ActionState } from "@/features/portfolio/actionState";
import { refreshFunds } from "./refresh";

/** Fetch fund history now. Each press does as much as fits in about 40 seconds; press again to continue. */
export async function refreshFundsAction(): Promise<ActionState> {
  await requireUser();
  try {
    const [last] = await db.select({ at: fundReturns.updatedAt }).from(fundReturns).orderBy(desc(fundReturns.updatedAt)).limit(1);
    // A run in progress writes every few seconds, so a very recent write means another run is still going.
    if (last && Date.now() - last.at.getTime() < 20_000) return { error: "Fund data was updated a moment ago." };
  } catch {
    return { error: "The fund data table is missing. Run scripts/p1-funds.sql first." };
  }
  const r = await refreshFunds();
  revalidatePath("/analyser");
  if (r.errors.length && r.fetched === 0) return { error: r.errors.join(" ") };
  if (r.remaining > 0) return { error: `Updated ${r.fetched} funds, ${r.remaining} to go. Press again, or the daily update will finish them.` };
  return { ok: true };
}
