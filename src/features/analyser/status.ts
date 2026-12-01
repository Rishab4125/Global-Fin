// Which ideas to show, given what the user already did with them (done, snoozed, dismissed). Pure.
import type { Idea } from "./ideas";

export type IdeaStatus = "done" | "snoozed" | "dismissed";

export interface StoredStatus {
  key: string;
  status: IdeaStatus;
  /** Snoozed ideas come back on this day. */
  snoozedUntil: string | null;
}

export interface HiddenIdea {
  idea: Idea;
  status: IdeaStatus;
  snoozedUntil: string | null;
}

export const SNOOZE_DAYS = 30;

/**
 * Ideas still worth showing, and the ones set aside. A snooze that has run out brings its idea back. An idea that
 * is no longer true simply is not in `ideas`, so a stale status never shows anything.
 */
export function applyStatuses(ideas: Idea[], stored: StoredStatus[], today: string): { shown: Idea[]; hidden: HiddenIdea[] } {
  const byKey = new Map(stored.map((s) => [s.key, s]));
  const shown: Idea[] = [];
  const hidden: HiddenIdea[] = [];
  for (const idea of ideas) {
    const s = byKey.get(idea.key);
    const snoozeOver = s?.status === "snoozed" && (!s.snoozedUntil || s.snoozedUntil <= today);
    if (!s || snoozeOver) shown.push(idea);
    else hidden.push({ idea, status: s.status, snoozedUntil: s.snoozedUntil });
  }
  return { shown, hidden };
}
