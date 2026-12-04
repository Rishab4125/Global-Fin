// How evenly a category is spread. Slice F covers listed stocks; fund categories need fund data (slice G). Pure.
import type { Position } from "./positions";

/** One stock above this share of listed stocks, or the top five above the second figure, is flagged. */
export const STOCK_LIMIT = 15;
export const TOP5_LIMIT = 60;

export interface StockSpread {
  /** Value of the listed stocks (and ETFs traded like stocks) that have a value. */
  total: number;
  count: number;
  largest: { assetId: string; name: string; share: number; value: number } | null;
  top5Share: number;
  /** Rupees to sell from the largest stock to bring it to the limit; 0 when it is under. */
  trimToLimit: number;
  flags: { stock: boolean; top5: boolean };
}

export function stockSpread(positions: Position[]): StockSpread {
  const stocks = positions
    .filter((p) => p.type === "equity" && p.value !== null && (p.value ?? 0) > 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const total = stocks.reduce((s, p) => s + (p.value ?? 0), 0);
  const top = stocks[0];
  const largestShare = top && total > 0 ? ((top.value ?? 0) / total) * 100 : 0;
  const top5Share = total > 0 ? (stocks.slice(0, 5).reduce((s, p) => s + (p.value ?? 0), 0) / total) * 100 : 0;
  return {
    total,
    count: stocks.length,
    largest: top ? { assetId: top.assetId, name: top.name, share: largestShare, value: top.value ?? 0 } : null,
    top5Share,
    trimToLimit: top && largestShare > STOCK_LIMIT ? Math.round((top.value ?? 0) - (STOCK_LIMIT / 100) * total) : 0,
    // With only a few stocks the shares are large by construction, so the flags need at least 6 names to mean anything.
    flags: { stock: stocks.length >= 6 && largestShare > STOCK_LIMIT, top5: stocks.length >= 6 && top5Share > TOP5_LIMIT },
  };
}
