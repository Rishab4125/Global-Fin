// The three tax ideas: book gains inside the yearly exemption, wait for the long-term rate, offset gains with a loss.
// Plain calculations on the user's own records. Each returns what it would save and the working behind it. Pure.
import type { Lot } from "../../domain/fifo";
import type { GainEvent } from "../../domain/gains";
import { ASSET_RULES, CESS, equityRatesFor, type Rate } from "../../domain/taxRules";
import { formatDate, formatINRWhole, formatQty, formatRate } from "../../lib/format";
import type { Position, PositionLot } from "./positions";
import { simulatedSales, taxChangeIfSold, type FyTax } from "./tax";

export type IdeaKind = "harvest" | "wait" | "loss" | "fund" | "mix" | "spread";

export interface IdeaDetail {
  label: string;
  /** Shown as an amount the eye icon can hide. */
  amount?: number;
  text?: string;
}

export interface Idea {
  /** Stable, so dismissing or snoozing it sticks. */
  key: string;
  kind: IdeaKind;
  title: string;
  /** Rupees the user could save, estimated. Zero for a signal idea, which has no rupee saving. */
  impact: number;
  /** What a signal idea (fund, mix, spread) says in place of a saving, for example "About ₹40,000 to move". */
  signal?: string;
  /** Said after the saving, for example "future tax saved". Not used by signal ideas. */
  impactNote?: string;
  why: string;
  details: IdeaDetail[];
}

export interface IdeaInput {
  positions: Position[];
  lots: Lot[];
  sold: Map<string, number>;
  unitsNow: Map<string, number>;
  events: GainEvent[];
  slabRate: number;
  today: string;
  /** The current financial year. */
  fy: FyTax;
}

const round = (n: number) => Math.round(n);
const resolve = (r: Rate, slab: number) => (r.kind === "flat" ? r.rate : r.kind === "slab" ? slab : 0);
const rateText = (r: Rate, slab: number) => `${formatRate(resolve(r, slab) * 100)}${r.kind === "slab" ? " (your slab rate)" : ""}`;
const fyEnd = (fy: string) => `${Number(fy.slice(0, 4)) + 1}-03-31`;

/** The oldest lots that are already long-term. A sale uses the oldest lots first, so these are what it would sell. */
function longTermPrefix(p: Position): PositionLot[] {
  const out: PositionLot[] = [];
  for (const l of p.lots) {
    if (l.term.kind !== "long") break;
    out.push(l);
  }
  return out;
}

function harvestIdea(i: IdeaInput): Idea | null {
  const longRate = equityRatesFor(i.today).ltcg;
  const candidates = i.positions
    .filter((p) => ASSET_RULES[p.type].usesEquityExemption && p.price !== null)
    .map((p) => {
      const lots = longTermPrefix(p);
      return { p, qty: lots.reduce((s, l) => s + l.qty, 0), gain: lots.reduce((s, l) => s + (l.gain ?? 0), 0) };
    })
    .filter((c) => c.gain > 0)
    .sort((a, b) => b.gain - a.gain);
  const eligible = candidates.reduce((s, c) => s + c.gain, 0);
  const amount = Math.min(eligible, i.fy.exemptionLeft);
  if (amount < 1) return null;

  return {
    key: `t1-harvest:${i.fy.fy}`,
    kind: "harvest",
    title: `Book ${formatINRWhole(amount)} of long-term gain tax-free before ${formatDate(fyEnd(i.fy.fy))}`,
    impact: round(amount * longRate * (1 + CESS)),
    impactNote: "future tax saved",
    why: `You have used ${formatINRWhole(i.fy.exemptionUsed)} of the ${formatINRWhole(i.fy.exemptionTotal)} yearly tax-free limit on long-term gains in shares and equity funds, and it does not carry over. Selling long-held units and buying them back raises their cost price, so a later sale is taxed on less.`,
    details: [
      ...candidates.map((c) => ({ label: `${c.p.name}: oldest ${formatQty(c.qty, c.p.type)} units`, amount: c.gain })),
      { label: "Long-term gain available", amount: eligible },
      { label: "Tax-free limit left this year", amount: i.fy.exemptionLeft },
      { label: "Gain booked this way, at most", amount },
      { label: "Costs to expect", text: "Brokerage, STT and price movement while out of the market. Check with a tax professional." },
    ],
  };
}

