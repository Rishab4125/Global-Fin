// Rates a fund among the Direct Growth funds in its category. Pure.
export const RATINGS = ["Excellent", "Good", "Average", "Poor"] as const;
export type Rating = (typeof RATINGS)[number];
export type RatingResult =
  | { kind: "rated"; rating: Rating; basis: "3Y" | "1Y"; rank: number; of: number }
  | { kind: "too-new" }
  | { kind: "few-peers"; peers: number }
  | { kind: "no-data" };

/** A category with fewer funds than this is too thin to rank in. */
export const MIN_PEERS = 8;

export interface PeerReturn {
  r1: number | null;
  r3: number | null;
}

/** Top quarter Excellent, then Good, Average, and the bottom quarter Poor. */
export function ratingFor(rank: number, of: number): Rating {
  const q = rank / of;
  return q <= 0.25 ? "Excellent" : q <= 0.5 ? "Good" : q <= 0.75 ? "Average" : "Poor";
}

/**
 * `own` is the fund's own return (not the user's timing); `peers` are the other Direct Growth funds in its category. The
 * 3-year return ranks the fund; a fund under 3 years old is ranked on 1 year; under 1 year is too new.
 */
export function rateFund(own: PeerReturn | null, peers: PeerReturn[]): RatingResult {
  if (!own) return { kind: "no-data" };
  const basis = own.r3 !== null ? "3Y" : own.r1 !== null ? "1Y" : null;
  if (!basis) return { kind: "too-new" };
  const pick = (p: PeerReturn) => (basis === "3Y" ? p.r3 : p.r1);
  const mine = pick(own) as number;
  const field = peers.map(pick).filter((v): v is number => v !== null);
  if (field.length + 1 < MIN_PEERS) return { kind: "few-peers", peers: field.length + 1 };
  const rank = 1 + field.filter((v) => v > mine).length;
  const of = field.length + 1;
  return { kind: "rated", rating: ratingFor(rank, of), basis, rank, of };
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
