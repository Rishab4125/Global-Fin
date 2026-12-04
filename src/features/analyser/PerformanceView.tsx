import Link from "next/link";
import { Amount } from "@/components/Amount";
import { ParamSelect } from "@/components/ParamSelect";
import { SegmentLinks } from "@/components/SegmentLinks";
import { InfoHead } from "@/components/InfoHead";
import { Kpi, SectionCard } from "@/components/ui";
import { formatDate, formatINRCompact, formatINRWhole, formatPercent, gainClass } from "@/lib/format";
import type { Allocation, Bucket, Profile } from "./allocation";
import { BUCKETS, PROFILES } from "./allocation";
import { BENCHMARKS, type Benchmark, type BenchmarkResult } from "./benchmarks";
import { rankCategories, type CategoryRow, type Concentration, type Contributor, type Measure } from "./performance";
import { STOCK_LIMIT, TOP5_LIMIT, type StockSpread } from "./spread";

export type Metric = Measure;
export const METRICS: { id: Metric; label: string }[] = [
  { id: "xirr", label: "XIRR" },
  { id: "return", label: "Return %" },
  { id: "gain", label: "Gain" },
];

/** A horizontal bar scaled to `max`. Loss in red. */
function Bar({ value, max, tone = "primary" }: { value: number; max: number; tone?: "primary" | "muted" }) {
  const w = max > 0 ? Math.min(100, (Math.abs(value) / max) * 100) : 0;
  const bg = value < 0 ? "bg-loss" : tone === "muted" ? "bg-[#8fb8a2]" : "bg-primary";
  return (
    <div className="h-3 min-w-0 overflow-hidden rounded-full bg-surface2" aria-hidden>
      <div className={`h-full rounded-full ${bg}`} style={{ width: `${w}%` }} />
    </div>
  );
}

const pct = (n: number | null) => (n === null ? "–" : formatPercent(n, { sign: true }));

