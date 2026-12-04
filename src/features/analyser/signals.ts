// Ideas that point at something to look at rather than a tax saving: a fund that trails its category, a mix away from the
// reference, and too much in one place. They carry the tax cost of acting from the real engine. Pure.
import type { Lot } from "../../domain/fifo";
import type { GainEvent } from "../../domain/gains";
import { ASSET_RULES } from "../../domain/taxRules";
import { formatINRWhole, formatPercent } from "../../lib/format";
import type { FundCard } from "../funds/cards";
import { buildAllocation, type Bucket, type Profile } from "./allocation";
import type { Idea, IdeaDetail } from "./ideas";
import type { Position } from "./positions";
import { stockSpread, STOCK_LIMIT, TOP5_LIMIT } from "./spread";
import { simulatedSales, taxChangeIfSold } from "./tax";

export interface SignalInput {
  positions: Position[];
  lots: Lot[];
  sold: Map<string, number>;
  unitsNow: Map<string, number>;
  events: GainEvent[];
  slabRate: number;
  today: string;
  profile: Profile;
  buckets: Bucket[];
  /** Cards for the funds held, with their category and rating. Empty when no fund data has been loaded. */
  funds: FundCard[];
}

const round = (n: number) => Math.round(n);
const pct1 = (n: number) => formatPercent(n);

/** Extra tax this financial year if `fraction` of a holding were sold today, from the same engine as the Tax view. */
function taxToSell(i: SignalInput, assetId: string, fraction = 1): number {
  const positions = fraction === 1 ? i.positions : i.positions.map((p) => (p.assetId === assetId ? { ...p, qty: p.qty * fraction } : p));
  const sim = simulatedSales(positions, i.lots, i.sold, i.unitsNow, i.today, new Set([assetId]));
  return round(taxChangeIfSold(i.events, i.lots, i.slabRate, sim, i.today));
}

/** Holdings in the over-weight buckets, cheapest to trim first: at a loss, then least tax; locked-in and early-exit ones last. */
function trimOrder(i: SignalInput, buckets: Bucket[]): { p: Position; order: number; detail: IdeaDetail; tax: number }[] {
  const out: { p: Position; order: number; detail: IdeaDetail; tax: number }[] = [];
  for (const p of i.positions) {
    if (p.value === null || !buckets.includes(ASSET_RULES[p.type].exposure as Bucket)) continue;
    if (p.type === "ppf_epf") {
      out.push({ p, order: 3, tax: 0, detail: { label: p.name, text: "Locked in until maturity, cannot be trimmed" } });
    } else if (p.type === "fd" || p.type === "rd") {
      out.push({ p, order: 2, tax: 0, detail: { label: p.name, text: "Interest is taxed as income; leaving early may cost a penalty" } });
    } else if ((p.gain ?? 0) < 0) {
      out.push({ p, order: 0, tax: 0, detail: { label: p.name, text: "At a loss, so selling can lower tax" } });
    } else {
      const tax = taxToSell(i, p.assetId);
      out.push({ p, order: 1, tax, detail: { label: `${p.name}: tax if all sold`, amount: tax } });
    }
  }
  return out.sort((a, b) => a.order - b.order || a.tax - b.tax);
}

function mixIdea(i: SignalInput): Idea | null {
  const a = buildAllocation(i.positions, i.profile, i.buckets);
  if (a.total <= 0) return null;
  const over = a.rows.filter((r) => r.flagged && r.gap > 0);
  const under = a.rows.filter((r) => r.flagged && r.gap < 0);
  if (!over.length && !under.length) return null;
  const overPts = over.reduce((s, r) => s + r.gap, 0);
  const underPts = under.reduce((s, r) => s + -r.gap, 0);
  const points = over.length && under.length ? Math.min(overPts, underPts) : over.length ? overPts : underPts;
  const move = round((points / 100) * a.total);
  const names = (rows: typeof over) => rows.map((r) => r.bucket.toLowerCase()).join(" and ");
  const parts = [
    ...over.map((r) => `${r.bucket} is ${round(r.gap)} points above`),
    ...under.map((r) => `${r.bucket} is ${round(-r.gap)} points below`),
  ];
  const trims = over.length ? trimOrder(i, over.map((r) => r.bucket)).slice(0, 4) : [];
  return {
    key: `mix:${i.profile}`,
    kind: "mix",
    title: `${parts.join(", ")} your ${i.profile} reference`,
    impact: 0,
    signal: `About ${formatINRWhole(move)} to move`,
    why: `${under.length ? `Pointing new money at ${names(under)} first closes the gap without selling anything, so no tax. ` : ""}${over.length ? `If you rebalance by selling, the ${names(over)} holdings below are listed cheapest to trim first. ` : ""}This shows the direction, not a product; fund comparisons are on the Funds tab. A reference mix is a way to compare, not an assessment of what suits you.`,
    details: [
      ...a.rows.map((r) => ({ label: r.bucket, text: `${pct1(r.actual)} now · ${r.target}% reference` })),
      { label: "About to move", amount: move },
      ...trims.map((t) => t.detail),
    ],
  };
}

