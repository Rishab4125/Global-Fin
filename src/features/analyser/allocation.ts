// Where the investments sit against a reference mix for a risk profile. Pure.
import { ASSET_RULES } from "../../domain/taxRules";
import type { Position } from "./positions";

export const PROFILES = ["Conservative", "Balanced", "Aggressive"] as const;
export type Profile = (typeof PROFILES)[number];
export const DEFAULT_PROFILE: Profile = "Balanced";

export const BUCKETS = ["Equity", "Debt", "Gold", "Crypto"] as const;
export type Bucket = (typeof BUCKETS)[number];

/** Reference mixes, in percent of investments. Real estate and "other" are not part of the mix. */
export const TARGETS: Record<Profile, Record<Bucket, number>> = {
  Conservative: { Equity: 25, Debt: 60, Gold: 15, Crypto: 0 },
  Balanced: { Equity: 50, Debt: 30, Gold: 15, Crypto: 5 },
  Aggressive: { Equity: 70, Debt: 15, Gold: 10, Crypto: 5 },
};

/** What each bucket covers, for the "where do you invest" checklist. */
export const BUCKET_LABELS: Record<Bucket, string> = {
  Equity: "Stocks, ETFs and equity funds",
  Debt: "Debt (FDs, bonds, debt funds)",
  Gold: "Gold",
  Crypto: "Crypto",
};

/** Buckets from a stored comma list. Nothing valid (or null) means every bucket. */
export function parseBuckets(v: string | null | undefined): Bucket[] {
  const chosen = BUCKETS.filter((b) => (v ?? "").split(",").includes(b));
  return chosen.length ? chosen : [...BUCKETS];
}

/**
 * The profile's reference mix limited to the buckets the user invests in, scaled to add to 100 (whole numbers, the
 * biggest remainders get the extra points). A bucket left out gets 0. If the chosen buckets all have 0 in the profile
 * (for example only Crypto for Conservative) they share 100 equally.
 */
export function scaleTargets(profile: Profile, buckets: readonly Bucket[]): Record<Bucket, number> {
  const on = buckets.length ? BUCKETS.filter((b) => buckets.includes(b)) : [...BUCKETS];
  const base = TARGETS[profile];
  const sum = on.reduce((s, b) => s + base[b], 0);
  const raw = new Map(on.map((b) => [b, sum > 0 ? (base[b] / sum) * 100 : 100 / on.length]));
  const out = Object.fromEntries(BUCKETS.map((b) => [b, 0])) as Record<Bucket, number>;
  for (const b of on) out[b] = Math.floor(raw.get(b) ?? 0);
  let left = 100 - on.reduce((s, b) => s + out[b], 0);
  const byRemainder = [...on].sort((a, b) => ((raw.get(b) ?? 0) % 1) - ((raw.get(a) ?? 0) % 1));
  for (let i = 0; left > 0; i = (i + 1) % byRemainder.length, left--) out[byRemainder[i]]++;
  return out;
}

/** A bucket this many points (or more) away from its reference is flagged. */
export const DRIFT_POINTS = 10;

export const profileOf = (v: string | undefined): Profile => PROFILES.find((p) => p === v) ?? DEFAULT_PROFILE;

export interface AllocationRow {
  bucket: Bucket;
  value: number;
  /** Percent of investments, and the reference for the profile. */
  actual: number;
  target: number;
  /** actual minus target, in points. */
  gap: number;
  flagged: boolean;
}

export interface Allocation {
  rows: AllocationRow[];
  /** Total of the valued investments counted in the mix. */
  total: number;
  /** Valued holdings kept out because they are real estate or "other". */
  excludedValue: number;
}

export function buildAllocation(positions: Position[], profile: Profile, buckets: readonly Bucket[] = BUCKETS): Allocation {
  const targets = scaleTargets(profile, buckets);
  const sums = new Map<Bucket, number>(BUCKETS.map((b) => [b, 0]));
  let excludedValue = 0;
  for (const p of positions) {
    if (p.value === null) continue;
    const exposure = ASSET_RULES[p.type].exposure;
    if ((BUCKETS as readonly string[]).includes(exposure)) sums.set(exposure as Bucket, (sums.get(exposure as Bucket) ?? 0) + p.value);
    else excludedValue += p.value;
  }
  const total = [...sums.values()].reduce((s, v) => s + v, 0);
  const rows = BUCKETS.map((bucket) => {
    const value = sums.get(bucket) ?? 0;
    const actual = total > 0 ? (value / total) * 100 : 0;
    const target = targets[bucket];
    return { bucket, value, actual, target, gap: actual - target, flagged: total > 0 && Math.abs(actual - target) >= DRIFT_POINTS };
  });
  return { rows, total, excludedValue };
}
