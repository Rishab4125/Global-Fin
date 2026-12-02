import { describe, expect, it } from "vitest";
import { MATURING, maturityPrice, priceFits } from "./maturity";

describe("maturityPrice", () => {
  it("is the amount itself for one unit, such as an FD", () => {
    expect(maturityPrice(214300.55, 1, "fd")).toBe(214300.55);
    expect(maturityPrice(500000, 1, "rd")).toBe(500000);
  });

  it("divides across units and rounds to the decimals a price may have", () => {
    expect(maturityPrice(10500, 10, "bond_listed")).toBe(1050);
    const third = maturityPrice(100, 3, "bond_unlisted");
    expect(third).toBe(33.3333);
    expect(priceFits(third, "bond_unlisted")).toBe(true);
  });

  it("keeps the stored total within a few paise of the amount", () => {
    const price = maturityPrice(10500.55, 7, "bond_listed");
    expect(Math.abs(price * 7 - 10500.55)).toBeLessThan(0.01);
  });

  it("gives zero for nothing sensible", () => {
    expect(maturityPrice(-5, 1, "fd")).toBe(0);
    expect(maturityPrice(100, 0, "fd")).toBe(0);
    expect(maturityPrice(Number.NaN, 1, "fd")).toBe(0);
  });

  it("covers deposits and bonds only", () => {
    expect(MATURING).toEqual(["fd", "rd", "bond_listed", "bond_unlisted"]);
  });
});
