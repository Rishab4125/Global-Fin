import { describe, expect, it } from "vitest";
import type { Position } from "./positions";
import { stockSpread } from "./spread";

const pos = (assetId: string, type: Position["type"], value: number | null): Position =>
  ({ assetId, name: assetId, type, qty: 1, cost: value ?? 0, price: value, value, gain: 0, lots: [] }) as Position;

describe("stockSpread", () => {
  const six = [pos("A", "equity", 400), pos("B", "equity", 200), pos("C", "equity", 150), pos("D", "equity", 100), pos("E", "equity", 100), pos("F", "equity", 50)];
  const seven = [...six, pos("G", "equity", 0.01)];

  it("measures the largest stock, the top five and the trim needed", () => {
    const s = stockSpread(seven);
    expect(s.total).toBeCloseTo(1000.01, 2);
    expect(s.count).toBe(7);
    expect(s.largest?.name).toBe("A");
    expect(s.largest?.share).toBeCloseTo(40, 2);
    expect(s.top5Share).toBeCloseTo(95, 2);
    expect(s.trimToLimit).toBe(250); // 400 down to 15% of 1000
    expect(s.flags).toEqual({ stock: true, top5: false }); // the top-five mark needs 9 stocks to mean anything
  });

  it("flags a top-heavy spread once there are enough stocks", () => {
    const nine = [pos("A", "equity", 300), pos("B", "equity", 300), pos("C", "equity", 200), pos("D", "equity", 100), pos("E", "equity", 50), ...["F", "G", "H", "I"].map((n) => pos(n, "equity", 12.5))];
    const s = stockSpread(nine);
    expect(s.count).toBe(9);
    expect(s.top5Share).toBeCloseTo(95, 2);
    expect(s.flags.top5).toBe(true);
  });

  it("counts only listed stocks that have a value", () => {
    const s = stockSpread([...six, pos("MF", "equity_mf", 5000), pos("FD", "fd", 9000), pos("X", "equity", null)]);
    expect(s.total).toBe(1000);
    expect(s.count).toBe(6);
    expect(s.flags).toEqual({ stock: false, top5: false }); // only 6 stocks
  });

  it("does not flag an even spread", () => {
    const even = Array.from({ length: 10 }, (_, i) => pos("S" + i, "equity", 100));
    const s = stockSpread(even);
    expect(s.largest?.share).toBe(10);
    expect(s.trimToLimit).toBe(0);
    expect(s.flags).toEqual({ stock: false, top5: false });
  });

  it("does not flag with fewer than seven stocks, where shares are large by construction", () => {
    const s = stockSpread(six.slice(0, 3));
    expect(s.flags).toEqual({ stock: false, top5: false });
    expect(s.largest?.share).toBeGreaterThan(15);
  });

  it("is empty with no stocks", () => {
    const s = stockSpread([]);
    expect(s).toMatchObject({ total: 0, count: 0, largest: null, top5Share: 0, trimToLimit: 0 });
  });
});
