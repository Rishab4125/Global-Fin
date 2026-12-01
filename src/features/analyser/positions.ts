// What is held, lot by lot, with today's value and tax term. The Analyser's tax numbers and ideas all start here. Pure.
import { lotUnitCost, type Lot } from "../../domain/fifo";
import { termState, type TermState } from "../../domain/longTerm";
import type { AssetTypeId } from "../../domain/taxRules";
import type { Valuation } from "../prices/valuation";

const EPS = 1e-9;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface PositionLot {
  lotId: string;
  buyDate: string;
  /** Units left in this lot, in today's units (after splits). */
  qty: number;
  /** What those units cost, with their share of fees. */
  cost: number;
  value: number | null;
  gain: number | null;
  term: TermState;
}

export interface Position {
  assetId: string;
  name: string;
  type: AssetTypeId;
  qty: number;
  cost: number;
  /** Per unit, today's units. A manual value is spread over the units held. Null when the holding is unvalued. */
  price: number | null;
  value: number | null;
  gain: number | null;
  /** Oldest first, which is the order a sale uses them. */
  lots: PositionLot[];
}

export function buildPositions(
  assets: { id: string; type: AssetTypeId; name: string }[],
  lots: Lot[],
  sold: Map<string, number>,
  unitsNow: Map<string, number>,
  valuations: Map<string, Valuation>,
  today: string,
): Position[] {
  const out: Position[] = [];
  for (const a of assets) {
    const factor = unitsNow.get(a.id) ?? 1;
    const mine = lots
      .filter((l) => l.assetId === a.id)
      .sort((x, y) => (x.buyDate < y.buyDate ? -1 : x.buyDate > y.buyDate ? 1 : 0));
    const left = mine
      .map((l) => ({ l, rem: l.qty - (sold.get(l.id) ?? 0) }))
      .filter((x) => x.rem > EPS)
      .map(({ l, rem }) => ({ l, qty: (rem * factor) / (l.u ?? 1), cost: rem * lotUnitCost(l) }));
    if (!left.length) continue;

    const qty = left.reduce((s, x) => s + x.qty, 0);
    const v = valuations.get(a.id);
    const price = v ? (v.kind === "price" ? v.price : qty > 0 ? v.value / qty : null) : null;
    const plots: PositionLot[] = left.map(({ l, qty: q, cost }) => {
      const value = price === null ? null : round2(q * price);
      return {
        lotId: l.id,
        buyDate: l.buyDate,
        qty: q,
        cost: round2(cost),
        value,
        gain: value === null ? null : round2(value - cost),
        term: termState(l.buyDate, a.type, today),
      };
    });
    const cost = round2(plots.reduce((s, p) => s + p.cost, 0));
    const value = price === null ? null : round2(plots.reduce((s, p) => s + (p.value ?? 0), 0));
    out.push({ assetId: a.id, name: a.name, type: a.type, qty, cost, price, value, gain: value === null ? null : round2(value - cost), lots: plots });
  }
  return out;
}
