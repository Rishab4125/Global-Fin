// Which price file a holding is looked up in, and under which keys. Pure, so the rules are tested.
import type { AssetTypeId } from "../../domain/taxRules";

export type PriceSource = "amfi" | "nse";

const MF: AssetTypeId[] = ["equity_mf", "debt_mf"];
const LISTED: AssetTypeId[] = ["equity", "gold_etf", "sgb"];

/** NSE symbols are upper-case with no spaces. A holding named "reliance" or "Tata Steel" is tried as such. */
export const symbolOf = (name: string) => name.toUpperCase().replace(/\s+/g, "");

export interface PriceTarget {
  source: PriceSource;
  /** Best match first. */
  keys: string[];
  isin: string | null;
  symbol: string | null;
}

/** Null for types that have no market price (FD, property, PPF, crypto, ...), which use manual values. */
export function priceTarget(a: { type: AssetTypeId; name: string; isin: string | null }): PriceTarget | null {
  const isin = a.isin?.trim().toUpperCase() || null;
  if (MF.includes(a.type)) {
    // Funds are matched by ISIN only; a name is not reliable enough to pick the right plan and option.
    return isin ? { source: "amfi", keys: [`isin:${isin}`], isin, symbol: null } : null;
  }
  if (LISTED.includes(a.type)) {
    const symbol = symbolOf(a.name);
    const keys = [...(isin ? [`isin:${isin}`] : []), ...(symbol ? [`nse:${symbol}`] : [])];
    return keys.length ? { source: "nse", keys, isin, symbol: symbol || null } : null;
  }
  return null;
}
