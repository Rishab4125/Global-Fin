import { ChartLine, Lightbulb } from "lucide-react";
import Link from "next/link";
import { Amount } from "@/components/Amount";
import { HideAmountsButton } from "@/components/HideAmountsButton";
import { InfoHead } from "@/components/InfoHead";
import { ParamSelect } from "@/components/ParamSelect";
import { SegmentLinks } from "@/components/SegmentLinks";
import { EmptyState, Kpi, PageHeader, SectionCard } from "@/components/ui";
import { unitsNow } from "@/domain/corporateActions";
import { financialYear, todayIso } from "@/domain/dates";
import type { GainEvent } from "@/domain/gains";
import { fyOptions } from "@/domain/period";
import { requireUser } from "@/features/auth/session";
import { redirect } from "next/navigation";
import { BUCKETS, DEFAULT_PROFILE, buildAllocation, profileOf, type Profile } from "@/features/analyser/allocation";
import { loadRiskProfile } from "@/features/analyser/riskLoad";
import { benchmarkById, benchmarkXirr } from "@/features/analyser/benchmarks";
import { costsFor, earlySaleTax } from "@/features/analyser/costs";
import { CostsView } from "@/features/analyser/CostsView";
import { loadBenchmarkSeries } from "@/features/analyser/benchmarkLoad";
import { IdeaCard } from "@/features/analyser/IdeaCard";
import { buildTaxIdeas } from "@/features/analyser/ideas";
import { loadIdeaStatuses } from "@/features/analyser/load";
import { categoryRows, concentration, contributors } from "@/features/analyser/performance";
import { PerformanceView, type Metric } from "@/features/analyser/PerformanceView";
import { buildPositions } from "@/features/analyser/positions";
import { stockSpread } from "@/features/analyser/spread";
import { FundsView } from "@/features/analyser/FundsView";
import { buildSignalIdeas } from "@/features/analyser/signals";
import { buildFundCards } from "@/features/funds/cards";
import { loadFundRows } from "@/features/funds/load";
import { RATINGS } from "@/features/funds/rating";
import { applyStatuses } from "@/features/analyser/status";
import { fyTax, simulatedSales, taxChangeIfSold, topTaxEvents, type TaxEventKind } from "@/features/analyser/tax";
import { loadPortfolio } from "@/features/portfolio/data";
import { assetXirr, portfolioFlows } from "@/features/portfolio/returns";
import { loadValuations } from "@/features/prices/load";
import { formatDate, formatINRWhole, gainClass } from "@/lib/format";

export const metadata = { title: "Analyser" };
// Updating fund data from this page can take most of a minute.
export const maxDuration = 60;

type Query = { seg?: string; fy?: string; hidden?: string; bm?: string; profile?: string; cm?: string; te?: string; fr?: string };

