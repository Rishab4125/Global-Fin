// What each holding is worth today: a market price (or NAV) where one exists, else the user's latest manual value.
import { priceTarget } from "./keys";
import type { AssetTypeId } from "../../domain/taxRules";

export type Valuation =
  | { kind: "price"; price: number; asOf: string; prevPrice: number | null; source: "amfi" | "nse" }
  | { kind: "manual"; value: number; asOf: string };

interface AssetKey {
  id: string;
  type: AssetTypeId;
  name: string;
  isin: string | null;
}
export interface PriceRow {
  key: string;
  price: number;
  prevPrice: number | null;
  asOf: string;
  source: string;
}
export interface ManualRow {
  assetId: string;
  value: number;
  asOf: string;
}

/** Pure: a market price wins; a manual value fills in where there is none. The newest manual entry is used. */
export function pickValuations(assets: AssetKey[], priceRows: PriceRow[], manual: ManualRow[]): Map<string, Valuation> {
  const byKey = new Map(priceRows.map((p) => [p.key, p]));
  const latestManual = new Map<string, ManualRow>();
  for (const m of manual) {
    const cur = latestManual.get(m.assetId);
    if (!cur || m.asOf > cur.asOf) latestManual.set(m.assetId, m);
  }
  const out = new Map<string, Valuation>();
  for (const a of assets) {
    const t = priceTarget(a);
    const p = t?.keys.map((k) => byKey.get(k)).find((x) => !!x);
    if (p) {
      out.set(a.id, { kind: "price", price: p.price, asOf: p.asOf, prevPrice: p.prevPrice, source: p.source === "amfi" ? "amfi" : "nse" });
      continue;
    }
    const m = latestManual.get(a.id);
    if (m) out.set(a.id, { kind: "manual", value: m.value, asOf: m.asOf });
  }
  return out;
}
