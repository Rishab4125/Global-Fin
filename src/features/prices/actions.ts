"use server";

import { desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { prices } from "@/db/schema";
import { requireUser } from "@/features/auth/session";
import type { ActionState } from "@/features/portfolio/actionState";
import { refreshPrices } from "./refresh";

const MIN_GAP_MS = 5 * 60 * 1000;

/** Pull the latest end-of-day prices now. Refuses when prices were fetched in the last five minutes. */
export async function refreshPricesAction(): Promise<ActionState> {
  await requireUser();
  const [last] = await db.select({ at: prices.updatedAt }).from(prices).orderBy(desc(prices.updatedAt)).limit(1);
  if (last && Date.now() - last.at.getTime() < MIN_GAP_MS) return { error: "Prices were updated a moment ago." };
  const r = await refreshPrices();
  revalidatePath("/holdings");
  revalidatePath("/dashboard");
  if (r.errors.length) return { error: r.errors.join(" ") };
  return { ok: true };
}
