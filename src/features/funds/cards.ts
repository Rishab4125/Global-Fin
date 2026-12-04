// Turns stored fund returns into one card per fund the user holds: rating, category median, and peers to look at. Pure.
import { median, rateFund, type RatingResult } from "./rating";
import { isDirectGrowth, planOf, type PlanKind } from "./returns";

export interface FundRow {
  code: string;
  isins: string[];
  name: string;
  category: string;
  r1: number | null;
  r3: number | null;
  r5: number | null;
  asOf: string;
  firstNav: string;
}

export interface HeldFund {
  assetId: string;
  name: string;
  isin: string | null;
  value: number | null;
}

export interface Peer {
  code: string;
  name: string;
  r1: number | null;
  r3: number;
  r5: number | null;
}

export interface FundCard {
  assetId: string;
  name: string;
  value: number | null;
  plan: PlanKind;
  category: string | null;
  result: RatingResult;
  r1: number | null;
  r3: number | null;
  r5: number | null;
  /** Median 3-year return of the category's Direct Growth funds. */
  median3: number | null;
  asOf: string | null;
  /** Up to `maxPeers` same-category Direct Growth funds with a higher 3-year return, none of them already held. */
  peers: Peer[];
}

export function buildFundCards(held: HeldFund[], rows: FundRow[], maxPeers = 3): FundCard[] {
  const heldIsins = new Set(held.map((h) => h.isin?.toUpperCase()).filter((x): x is string => !!x));
  return held.map((h) => {
    const own = h.isin ? rows.find((r) => r.isins.includes(h.isin!.toUpperCase())) : undefined;
    const plan = planOf(own?.name ?? h.name);
    if (!own) {
      return { assetId: h.assetId, name: h.name, value: h.value, plan, category: null, result: { kind: "no-data" }, r1: null, r3: null, r5: null, median3: null, asOf: null, peers: [] };
    }
    const field = rows.filter((r) => r.category === own.category && r.code !== own.code && isDirectGrowth(r.name));
    const result = rateFund(own, field);
    const peers: Peer[] =
      result.kind === "rated" && (result.rating === "Average" || result.rating === "Poor") && result.basis === "3Y"
        ? field
            .filter((r) => r.r3 !== null && r.r3 > (own.r3 as number) && !r.isins.some((i) => heldIsins.has(i)))
            .sort((a, b) => (b.r3 as number) - (a.r3 as number))
            .slice(0, maxPeers)
            .map((r) => ({ code: r.code, name: r.name, r1: r.r1, r3: r.r3 as number, r5: r.r5 }))
        : [];
    return {
      assetId: h.assetId,
      name: h.name,
      value: h.value,
      plan,
      category: own.category,
      result,
      r1: own.r1,
      r3: own.r3,
      r5: own.r5,
      median3: median([...field, ...(isDirectGrowth(own.name) ? [own] : [])].map((r) => r.r3).filter((v): v is number => v !== null)),
      asOf: own.asOf,
      peers,
    };
  });
}
