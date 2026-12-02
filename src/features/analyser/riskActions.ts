"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { riskProfiles } from "@/db/schema";
import { todayIso } from "@/domain/dates";
import { requireUser } from "@/features/auth/session";
import { BUCKETS, DEFAULT_PROFILE } from "./allocation";
import { QUESTIONS, profileFromScore, scoreAnswers } from "./riskProfile";

async function save(userId: string, profile: string, score: number | null, method: string) {
  const values = { userId, profile, score, method, takenOn: todayIso() };
  await db
    .insert(riskProfiles)
    .values(values)
    .onConflictDoUpdate({ target: riskProfiles.userId, set: { profile, score, method, takenOn: values.takenOn } });
  revalidatePath("/analyser");
  revalidatePath("/profile/preferences");
}

/** Score the five answers and keep the resulting profile. */
export async function saveRiskProfileAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const score = scoreAnswers(QUESTIONS.map((q) => form.get(q.id)));
  if (score === null) redirect("/analyser/risk-profile?error=1");
  try {
    await save(user.id, profileFromScore(score), score, "questionnaire");
  } catch (e) {
    console.error("Could not save the risk profile.", e);
    redirect("/analyser/risk-profile?error=2");
  }
  redirect("/analyser/risk-profile?done=1");
}

/** Keep which asset types the user invests in. Without a saved profile, Balanced is kept as the default. */
export async function saveBucketsAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const chosen = BUCKETS.filter((b) => form.getAll("bucket").includes(b));
  if (chosen.length === 0) redirect("/analyser/risk-profile?error=3");
  const buckets = chosen.length === BUCKETS.length ? null : chosen.join(",");
  try {
    await db
      .insert(riskProfiles)
      .values({ userId: user.id, profile: DEFAULT_PROFILE, score: null, method: "skipped", takenOn: todayIso(), buckets })
      .onConflictDoUpdate({ target: riskProfiles.userId, set: { buckets } });
  } catch (e) {
    console.error("Could not save the investment mix.", e);
    redirect("/analyser/risk-profile?error=4");
  }
  revalidatePath("/analyser");
  revalidatePath("/profile/preferences");
  redirect("/analyser/risk-profile?saved=1");
}

/** Skip the questions: Balanced is used and the user is not asked again on opening Analyser. */
export async function skipRiskProfileAction(): Promise<void> {
  const user = await requireUser();
  try {
    await save(user.id, DEFAULT_PROFILE, null, "skipped");
  } catch (e) {
    console.error("Could not save the skipped risk profile.", e);
  }
  redirect("/analyser");
}