export default async function AnalyserPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const user = await requireUser();
  const pf = await loadPortfolio(user.id);
  const today = todayIso();
  const currentFy = financialYear(today);

  const valuations = await loadValuations(user.id, pf.assets);
  const factor = unitsNow(pf.actions, today);
  const positions = buildPositions(pf.assets, pf.lots, pf.sold, factor, valuations, today);
  const events: GainEvent[] = [...pf.saleEvents, ...pf.miscEvents, ...pf.dividendEvents];

  const earliest = [...pf.lots.map((l) => l.buyDate), ...events.map((e) => e.date)].sort()[0] ?? null;
  const fys = fyOptions(earliest, today);
  const fy = fys.includes(query.fy ?? "") ? (query.fy as string) : currentFy;
  const seg = query.seg === "ideas" ? "ideas" : query.seg === "tax" ? "tax" : query.seg === "costs" ? "costs" : query.seg === "funds" ? "funds" : "performance";

  const empty = pf.lots.length === 0 && events.length === 0;

  // First time in Analyser: offer the short questionnaire once (it can be skipped, which stores Balanced).
  const risk = await loadRiskProfile(user.id);
  if (!empty && risk.kind === "none" && seg === "performance") redirect("/analyser/risk-profile?first=1");
  const ownProfile = risk.kind === "saved" ? risk.saved.profile : DEFAULT_PROFILE;
  const buckets = risk.kind === "saved" ? risk.saved.buckets : [...BUCKETS];

  // Fund ratings feed the Funds tab and the ideas, so they are worked out for every view.
  const fundData = await loadFundRows();
  const heldPositions = new Map(positions.map((p) => [p.assetId, p]));
  const fundCards =
    fundData.kind === "ok"
      ? buildFundCards(
          pf.assets
            .filter((a) => (a.type === "equity_mf" || a.type === "debt_mf") && heldPositions.has(a.id))
            .map((a) => ({ assetId: a.id, name: a.name, isin: a.isin, value: heldPositions.get(a.id)?.value ?? null })),
          fundData.rows,
        )
      : [];

  const current = fyTax(pf.rows, currentFy);
  const all = [
    ...buildTaxIdeas({ positions, lots: pf.lots, sold: pf.sold, unitsNow: factor, events, slabRate: pf.slabRate, today, fy: current }),
    ...buildSignalIdeas({ positions, lots: pf.lots, sold: pf.sold, unitsNow: factor, events, slabRate: pf.slabRate, today, profile: ownProfile, buckets, funds: fundCards }),
  ];
  const { shown, hidden } = applyStatuses(all, await loadIdeaStatuses(user.id), today);
  const saving = shown.reduce((s, i) => s + i.impact, 0);
  const taxIdeas = shown.filter((i) => i.impact > 0).length;

  // Performance: only worked out (and the benchmark only fetched) when that view is open.
  let performance: React.ReactNode = null;
  if (seg === "performance" && !empty) {
    const valueNow = new Map(positions.filter((p) => p.value !== null).map((p) => [p.assetId, p.value as number]));
    const heldIds = new Set(positions.map((p) => p.assetId));
    const { past, finalValue } = portfolioFlows(pf.assets, pf.lots, pf.saleEvents, pf.actions, valueNow, heldIds, today);
    const benchmark = benchmarkById(query.bm);
    const series = await loadBenchmarkSeries(benchmark.code);
    const metric: Metric = query.cm === "return" ? "return" : query.cm === "gain" ? "gain" : "xirr";
    // The saved profile is the default; ?profile= only previews another one.
    const profile = query.profile ? profileOf(query.profile) : ownProfile;
    const link = (over: Record<string, string | undefined>) => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries({ bm: query.bm, profile: query.profile, cm: query.cm, ...over })) if (v) params.set(k, v);
      const qs = params.toString();
      return `/analyser${qs ? `?${qs}` : ""}`;
    };
    const contrib = contributors(positions);
    performance = (
      <PerformanceView
        yourXirr={assetXirr(finalValue > 0 ? [...past, { date: today, amount: finalValue }] : past)}
        since={past.map((f) => f.date).sort()[0] ?? null}
        bench={series ? benchmarkXirr(past, series, today) : { kind: "unavailable" }}
        benchmark={benchmark}
        rows={categoryRows(positions, pf.assets, pf.lots, pf.saleEvents, pf.actions, today)}
        metric={metric}
        metricHref={(m) => link({ cm: m === "xirr" ? undefined : m })}
        top={contrib.top}
        bottom={contrib.bottom}
        allocation={buildAllocation(positions, profile, buckets)}
        profile={profile}
        profileHref={(p: Profile) => link({ profile: p === ownProfile ? undefined : p })}
        ownProfile={ownProfile}
        buckets={buckets}
        profileSet={risk.kind === "saved" && risk.saved.method === "questionnaire"}
        profileCanBeSet={risk.kind !== "unavailable"}
        concentration={concentration(positions)}
        spread={stockSpread(positions)}
        unvaluedCount={positions.filter((p) => p.value === null).length}
      />
    );
  }

  // Funds: rated only when that view is open.
  let fundsView: React.ReactNode = null;
  if (seg === "funds" && !empty) {
    const cards = fundCards;
    const switchTax = new Map<string, number>();
    for (const c of cards.filter((x) => x.peers.length > 0)) {
      const sim = simulatedSales(positions, pf.lots, pf.sold, factor, today, new Set([c.assetId]));
      switchTax.set(c.assetId, taxChangeIfSold(events, pf.lots, pf.slabRate, sim, today));
    }
    const filter = RATINGS.find((r) => r === query.fr) ?? "All";
    fundsView = (
      <FundsView
        cards={cards}
        filter={filter}
        filterHref={(f) => `/analyser?seg=funds${f === "All" ? "" : `&fr=${f}`}`}
        switchTax={switchTax}
        unavailable={fundData.kind === "unavailable"}
      />
    );
  }

  return (
    <div>
      <PageHeader title="Analyser" description="How your investments are doing, what your tax looks like, and ideas to lower it." actions={<HideAmountsButton />} />

      {empty ? (
        <SectionCard>
          <EmptyState
            icon={ChartLine}
            title="Nothing to analyse yet"
            text="Add or import your investments and the Analyser will show your tax and ideas."
            action={
              <Link href="/holdings?add=1" className="btn-primary">
                Add investment
              </Link>
            }
          />
        </SectionCard>
      ) : (
        <>
          <SegmentLinks
            label="Analyser sections"
            items={[
              { href: "/analyser", label: "Performance", active: seg === "performance" },
              { href: "/analyser?seg=tax", label: "Tax", active: seg === "tax" },
              { href: "/analyser?seg=costs", label: "Costs", active: seg === "costs" },
              { href: "/analyser?seg=funds", label: "Funds", active: seg === "funds" },
              { href: "/analyser?seg=ideas", label: shown.length ? `Ideas (${shown.length})` : "Ideas", active: seg === "ideas" },
            ]}
          />
          {seg === "performance" ? (
            performance
          ) : seg === "costs" ? (
            <CostsView
              costs={costsFor(fy, pf.lots, pf.saleEvents, pf.miscEvents)}
              early={earlySaleTax(pf.rows, fy, pf.slabRate)}
              fys={fys}
              fy={fy}
              currentFy={currentFy}
              regularFunds={pf.assets
                .filter((a) => (a.type === "equity_mf" || a.type === "debt_mf") && a.details.plan === "Regular" && positions.some((p) => p.assetId === a.id))
                .map((a) => ({ assetId: a.id, name: a.name }))}
            />
          ) : seg === "funds" ? (
            fundsView
          ) : seg === "tax" ? (
            <TaxView
              t={fyTax(pf.rows, fy)}
              fys={fys}
              fy={fy}
              currentFy={currentFy}
              ifSold={taxChangeIfSold(events, pf.lots, pf.slabRate, simulatedSales(positions, pf.lots, pf.sold, factor, today), today)}
              valued={positions.filter((p) => p.price !== null).length}
              held={positions.length}
              eventKind={query.te === "loss" ? "loss" : "gain"}
              losses={positions.filter((p) => p.gain !== null && p.gain < -1).sort((a, b) => (a.gain ?? 0) - (b.gain ?? 0)).slice(0, 5)}
            />
          ) : (
            <div className="space-y-4">
              <section className="card">
                {shown.length > 0 ? (
                  <>
                    <InfoHead
                      heading={<p className="t-label">{taxIdeas > 0 ? "Ideas could save up to" : "Ideas to look at"}</p>}
                      info={`From your own records, today's prices and public fund data, for FY ${currentFy}. Some tax ideas overlap, so the total is a ceiling. Fund, mix and spread ideas point at something to look at and have no rupee saving; each one shows its working and the tax of acting on it.`}
                    />
                    {taxIdeas > 0 ? (
                      <p className="t-hero mt-1 text-gain">
                        <Amount>{formatINRWhole(saving)}</Amount>
                      </p>
                    ) : (
                      <p className="t-hero mt-1">{shown.length}</p>
                    )}
                    <p className="t-caption mt-2">
                      {taxIdeas > 0
                        ? `Across ${taxIdeas} tax ${taxIdeas === 1 ? "idea" : "ideas"} for FY ${currentFy}${shown.length > taxIdeas ? `, plus ${shown.length - taxIdeas} to look at on funds, mix and spread` : ""}.`
                        : `On funds, mix and spread. No tax saving to report right now.`}
                    </p>
                  </>
                ) : (
                  <div className="flex items-start gap-3">
                    <Lightbulb size={20} className="mt-0.5 shrink-0 text-muted" />
                    <div>
                      <p className="t-title">No ideas right now</p>
                      <p className="t-caption mt-1">
                        {valuations.size === 0
                          ? "Ideas need prices. Press Refresh prices on Holdings, or enter values for holdings without a price."
                          : "Nothing to suggest with today's prices and your records. This is rechecked whenever they change."}
                      </p>
                    </div>
                  </div>
                )}
              </section>
              {shown.map((i) => (
                <IdeaCard key={i.key} idea={i} />
              ))}
              {hidden.length > 0 &&
                (query.hidden === "1" ? (
                  <>
                    <h2 className="t-title pt-2">Set aside</h2>
                    {hidden.map((h) => (
                      <IdeaCard key={h.idea.key} idea={h.idea} hidden={{ status: h.status, snoozedUntil: h.snoozedUntil }} />
                    ))}
                    <Link href="/analyser?seg=ideas" scroll={false} className="text-sm font-medium text-primary hover:underline">
                      Hide these again
                    </Link>
                  </>
                ) : (
                  <Link href="/analyser?seg=ideas&hidden=1" scroll={false} className="text-sm font-medium text-primary hover:underline">
                    Show {hidden.length} set aside
                  </Link>
                ))}
            </div>
          )}
          <p className="t-caption mt-6">
            Educational information, not investment advice. These are calculations on your own records and public prices, and an
            estimate of tax, not a tax filing. Check with a qualified professional before acting.
          </p>
        </>
      )}
    </div>
  );
}

