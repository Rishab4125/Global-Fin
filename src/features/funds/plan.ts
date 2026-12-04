// Which funds to fetch history for, and in what order. Pure, so it is tested without the network or database.
import type { NavRow } from "../prices/parsers";
import { isDirectGrowth } from "./returns";

/** Returns older than this are fetched again. */
export const STALE_DAYS = 7;

/** The scheme name with its plan and option, since the listing keeps those in separate columns. */
export function fullName(r: NavRow): string {
  const extra = [r.plan, r.option].filter((x): x is string => !!x && !r.name.toLowerCase().includes(x.toLowerCase()));
  return extra.length ? `${r.name} - ${extra.join(" - ")}` : r.name;
}

/** Which scheme rows to keep returns for: every held scheme, and the Direct Growth schemes of its categories. */
export function wantedSchemes(nav: NavRow[], heldIsins: Set<string>): NavRow[] {
  const mine = nav.filter((r) => r.isins.some((i) => heldIsins.has(i)));
  const categories = new Set(mine.map((r) => r.category).filter((c): c is string => !!c));
  const peers = nav.filter((r) => r.category && categories.has(r.category) && isDirectGrowth(fullName(r)));
  return [...new Map([...mine, ...peers].map((r) => [r.code, r])).values()];
}

/** Held funds first, then those never fetched, then the oldest. Funds fetched within the last week are skipped. */
export function fetchOrder(wanted: NavRow[], updated: Map<string, Date>, held: Set<string>, now: Date): NavRow[] {
  const cutoff = now.getTime() - STALE_DAYS * 86_400_000;
  const due = wanted.filter((r) => {
    const at = updated.get(r.code);
    return !at || at.getTime() < cutoff;
  });
  const rank = (r: NavRow) => (r.isins.some((i) => held.has(i)) ? 0 : 1);
  return due.sort((a, b) => rank(a) - rank(b) || (updated.get(a.code)?.getTime() ?? 0) - (updated.get(b.code)?.getTime() ?? 0));
}
