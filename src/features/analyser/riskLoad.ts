import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { riskProfiles } from "@/db/schema";
import { PROFILES, parseBuckets, type Bucket, type Profile } from "./allocation";
import type { SavedRiskProfile } from "./riskProfile";

/**
 * "none": nothing saved yet. "unavailable": the table cannot be read (the slice E database script has not been run),
 * so nothing should ask the user to answer questions that could not be saved.
 */
export type RiskState = { kind: "saved"; saved: SavedRiskProfile } | { kind: "none" } | { kind: "unavailable" };

interface Row {
  profile: string;
  score: number | null;
  method: string;
  takenOn: string;
  buckets: string | null;
}

async function readRow(userId: string): Promise<Row | undefined> {
  try {
    const [row] = await db.select().from(riskProfiles).where(eq(riskProfiles.userId, userId));
    return row;
  } catch {
    // The buckets column may not exist yet (its script has not been run): read without it.
    const [row] = await db
      .select({ profile: riskProfiles.profile, score: riskProfiles.score, method: riskProfiles.method, takenOn: riskProfiles.takenOn })
      .from(riskProfiles)
      .where(eq(riskProfiles.userId, userId));
    return row && { ...row, buckets: null };
  }
}

export async function loadRiskProfile(userId: string): Promise<RiskState> {
  try {
    const row = await readRow(userId);
    if (!row) return { kind: "none" };
    const profile = PROFILES.find((p) => p === row.profile) as Profile | undefined;
    if (!profile) return { kind: "none" };
    const buckets: Bucket[] = parseBuckets(row.buckets);
    return {
      kind: "saved",
      saved: { profile, score: row.score, method: row.method === "questionnaire" ? "questionnaire" : "skipped", buckets, takenOn: row.takenOn },
    };
  } catch (e) {
    console.error("Could not load the risk profile; using Balanced.", e);
    return { kind: "unavailable" };
  }
}
