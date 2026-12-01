import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { insights } from "@/db/schema";
import type { IdeaStatus, StoredStatus } from "./status";

/**
 * What the user already did with ideas. If the table cannot be read (the P1 database script has not been run yet),
 * every idea simply shows, and the problem is logged.
 */
export async function loadIdeaStatuses(userId: string): Promise<StoredStatus[]> {
  try {
    const rows = await db.select().from(insights).where(eq(insights.userId, userId));
    return rows.map((r) => ({ key: r.key, status: r.status as IdeaStatus, snoozedUntil: r.snoozedUntil }));
  } catch (e) {
    console.error("Could not load idea statuses; showing every idea.", e);
    return [];
  }
}
