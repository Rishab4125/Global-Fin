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

export function buildAllocation(positions: Position[], profile: Profile): Allocation {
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
    const target = TARGETS[profile][bucket];
    return { bucket, value, actual, target, gap: actual - target, flagged: total > 0 && Math.abs(actual - target) >= DRIFT_POINTS };
  });
  return { rows, total, excludedValue };
}
