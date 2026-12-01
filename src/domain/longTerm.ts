// When a lot turns long-term. Long-term needs holding MORE than N months (taxRules.longTermMonths), so the first
// long-term day is the day after the N-month anniversary.
import { addDays, addMonths, daysBetween } from "./dates";
import { ASSET_RULES, type AssetTypeId } from "./taxRules";

/** First day a lot bought on `buyDate` is long-term, or null when the type has no long-term concept. */
export function longTermFrom(buyDate: string, type: AssetTypeId): string | null {
  const months = ASSET_RULES[type].longTermMonths;
  return months === null ? null : addDays(addMonths(buyDate, months), 1);
}

export type TermState =
  | { kind: "none" }
  | { kind: "short"; from: string; daysToLong: number }
  | { kind: "long"; from: string };

export function termState(buyDate: string, type: AssetTypeId, today: string): TermState {
  const from = longTermFrom(buyDate, type);
  if (!from) return { kind: "none" };
  return today >= from ? { kind: "long", from } : { kind: "short", from, daysToLong: daysBetween(today, from) };
}
