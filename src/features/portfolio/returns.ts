// Annualised return (XIRR) from the user's own dated cash flows plus what the holding is worth today. Pure.
import type { CorporateAction } from "../../domain/corporateActions";
import type { Lot } from "../../domain/fifo";
import type { SaleEvent } from "../../domain/gains";
import type { AssetTypeId } from "../../domain/taxRules";
import { xirr, type CashFlow } from "../../domain/xirr";

/** Under this many days of history an annualised rate is not shown. */
export const MIN_XIRR_DAYS = 90;

/**
 * Money out (buys with fees) is negative; money in (sales after fees, dividends after tax at source) is positive;
 * today's value, if the holding is still held, is the last inflow. Bonus lots cost nothing and drop out.
 */
export function assetFlows(
  assetId: string,
  lots: Lot[],
  sales: SaleEvent[],
  actions: CorporateAction[],
  valueNow: number | null,
  today: string,
): CashFlow[] {
  const flows: CashFlow[] = [];
  for (const l of lots) if (l.assetId === assetId) flows.push({ date: l.buyDate, amount: -(l.qty * l.unitPrice + l.fees) });
  for (const s of sales) if (s.assetId === assetId) flows.push({ date: s.date, amount: s.qty * s.price - s.fees });
  for (const a of actions) if (a.assetId === assetId && a.type === "dividend") flows.push({ date: a.date, amount: a.amount - a.tds });
  if (valueNow !== null && valueNow > 0) flows.push({ date: today, amount: valueNow });
  return flows;
}

export function assetXirr(flows: CashFlow[]): number | null {
  const r = xirr(flows, { minDays: MIN_XIRR_DAYS });
  return r === null ? null : r * 100;
}

export interface PortfolioAsset {
  id: string;
  type: AssetTypeId;
}

/**
 * The cash flows behind a portfolio return, and what the holdings are worth today. Left out: real estate (no market
 * price, so its "return" would be whatever was last typed in) and holdings still held with no value. Fully sold assets
 * stay in, because their gains and losses are part of how the portfolio did.
 */
export function portfolioFlows(
  assets: PortfolioAsset[],
  lots: Lot[],
  sales: SaleEvent[],
  actions: CorporateAction[],
  valueNow: Map<string, number>,
  heldIds: Set<string>,
  today: string,
): { past: CashFlow[]; finalValue: number } {
  const past: CashFlow[] = [];
  let finalValue = 0;
  for (const a of assets) {
    if (a.type === "land") continue;
    const held = heldIds.has(a.id);
    const v = valueNow.get(a.id) ?? null;
    if (held && v === null) continue;
    past.push(...assetFlows(a.id, lots, sales, actions, null, today));
    if (held && v !== null && v > 0) finalValue += v;
  }
  return { past, finalValue };
}

/** XIRR across every asset that can be valued, as a percentage. See `portfolioFlows` for what is left out. */
export function portfolioXirr(
  assets: PortfolioAsset[],
  lots: Lot[],
  sales: SaleEvent[],
  actions: CorporateAction[],
  valueNow: Map<string, number>,
  heldIds: Set<string>,
  today: string,
): number | null {
  const { past, finalValue } = portfolioFlows(assets, lots, sales, actions, valueNow, heldIds, today);
  return assetXirr(finalValue > 0 ? [...past, { date: today, amount: finalValue }] : past);
}
