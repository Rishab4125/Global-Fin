// Decides which price rows to write from the downloaded files. Pure; refresh.ts does the downloading and saving.
import type { PriceTarget } from "./keys";
import type { CloseRow, NavRow } from "./parsers";

export interface StoredPrice {
  price: number;
  asOf: string;
  prevPrice: number | null;
  prevAsOf: string | null;
}

export interface PriceWrite {
  key: string;
  price: number;
  prevPrice: number | null;
  asOf: string;
  prevAsOf: string | null;
  source: "amfi" | "nse";
  name: string;
  category: string | null;
}

export interface PlanInput {
  targets: PriceTarget[];
  nav: NavRow[];
  closes: CloseRow[];
  /** NSE symbol -> ISIN. */
  equityIsins: Map<string, string>;
  existing: Map<string, StoredPrice>;
}

export interface PricePlan {
  writes: PriceWrite[];
  /** Keys that were looked for and not found in any file. */
  missing: string[];
}

/** Keep the price before this one so day change works. Never move a stored price back in time. */
function withPrev(
  existing: StoredPrice | undefined,
  price: number,
  asOf: string,
  fileprev: { price: number; asOf: string | null } | null,
): { prevPrice: number | null; prevAsOf: string | null } | null {
  if (!existing) return fileprev ? { prevPrice: fileprev.price, prevAsOf: fileprev.asOf } : { prevPrice: null, prevAsOf: null };
  if (asOf < existing.asOf) return null;
  if (fileprev) return { prevPrice: fileprev.price, prevAsOf: fileprev.asOf };
  if (asOf > existing.asOf) return { prevPrice: existing.price, prevAsOf: existing.asOf };
  void price;
  return { prevPrice: existing.prevPrice, prevAsOf: existing.prevAsOf };
}

export function planPriceWrites(input: PlanInput): PricePlan {
  const { targets, existing } = input;
  const navByIsin = new Map<string, NavRow>();
  for (const r of input.nav) for (const i of r.isins) if (!navByIsin.has(i)) navByIsin.set(i, r);
  // EQ beats BE when a symbol is in both.
  const closeBySymbol = new Map<string, CloseRow>();
  for (const r of input.closes) {
    const cur = closeBySymbol.get(r.symbol);
    if (!cur || (cur.series !== "EQ" && r.series === "EQ")) closeBySymbol.set(r.symbol, r);
  }
  const symbolByIsin = new Map([...input.equityIsins].map(([sym, isin]) => [isin, sym]));

  const writes = new Map<string, PriceWrite>();
  const missing = new Set<string>();

  for (const t of targets) {
    if (t.source === "amfi") {
      const key = t.keys[0];
      const row = t.isin ? navByIsin.get(t.isin) : undefined;
      if (!row) {
        missing.add(key);
        continue;
      }
      const prev = withPrev(existing.get(key), row.nav, row.asOf, null);
      if (prev) writes.set(key, { key, price: row.nav, asOf: row.asOf, ...prev, source: "amfi", name: row.name, category: row.category });
      continue;
    }

    const symbols = [...new Set([t.isin ? symbolByIsin.get(t.isin) : undefined, t.symbol ?? undefined].filter((x): x is string => !!x))];
    const row = symbols.map((s) => closeBySymbol.get(s)).find((r): r is CloseRow => !!r);
    if (!row) {
      for (const k of t.keys) missing.add(k);
      continue;
    }
    const keys = [...(t.isin ? [`isin:${t.isin}`] : []), `nse:${row.symbol}`, ...(t.symbol ? [`nse:${t.symbol}`] : [])];
    for (const key of new Set(keys)) {
      const fileprev = row.prevClose !== null ? { price: row.prevClose, asOf: null } : null;
      const prev = withPrev(existing.get(key), row.close, row.asOf, fileprev);
      if (prev) writes.set(key, { key, price: row.close, asOf: row.asOf, ...prev, source: "nse", name: row.symbol, category: null });
    }
  }
  return { writes: [...writes.values()], missing: [...missing] };
}
