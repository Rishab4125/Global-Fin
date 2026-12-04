import { Amount } from "@/components/Amount";
import { SegmentLinks } from "@/components/SegmentLinks";
import { InfoHead } from "@/components/InfoHead";
import { SectionCard } from "@/components/ui";
import { RATINGS, type Rating } from "@/features/funds/rating";
import type { FundCard } from "@/features/funds/cards";
import { RefreshFundsButton } from "@/features/funds/RefreshFundsButton";
import { formatDate, formatINRWhole, formatPercent, gainClass } from "@/lib/format";

const pct = (n: number | null) => (n === null ? "–" : formatPercent(n, { sign: true }));

const TONE: Record<Rating, string> = {
  Excellent: "bg-primary text-[var(--on-primary)]",
  Good: "bg-primary-soft text-primary-strong",
  Average: "bg-accent/15 text-accent-strong",
  Poor: "bg-loss/10 text-loss",
};
const NEUTRAL = "bg-surface2 text-muted";

function label(c: FundCard): { text: string; tone: string } {
  const r = c.result;
  if (r.kind === "rated") return { text: r.rating, tone: TONE[r.rating] };
  if (r.kind === "too-new") return { text: "Too new", tone: NEUTRAL };
  if (r.kind === "few-peers") return { text: "Not enough peers", tone: NEUTRAL };
  return { text: "Data not available", tone: NEUTRAL };
}

export function FundsView({
  cards,
  filter,
  filterHref,
  switchTax,
  unavailable,
}: {
  cards: FundCard[];
  filter: Rating | "All";
  filterHref: (f: Rating | "All") => string;
  /** Tax change today if the whole holding were sold, by asset id. */
  switchTax: Map<string, number>;
  unavailable: boolean;
}) {
  if (unavailable) {
    return (
      <SectionCard>
        <p className="text-sm text-muted">
          Fund ratings need a database table that has not been created yet. Run <code>scripts/p1-funds.sql</code> and come back.
        </p>
      </SectionCard>
    );
  }
  if (cards.length === 0) {
    return (
      <SectionCard>
        <p className="text-sm text-muted">You do not hold any mutual funds with an ISIN, so there is nothing to rate. Add the ISIN to a fund on its holding page.</p>
      </SectionCard>
    );
  }

  const count = (r: Rating) => cards.filter((c) => c.result.kind === "rated" && c.result.rating === r).length;
  const noData = cards.filter((c) => c.result.kind === "no-data").length;
  const shown = filter === "All" ? cards : cards.filter((c) => c.result.kind === "rated" && c.result.rating === filter);

  return (
    <div className="space-y-4">
      <section className="card">
        <InfoHead
          heading={<p className="t-label">Your mutual funds, rated against their category</p>}
          info="Each fund's 3-year return is ranked among the Direct Growth funds in the same AMFI category: the top quarter is Excellent, then Good, then Average, and the bottom quarter is Poor. A fund under 3 years old is ranked on 1 year, and under 1 year shows Too new. A category with fewer than 8 funds shows Not enough peers. This is about the fund, not your timing. Past returns do not guarantee future returns."
        />
        <p className="t-hero mt-1">
          {cards.length} {cards.length === 1 ? "fund" : "funds"}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {RATINGS.map((r) => (
            <span key={r} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[r]}`}>
              {count(r)} {r}
            </span>
          ))}
        </div>
        {noData > 0 && (
          <div className="mt-4 border-t border-line pt-4">
            <p className="t-caption mb-2">
              {noData} {noData === 1 ? "fund has" : "funds have"} no fund data yet. Updating fetches about a minute of history at a time and the daily update finishes the rest.
            </p>
            <RefreshFundsButton />
          </div>
        )}
      </section>

      <SegmentLinks
        label="Rating"
        className="mb-1"
        items={(["All", ...RATINGS] as const).map((f) => ({ href: filterHref(f), label: f === "All" ? "All" : `${f} · ${count(f)}`, active: f === filter }))}
      />

      {shown.length === 0 && <p className="t-caption">No funds with this rating.</p>}
      {shown.map((c) => {
        const l = label(c);
        const tax = switchTax.get(c.assetId);
        return (
          <section key={c.assetId} className="card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="t-title [overflow-wrap:anywhere]">{c.name}</h3>
                <p className="t-caption">
                  {c.category ?? "Category not known yet"} · {c.plan === "Unknown" ? "plan not known" : `${c.plan} plan`}
                  {c.value !== null && (
                    <>
                      {" · "}
                      <Amount>{formatINRWhole(c.value)}</Amount>
                    </>
                  )}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${l.tone}`}>{l.text}</span>
            </div>

            {c.category && (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { k: "1 year", v: c.r1 },
                    { k: "3 years", v: c.r3 },
                    { k: "5 years", v: c.r5 },
                  ].map((x) => (
                    <div key={x.k} className="rounded-xl border border-line p-3">
                      <div className="kpi-label">{x.k}</div>
                      <div className={`t-body-strong num mt-1 ${x.v === null ? "text-muted" : gainClass(x.v)}`}>{pct(x.v)}</div>
                      {x.k === "3 years" && c.median3 !== null && c.r3 !== null && (
                        <div className="t-caption num mt-0.5">
                          {c.r3 - c.median3 >= 0 ? "+" : ""}
                          {(c.r3 - c.median3).toFixed(1)} vs median {c.median3.toFixed(1)}%
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <p className="t-caption mt-2">
                  {c.result.kind === "rated" && `${c.result.basis === "3Y" ? "3-year" : "1-year"} rank ${c.result.rank} of ${c.result.of} · `}
                  {c.result.kind === "few-peers" && `Only ${c.result.peers} funds in this category · `}
                  {c.asOf && `fund data as of ${formatDate(c.asOf)}`}
                  {c.plan === "Regular" && " · Regular plan, compared with the category's Direct funds"}
                </p>
              </>
            )}

            {c.peers.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-primary outline-none focus-visible:underline">See peer funds</summary>
                <ul className="mt-2 divide-y divide-line">
                  {c.peers.map((p) => (
                    <li key={p.code} className="flex items-start justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="t-body-strong block [overflow-wrap:anywhere]">{p.name}</span>
                        <span className="t-caption num block">
                          1Y {pct(p.r1)} · 3Y {pct(p.r3)} · 5Y {pct(p.r5)}
                        </span>
                      </span>
                      {tax !== undefined && (
                        <span className="shrink-0 text-right">
                          <span className="t-caption block">Tax to switch</span>
                          <span className="t-body-strong num block">
                            <Amount>{formatINRWhole(tax)}</Amount>
                          </span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="t-caption mt-2">
                  Same category, Direct Growth, a 3-year return above your fund and at least 3 years of history, leaving out funds you already hold. Not a ranking of the
                  best funds and not a recommendation. Past returns do not guarantee future returns. Selling resets your cost, so check the tax with a professional.
                </p>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}