function spreadIdeas(i: SignalInput): Idea[] {
  const out: Idea[] = [];
  const s = stockSpread(i.positions);
  if (s.largest && s.flags.stock) {
    const frac = s.largest.value > 0 ? s.trimToLimit / s.largest.value : 0;
    const tax = taxToSell(i, s.largest.assetId, frac);
    out.push({
      key: `spread-stock:${s.largest.assetId}`,
      kind: "spread",
      title: `${s.largest.name} is ${round(s.largest.share)}% of your listed stocks`,
      impact: 0,
      signal: `${round(s.largest.share)}% against a ${STOCK_LIMIT}% mark`,
      why: "One company decides a large part of your equity result. Spreading across more holdings lowers the damage if it falls. Selling and buying elsewhere can create tax, shown in the working.",
      details: [
        { label: "Largest stock", text: `${s.largest.name}, ${formatINRWhole(s.largest.value)}` },
        { label: "Top 5 stocks", text: `${round(s.top5Share)}% of listed stocks` },
        { label: `To reach ${STOCK_LIMIT}%, sell about`, amount: s.trimToLimit },
        { label: "Extra tax this year on that sale", amount: tax },
        { label: "Note", text: "Buying something else resets cost. Check with a tax professional." },
      ],
    });
  } else if (s.flags.top5) {
    out.push({
      key: "spread-top5",
      kind: "spread",
      title: `Your top 5 stocks are ${round(s.top5Share)}% of your listed stocks`,
      impact: 0,
      signal: `${round(s.top5Share)}% against a ${TOP5_LIMIT}% mark`,
      why: "A few names decide most of your share result. Adding other holdings, or a broad index fund, spreads that out.",
      details: [{ label: "Top 5 stocks", text: `${round(s.top5Share)}% of listed stocks` }, { label: "Stocks held", text: String(s.count) }],
    });
  }

  // Funds in one category, and too much in one risky kind of fund. Needs fund data (category per fund).
  const known = i.funds.filter((f) => f.category && (f.value ?? 0) > 0);
  const byCat = new Map<string, FundCard[]>();
  for (const f of known) byCat.set(f.category as string, [...(byCat.get(f.category as string) ?? []), f]);
  for (const [category, list] of byCat) {
    if (list.length < 2) continue;
    const label = category.replace(/^.*? - /, "");
    out.push({
      key: `spread-funds:${category}`,
      kind: "spread",
      title: `You hold ${list.length} ${label.replace(/ Fund$/, "")} funds: likely overlap`,
      impact: 0,
      signal: "Same category",
      why: "Funds in the same category usually own many of the same shares, so a second one adds cost and paperwork without much extra spread. Exact overlap needs each fund's portfolio file; this is an estimate from the category.",
      details: [
        ...list.map((f) => ({ label: f.name, amount: f.value ?? 0 })),
        { label: "Idea", text: "Keep one, or move one to a different category" },
      ],
    });
  }
  const equityFunds = known.filter((f) => /^Equity Scheme/i.test(f.category ?? ""));
  const equityTotal = equityFunds.reduce((a, f) => a + (f.value ?? 0), 0);
  const risky = equityFunds.filter((f) => /small cap|sectoral|thematic/i.test(f.category ?? ""));
  const riskyTotal = risky.reduce((a, f) => a + (f.value ?? 0), 0);
  if (equityTotal > 0 && (riskyTotal / equityTotal) * 100 > 40) {
    out.push({
      key: "spread-risky-funds",
      kind: "spread",
      title: `Small cap and sector funds are ${round((riskyTotal / equityTotal) * 100)}% of your equity funds`,
      impact: 0,
      signal: "Above a 40% mark",
      why: "Small cap and sector or theme funds swing more than broad funds, so a large share in them raises the ups and downs of your whole equity holding.",
      details: risky.map((f) => ({ label: f.name, amount: f.value ?? 0 })),
    });
  }
  return out;
}

function fundIdeas(i: SignalInput): Idea[] {
  const out: Idea[] = [];
  for (const f of i.funds) {
    if (f.result.kind !== "rated" || (f.result.rating !== "Average" && f.result.rating !== "Poor") || f.peers.length === 0) continue;
    const tax = taxToSell(i, f.assetId);
    out.push({
      key: `fund:${f.assetId}`,
      kind: "fund",
      title: `${f.name} is rated ${f.result.rating}: rank ${f.result.rank} of ${f.result.of} in its category over ${f.result.basis === "3Y" ? "3 years" : "1 year"}`,
      impact: 0,
      signal: f.r3 !== null && f.median3 !== null ? `3Y ${pct1(f.r3)} vs median ${pct1(f.median3)}` : `Rated ${f.result.rating}`,
      why: `Funds in the same category with higher 3-year returns are listed in the working. Past returns do not predict future ones, and this is not a recommendation. Switching would cost about ${formatINRWhole(tax)} in tax this year, and it resets your cost.`,
      details: [
        { label: "Your fund", text: `1Y ${f.r1 === null ? "–" : pct1(f.r1)} · 3Y ${f.r3 === null ? "–" : pct1(f.r3)} · 5Y ${f.r5 === null ? "–" : pct1(f.r5)}` },
        ...(f.median3 !== null ? [{ label: "Category median, 3 years", text: pct1(f.median3) }] : []),
        ...f.peers.map((p) => ({ label: p.name, text: `3Y ${pct1(p.r3)}` })),
        { label: "Extra tax this year if you switch", amount: tax },
        { label: "Source", text: "AMFI category and NAV history. See the Funds tab for the full list." },
      ],
    });
  }
  return out;
}

/** Fund, mix and spread ideas, in that order. Each has no rupee saving. */
export function buildSignalIdeas(input: SignalInput): Idea[] {
  const mix = mixIdea(input);
  return [...fundIdeas(input), ...(mix ? [mix] : []), ...spreadIdeas(input)];
}