function waitIdeas(i: IdeaInput): Idea[] {
  const out: Idea[] = [];
  for (const p of i.positions) {
    const rule = ASSET_RULES[p.type];
    if (rule.longTermMonths === null || p.price === null) continue;
    // Lots turning long-term on the same day are one idea.
    const byDate = new Map<string, PositionLot[]>();
    for (const l of p.lots) {
      if (l.term.kind === "short" && l.term.daysToLong <= 30 && (l.gain ?? 0) > 0) {
        byDate.set(l.term.from, [...(byDate.get(l.term.from) ?? []), l]);
      }
    }
    const eq = rule.usesEquityExemption ? equityRatesFor(i.today) : null;
    const shortRate = eq ? eq.stcg : resolve(rule.stcg, i.slabRate);
    const longRate = eq ? eq.ltcg : resolve(rule.ltcg, i.slabRate);
    for (const [from, lots] of byDate) {
      const gain = lots.reduce((s, l) => s + (l.gain ?? 0), 0);
      const qty = lots.reduce((s, l) => s + l.qty, 0);
      const saving = (shortRate - longRate) * gain * (1 + CESS);
      if (saving < 1) continue;
      const days = lots[0].term.kind === "short" ? lots[0].term.daysToLong : 0;
      out.push({
        key: `t2-wait:${p.assetId}:${from}`,
        kind: "wait",
        title: `Hold ${p.name} for ${days} more day${days === 1 ? "" : "s"} before selling`,
        impact: round(saving),
        impactNote: "tax saved by waiting",
        why: `${formatQty(qty, p.type)} units turn long-term on ${formatDate(from)}. Their gain today is taxed at ${eq ? formatRate(eq.stcg * 100) : rateText(rule.stcg, i.slabRate)}; after that, at ${eq ? formatRate(eq.ltcg * 100) : rateText(rule.ltcg, i.slabRate)}${eq ? ", and part of it may fall inside the tax-free limit" : ""}.`,
        details: [
          { label: "Bought", text: lots.map((l) => `${formatQty(l.qty, p.type)} on ${formatDate(l.buyDate)}`).join(", ") },
          { label: "Turns long-term", text: formatDate(from) },
          { label: "Gain today", amount: gain },
          { label: "Tax if sold today", amount: round(gain * shortRate * (1 + CESS)) },
          { label: "Tax if sold after", amount: round(gain * longRate * (1 + CESS)) },
        ],
      });
    }
  }
  return out;
}

function lossIdeas(i: IdeaInput): Idea[] {
  const out: Idea[] = [];
  const gains = i.fy.stcg + i.fy.ltcg;
  for (const p of i.positions) {
    if (p.price === null || p.gain === null || p.gain > -1 || ASSET_RULES[p.type].noLossSetOff) continue;
    const sim = simulatedSales(i.positions, i.lots, i.sold, i.unitsNow, i.today, new Set([p.assetId]));
    // The engine decides what the loss offsets, so this includes the effect on the exemption too.
    const saving = -taxChangeIfSold(i.events, i.lots, i.slabRate, sim, i.today);
    if (saving < 1) continue;
    out.push({
      key: `t3-loss:${p.assetId}`,
      kind: "loss",
      title: `Sell ${p.name} to book a ${formatINRWhole(-p.gain)} loss against this year's gains`,
      impact: round(saving),
      impactNote: "tax saved this year",
      why: `Losses reduce gains made in the same financial year before tax. Selling books ${formatINRWhole(-p.gain)} of loss and lowers this year's tax by about ${formatINRWhole(saving)}. A loss with nothing to offset can be carried forward eight years if the return is filed on time; this app does not work that out.`,
      details: [
        { label: "Holding", text: `${formatQty(p.qty, p.type)} ${p.name}` },
        { label: "Unrealised loss", amount: p.gain },
        { label: "Gains realised this year", amount: gains },
        { label: "Estimated tax this year now", amount: i.fy.tax },
        { label: "After booking the loss", amount: round(i.fy.tax - saving) },
      ],
    });
  }
  return out;
}

/** An idea saving less than this is not worth anyone's time, so it is not shown. */
export const MIN_IMPACT = 100;

/** Tax ideas for the current financial year, biggest saving first. */
export function buildTaxIdeas(input: IdeaInput): Idea[] {
  const harvest = harvestIdea(input);
  return [...(harvest ? [harvest] : []), ...waitIdeas(input), ...lossIdeas(input)]
    .filter((i) => i.impact >= MIN_IMPACT)
    .sort((a, b) => b.impact - a.impact);
}