const eventsHref = (fy: string, currentFy: string, kind: TaxEventKind) => {
  const params = new URLSearchParams({ seg: "tax" });
  if (fy !== currentFy) params.set("fy", fy);
  if (kind === "loss") params.set("te", "loss");
  return `/analyser?${params.toString()}`;
};

function TaxView({
  t,
  fys,
  fy,
  currentFy,
  ifSold,
  valued,
  held,
  eventKind,
  losses,
}: {
  t: ReturnType<typeof fyTax>;
  fys: string[];
  fy: string;
  currentFy: string;
  ifSold: number;
  valued: number;
  held: number;
  eventKind: TaxEventKind;
  losses: { assetId: string; name: string; gain: number | null }[];
}) {
  const events = topTaxEvents(t.rows, eventKind, 5);
  const gains = topTaxEvents(t.rows, "gain", 0);
  const losing = topTaxEvents(t.rows, "loss", 0);
  const usedPct = t.exemptionTotal > 0 ? Math.min(100, (t.exemptionUsed / t.exemptionTotal) * 100) : 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <ParamSelect
          param="fy"
          label="Financial year"
          value={fy}
          defaultValue={currentFy}
          options={fys.map((f) => ({ value: f, label: f === currentFy ? `FY ${f} (current)` : `FY ${f}` }))}
        />
      </div>

      <section className="card">
        <InfoHead
          heading={<p className="t-label">Estimated tax, FY {t.fy}</p>}
          info="Includes 4% cess. Surcharge, indexation and loss carry-forward are not modelled."
        />
        <p className="t-hero mt-1">
          <Amount>{formatINRWhole(t.tax)}</Amount>
        </p>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Kpi label="Short-term gain" value={<Amount>{formatINRWhole(t.stcg, { sign: true })}</Amount>} tone={t.stcg > 0 ? "gain" : t.stcg < 0 ? "loss" : "default"} />
        <Kpi label="Long-term gain" value={<Amount>{formatINRWhole(t.ltcg, { sign: true })}</Amount>} tone={t.ltcg > 0 ? "gain" : t.ltcg < 0 ? "loss" : "default"} />
        <Kpi label="Dividends and other income" value={<Amount>{formatINRWhole(t.income)}</Amount>} hint="Taxed at your slab rate" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Tax-free limit on long-term gains" info="Shares and equity funds, each financial year. Unused limit does not carry over.">
          <div className="flex items-baseline justify-between gap-3">
            <span className="t-body-strong num">
              <Amount>{formatINRWhole(t.exemptionUsed)}</Amount> used
            </span>
            <span className="t-label num">
              <Amount>{formatINRWhole(t.exemptionLeft)}</Amount> left of <Amount>{formatINRWhole(t.exemptionTotal)}</Amount>
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface2" role="img" aria-label={`${Math.round(usedPct)} percent of the limit used`}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${usedPct}%` }} />
          </div>
          {fy === currentFy && t.exemptionLeft > 0 && (
            <p className="t-caption mt-3">
              <Link href="/analyser?seg=ideas" scroll={false} className="font-medium text-primary hover:underline">
                See how this can be used
              </Link>
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="If you sold everything today"
          info="Extra tax this year on the gains you have not booked yet. Uses today's prices and your realised sales this year, so the exemption and losses are counted."
        >
          <p className="t-kpi num">
            <Amount>{formatINRWhole(ifSold)}</Amount>
          </p>
          <p className="t-caption mt-2">
            {valued} of {held} {held === 1 ? "holding has" : "holdings have"} a price or value.
          </p>
        </SectionCard>
      </div>

      <SectionCard
        title="Tax events"
        info={`The five biggest in FY ${t.fy}: the most tax first under Gains, the biggest loss first under Losses. Sales, dividends and misc entries.`}
        flush
      >
        <div className="px-4 pt-3 sm:px-5">
          <SegmentLinks
            label="Tax events"
            className="mb-1"
            items={[
              { href: eventsHref(fy, currentFy, "gain"), label: `Gains (${gains.total})`, active: eventKind === "gain" },
              { href: eventsHref(fy, currentFy, "loss"), label: `Losses (${losing.total})`, active: eventKind === "loss" },
            ]}
          />
        </div>
        {events.shown.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">{eventKind === "gain" ? "No gains realised in this year." : "No losses realised in this year."}</p>
        ) : (
          <ul className="divide-y divide-line">
            {events.shown.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <span className="min-w-0">
                  <span className="t-body-strong block truncate">{r.label}</span>
                  <span className="t-caption block">
                    {formatDate(r.date)} · {r.income !== 0 ? "Income" : r.ltcg !== 0 ? "Long-term" : "Short-term"}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`t-body-strong num block ${gainClass(r.gain)}`}>
                    <Amount>{formatINRWhole(r.gain, { sign: true })}</Amount>
                  </span>
                  <span className="t-caption num block">
                    tax <Amount>{formatINRWhole(r.tax)}</Amount>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-5">
          <span className="t-caption">
            {events.total > events.shown.length ? `Showing ${events.shown.length} of ${events.total}` : `${events.total} in total`}
          </span>
          <Link href="/gains" className="text-sm font-medium text-primary hover:underline">
            Every sale, misc entry and export: Gains
          </Link>
        </div>
      </SectionCard>

      {losses.length > 0 && (
        <SectionCard title="Losses you hold" info="Unrealised losses. Selling one in a year with gains can lower that year's tax." flush>
          <ul className="divide-y divide-line">
            {losses.map((p) => (
              <li key={p.assetId} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <Link href={`/holdings/${p.assetId}`} className="t-body-strong min-w-0 truncate hover:text-primary">
                  {p.name}
                </Link>
                <span className="t-body-strong num shrink-0 text-loss">
                  <Amount>{formatINRWhole(p.gain ?? 0)}</Amount>
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
