import { placesOf, priceDecimals } from "../../domain/limits";
import type { AssetTypeId } from "../../domain/taxRules";

/** Deposits and bonds that can come to the end of their term and be closed by a maturity entry. */
export const MATURING: AssetTypeId[] = ["fd", "rd", "bond_listed", "bond_unlisted"];

/**
 * The per-unit price to store for a closing sale, from the total amount that came back. One unit (an FD) makes it the
 * amount itself. Several units are divided and rounded to the decimals a price may have, so the stored total can differ
 * from the amount by a few paise at most.
 */
export function maturityPrice(amount: number, qty: number, type: AssetTypeId): number {
  if (!Number.isFinite(amount) || amount < 0 || !(qty > 0)) return 0;
  const scale = 10 ** priceDecimals(type);
  return Math.round((amount / qty) * scale) / scale;
}

/** True when a price made by `maturityPrice` is acceptable to the sale form's decimal limit. */
export const priceFits = (price: number, type: AssetTypeId) => placesOf(price) <= priceDecimals(type);
