// The small labels on a holding card: tax term and how fresh its value is. Pure, so the wording is tested.
import { daysBetween } from "../../domain/dates";
import type { AssetTypeId } from "../../domain/taxRules";
import { TURNING_LONG_DAYS, type HoldingRow } from "./list";

export type BadgeTone = "gain" | "warn" | "loss" | "muted";
export interface Badge {
  label: string;
  tone: BadgeTone;
}

/** A manual value this many days old is flagged. */
export const STALE_MANUAL_DAYS = 90;
/** An end-of-day price this many days old (a long weekend is 4) is flagged. */
export const STALE_PRICE_DAYS = 5;

export function termBadge(r: Pick<HoldingRow, "type" | "term" | "nextLongDays">): Badge | null {
  if (r.type === "crypto") return { label: "Flat 30%", tone: "muted" };
  if (r.nextLongDays !== null && r.nextLongDays <= TURNING_LONG_DAYS) {
    return { label: `Long-term in ${r.nextLongDays}d`, tone: "warn" };
  }
  if (r.term === "long") return { label: "Long-term", tone: "gain" };
  if (r.term === "mixed") return { label: "Part long-term", tone: "gain" };
  if (r.term === "short") return { label: "Short-term", tone: "loss" };
  return null;
}

export function freshnessBadge(
  r: Pick<HoldingRow, "valueSource" | "valueAsOf">,
  today: string,
): Badge | null {
  if (!r.valueSource || !r.valueAsOf) return null;
  const age = daysBetween(r.valueAsOf, today);
  if (r.valueSource === "manual") {
    return age > STALE_MANUAL_DAYS ? { label: `Manual value · ${age}d old`, tone: "warn" } : { label: "Manual value", tone: "muted" };
  }
  return age > STALE_PRICE_DAYS ? { label: "Price may be old", tone: "warn" } : null;
}

export type { AssetTypeId };
