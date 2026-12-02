import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { riskProfiles } from "@/db/schema";
import { PROFILES, type Profile } from "./allocation";
import type { RiskMethod, SavedRiskProfile } from "./riskProfile";

/**
 * "none": nothing saved yet. "unavailable": the table cannot be read (the slice E database script has not been run),
 * so nothing should ask the user to answer questions that could not be saved.
 */
export type RiskState = { kind: "saved"; saved: SavedRiskProfile } | { kind: "none" } | { kind: "unavailable" };

export async function loadRiskProfile(userId: string): Promise<RiskState> {
  try {
    const [row] = await db.select().from(riskProfiles).where(eq(riskProfiles.userId, userId));
    if (!row) return { kind: "none" };
    const profile = PROFILES.find((p) => p === row.profile) as Profile | undefined;
    if (!profile) return { kind: "none" };
    return {
      kind: "saved",
      saved: { profile, score: row.score, method: row.method === "questionnaire" ? "questionnaire" : ("skipped" as RiskMethod), takenOn: row.takenOn },
    };
  } catch (e) {
    console.error("Could not load the risk profile; using Balanced.", e);
    return { kind: "unavailable" };
  }
}