export function PerformanceView({
  yourXirr,
  since,
  bench,
  benchmark,
  rows,
  metric,
  metricHref,
  top,
  bottom,
  allocation,
  profile,
  profileHref,
  ownProfile,
  buckets,
  profileSet,
  profileCanBeSet,
  concentration,
  spread,
  unvaluedCount,
}: {
  yourXirr: number | null;
  /** Date of the first cash flow counted. */
  since: string | null;
  bench: BenchmarkResult | { kind: "unavailable" };
  benchmark: Benchmark;
  rows: CategoryRow[];
  metric: Metric;
  metricHref: (m: Metric) => string;
  top: Contributor[];
  bottom: Contributor[];
  allocation: Allocation;
  profile: Profile;
  profileHref: (p: Profile) => string;
  /** The user's saved profile (Balanced when none was chosen). */
  ownProfile: Profile;
  /** The kinds of investment the reference mix covers. */
  buckets: Bucket[];
  /** True when the user answered the questionnaire, false when it was skipped or never taken. */
  profileSet: boolean;
  profileCanBeSet: boolean;
  concentration: Concentration;
  spread: StockSpread;
  unvaluedCount: number;
}) {
  const ranking = rankCategories(rows, metric);
  const shownMetric = ranking.measure;
  const key = (r: CategoryRow) => (shownMetric === "return" ? r.returnPct : shownMetric === "xirr" ? r.xirr : r.gain);
  const sorted = ranking.ranked;
  const max = Math.max(1, ...sorted.map((r) => Math.abs(key(r) ?? 0)));
  const cap = Math.max(1, Math.abs(yourXirr ?? 0), bench.kind === "ok" ? Math.abs(bench.xirr) : 0);
  const gap = yourXirr !== null && bench.kind === "ok" ? yourXirr - bench.xirr : null;
  const allMax = Math.max(1, ...allocation.rows.map((r) => Math.max(r.actual, r.target)));

  return (
    <div className="space-y-4">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <InfoHead
              heading={<p className="t-label">Your annual return{since ? `, since ${formatDate(since)}` : ""}</p>}
              info={
                <>
                  Your return counts every purchase, sale and dividend on its date. The comparison puts the same money in and out of {benchmark.proxy} on
                  the same days. Real estate is left out, and so are holdings with no value yet.
                </>
              }
            />
            <p className={`t-hero mt-1 num ${yourXirr === null ? "text-muted" : gainClass(yourXirr)}`}>{pct(yourXirr)}</p>
          </div>
          <ParamSelect
            param="bm"
            label="Compare with"
            value={benchmark.id}
            defaultValue="nifty50"
            options={BENCHMARKS.map((b) => ({ value: b.id, label: b.label }))}
          />
        </div>

        {bench.kind === "ok" && yourXirr !== null ? (
          <>
            <p className={`t-body-strong mt-3 ${gainClass(gap ?? 0)}`}>
              {formatPercent(Math.abs(gap ?? 0))} a year {gap !== null && gap >= 0 ? "ahead of" : "behind"} {benchmark.label}
            </p>
            <div className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-2">
              <span className="t-label">You</span>
              <Bar value={yourXirr} max={cap} />
              <span className="t-body-strong num text-right">{pct(yourXirr)}</span>
              <span className="t-label truncate">{benchmark.label}</span>
              <Bar value={bench.xirr} max={cap} tone="muted" />
              <span className="t-body-strong num text-right">{pct(bench.xirr)}</span>
            </div>
          </>
        ) : (
          <p className="t-body mt-3 text-muted">
            {bench.kind === "short"
              ? `The ${benchmark.label} index fund used for comparison only starts on ${formatDate(bench.from)}, after your first investment, so a fair comparison is not possible. Try Nifty 50.`
              : bench.kind === "unavailable"
                ? "The benchmark history could not be loaded right now. Try again in a while."
                : "Not enough history yet. This needs about three months of investments and a price for what you hold."}
          </p>
        )}
      </section>

      <SectionCard
        title="Return by category"
        info="Categories are ranked by XIRR by default. Gain only rewards the biggest holding, and Return % ignores when the money went in and what you already sold, so XIRR is the fairer rank. A category with under 90 days of history, or no annual return (such as real estate), is not ranked. Return % is the gain on what you hold now."
      >
        <SegmentLinks
          label="Measure"
          className="mb-4"
          items={METRICS.map((m) => ({ href: metricHref(m.id), label: m.label, active: m.id === metric }))}
        />
        {metric === "gain" && <p className="t-caption mb-3">Gain shows size, not skill, so categories are not ranked on it.</p>}
        {ranking.fellBack && <p className="t-caption mb-3">No category has enough history for XIRR yet, so they are ranked by Return %.</p>}
        {rows.length === 0 ? (
          <p className="t-caption">Nothing is valued yet.</p>
        ) : (
          <ul className="space-y-4">
            {sorted.map((r) => {
              const v = key(r);
              return (
                <li key={r.category} className="min-w-0">
                  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-x-3">
                    <span className="t-label truncate">
                      {r.rank !== null && <span className="text-muted">#{r.rank} </span>}
                      {r.category}
                    </span>
                    <Bar value={v ?? 0} max={max} />
                    <span className={`t-body-strong num text-right ${v === null ? "text-muted" : gainClass(v)}`}>
                      {shownMetric === "gain" ? <Amount>{formatINRCompact(r.gain, { sign: true })}</Amount> : pct(v)}
                    </span>
                  </div>
                  <p className="t-caption mt-1 [overflow-wrap:anywhere]">
                    <Amount>{formatINRCompact(r.invested)}</Amount> in → <Amount>{formatINRCompact(r.value)}</Amount> now ·{" "}
                    <Amount>{formatINRCompact(r.gain, { sign: true })}</Amount> · {pct(r.returnPct)} · XIRR {pct(r.xirr)}
                  </p>
                </li>
              );
            })}
            {ranking.unranked.map((r) => (
              <li key={r.category} className="flex items-baseline justify-between gap-3">
                <span className="t-label truncate">{r.category}</span>
                <span className="t-caption text-right">Not ranked: no annual return can be worked out</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="What added most" info="Biggest gains, in rupees.">
          <ContributorList items={top} empty="No holding is in profit." />
        </SectionCard>
        <SectionCard title="What cost most" info="Biggest losses, in rupees.">
          <ContributorList items={bottom} empty="No holding is at a loss." />
        </SectionCard>
      </div>

      <SectionCard
        title="Mix against a reference"
        info={
          <>
            Your investments against an example mix for the profile. The bar is what you hold, the tick is the reference, and amber means 10 or more points
            away. Real estate and other assets are not counted.
            {allocation.excludedValue > 0 && (
              <>
                {" "}
                <Amount>{formatINRCompact(allocation.excludedValue)}</Amount> is in real estate and other assets right now.
              </>
            )}
          </>
        }
      >
        <SegmentLinks label="Risk profile" className="mb-4" items={PROFILES.map((p) => ({ href: profileHref(p), label: p, active: p === profile }))} />
        {allocation.total <= 0 ? (
          <p className="t-caption">Nothing is valued yet.</p>
        ) : (
          <ul className="space-y-3">
            {allocation.rows.map((r) => (
              <li key={r.bucket} className="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] items-center gap-x-3">
                <span className="t-label">{r.bucket}</span>
                <div className="relative h-3 min-w-0 rounded-full bg-surface2" role="img" aria-label={`${r.bucket}: ${Math.round(r.actual)} percent, reference ${r.target} percent`}>
                  <div className={`h-full rounded-full ${r.flagged ? "bg-accent" : "bg-primary"}`} style={{ width: `${(r.actual / allMax) * 100}%` }} />
                  <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink" style={{ left: `${(r.target / allMax) * 100}%` }} />
                </div>
                <span className="t-body-strong num text-right">
                  {Math.round(r.actual)}% <span className="t-caption">/ {r.target}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="t-caption mt-4">
          {profile !== ownProfile
            ? `You are previewing ${profile}; your profile is ${ownProfile}.`
            : profileSet
              ? `${profile} is your profile.`
              : `${profile} is used because no profile has been set.`}
          {buckets.length < BUCKETS.length && ` Reference covers ${buckets.join(", ").toLowerCase()} only.`}
          {profileCanBeSet && (
            <>
              {" "}
              <Link href="/analyser/risk-profile" className="font-medium text-primary hover:underline">
                {profileSet ? "Retake the questions" : "Set your risk profile"}
              </Link>
              .
            </>
          )}
        </p>
      </SectionCard>

      <SectionCard title="Concentration" info="How much rides on a few holdings. Real estate is not counted.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <Kpi label="Top 5 holdings" value={`${Math.round(concentration.top5Share)}%`} hint="of your investments" />
          <Kpi
            label="Largest holding"
            value={concentration.largest ? `${Math.round(concentration.largest.share)}%` : "–"}
            hint={concentration.largest?.name}
          />
          <Kpi label="Shares and equity funds" value={String(concentration.equityHoldings)} hint="holdings" />
        </div>
      </SectionCard>

      <SpreadCard spread={spread} />

      {unvaluedCount > 0 && (
        <p className="t-caption">
          {unvaluedCount} {unvaluedCount === 1 ? "holding has" : "holdings have"} no price or value yet and {unvaluedCount === 1 ? "is" : "are"} left out of
          everything above.{" "}
          <Link href="/holdings" className="font-medium text-primary hover:underline">
            Add values on Holdings
          </Link>
        </p>
      )}
    </div>
  );
}

function ShareBar({ label, share, mark, over }: { label: string; share: number; mark: number; over: boolean }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_3rem] items-center gap-x-3">
      <span className="t-caption truncate">{label}</span>
      <div className="relative h-3 min-w-0 rounded-full bg-surface2" role="img" aria-label={`${label}: ${Math.round(share)} percent, mark at ${mark} percent`}>
        <div className={`h-full rounded-full ${over ? "bg-accent" : "bg-primary"}`} style={{ width: `${Math.min(100, share)}%` }} />
        <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink" style={{ left: `${mark}%` }} />
      </div>
      <span className="t-body-strong num text-right">{Math.round(share)}%</span>
    </div>
  );
}

function SpreadCard({ spread }: { spread: StockSpread }) {
  if (spread.count === 0) return null;
  const { largest, flags } = spread;
  return (
    <SectionCard
      title="Spread within categories"
      info={`How evenly your listed stocks are spread, so one company does not decide the result. The marks are ${STOCK_LIMIT}% for one stock and ${TOP5_LIMIT}% for the top five, and they flag only with enough stocks (7 for one stock, 9 for the top five), since fewer are bunched by nature. Spread across mutual fund categories arrives with fund data.`}
    >
      <p className="t-label mb-2">Listed stocks ({spread.count})</p>
      <div className="space-y-3">
        <ShareBar label="Largest stock" share={largest?.share ?? 0} mark={STOCK_LIMIT} over={flags.stock} />
        <ShareBar label="Top 5 stocks" share={spread.top5Share} mark={TOP5_LIMIT} over={flags.top5} />
      </div>
      {(flags.stock || flags.top5) && largest ? (
        <p className="t-caption mt-3">
          {flags.stock && (
            <>
              {largest.name} is {Math.round(largest.share)}% of your listed stocks (mark {STOCK_LIMIT}%). Bringing it to the mark means selling about{" "}
              <Amount>{formatINRCompact(spread.trimToLimit)}</Amount>, and selling can create tax.{" "}
            </>
          )}
          {flags.top5 && <>Your top five stocks are {Math.round(spread.top5Share)}% of the total.</>}
        </p>
      ) : (
        <p className="t-caption mt-3">Nothing is bunched up.</p>
      )}
    </SectionCard>
  );
}

function ContributorList({ items, empty }: { items: Contributor[]; empty: string }) {
  if (items.length === 0) return <p className="t-caption">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((c) => (
        <li key={c.assetId} className="flex items-center justify-between gap-3 py-2.5">
          <Link href={`/holdings/${c.assetId}`} className="t-body-strong min-w-0 truncate hover:text-primary">
            {c.name}
          </Link>
          <span className={`shrink-0 text-right num ${gainClass(c.gain)}`}>
            <span className="t-body-strong block">
              <Amount>{formatINRWhole(c.gain, { sign: true })}</Amount>
            </span>
            <span className="t-caption block">{pct(c.returnPct)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
