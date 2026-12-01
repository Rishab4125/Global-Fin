"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { insights } from "@/db/schema";
import { addDays, todayIso } from "@/domain/dates";
import { requireUser } from "@/features/auth/session";
import { SNOOZE_DAYS } from "./status";

const schema = z.object({
  key: z.string().min(1).max(200),
  status: z.enum(["done", "snoozed", "dismissed", "restore"]),
});

/** Mark an idea done, snooze it for 30 days, dismiss it, or bring it back. */
export async function setIdeaStatusAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const parsed = schema.safeParse({ key: form.get("key"), status: form.get("status") });
  if (!parsed.success) return;
  const { key, status } = parsed.data;
  try {
    if (status === "restore") {
      await db.delete(insights).where(and(eq(insights.userId, user.id), eq(insights.key, key)));
    } else {
      const snoozedUntil = status === "snoozed" ? addDays(todayIso(), SNOOZE_DAYS) : null;
      await db
        .insert(insights)
        .values({ userId: user.id, key, status, snoozedUntil })
        .onConflictDoUpdate({ target: [insights.userId, insights.key], set: { status, snoozedUntil, updatedAt: new Date() } });
    }
  } catch (e) {
    console.error("Could not save the idea status.", e);
  }
  revalidatePath("/analyser");
}
