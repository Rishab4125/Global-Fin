"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { assets, manualValues } from "@/db/schema";
import { requireUser } from "@/features/auth/session";
import type { ActionState } from "@/features/portfolio/actionState";
import { money, pastDate } from "@/lib/validation";

const schema = z.object({
  assetId: z.string().uuid(),
  value: money("value", { min: 0.01 }),
  asOf: pastDate,
});

/** Save what a holding with no market price is worth on a date. Entering the same day again corrects it. */
export async function setManualValueAction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = schema.safeParse({ assetId: form.get("assetId"), value: form.get("value"), asOf: form.get("asOf") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;

  const [asset] = await db.select({ id: assets.id }).from(assets).where(and(eq(assets.id, v.assetId), eq(assets.userId, user.id)));
  if (!asset) return { error: "Holding not found." };

  await db
    .insert(manualValues)
    .values({ userId: user.id, assetId: v.assetId, value: String(v.value), asOf: v.asOf })
    .onConflictDoUpdate({ target: [manualValues.assetId, manualValues.asOf], set: { value: String(v.value) } });

  revalidatePath(`/holdings/${v.assetId}`);
  revalidatePath("/holdings");
  revalidatePath("/dashboard");
  return { ok: true, nonce: Date.now() };
}
