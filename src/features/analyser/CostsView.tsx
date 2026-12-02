import Link from "next/link";
import { Amount } from "@/components/Amount";
import { ParamSelect } from "@/components/ParamSelect";
import { Kpi, SectionCard } from "@/components/ui";
import { formatDate, formatINRCompact, formatINRWhole, formatPercent } from "@/lib/format";
import type { CostsSummary, EarlySale } from "./costs";

const n = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

export function CostsView({
  costs,
  early,
  fys,
  fy,
  currentFy,
  regularFunds,
}: {
  costs: CostsSummary;
  early: { total: number; sales: EarlySale[] };
  fys: string[];
  fy: string;
  currentFy: string;
  regularFunds: { assetId: string; name: string }[];
}) {
  const missing = costs.trades - costs.recorded;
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
        <p className="t-label">Fees you have recorded, FY {costs.fy}</p>
        <p className="t-hero mt-1">
          <Amount>{formatINRWhole(costs.fees)}</Amount>
        </p>
        {costs.trades === 0 ? (
          <p className="t-caption mt-2">No purchases or sales in this year.</p>
        ) : (
          <p className="t-caption mt-2">
            {n(costs.recorded)} of {n(costs.trades)} trades have a fee recorded.
            {missing > 0.05 &&
              " Many imports do not include brokerage, STT or other charges, so what you really paid is higher than this. Add fees when you record a trade, or import a file that includes them."}
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Kpi label="Value traded" value={<Amount>{formatINRCompact(costs.turnover)}</Amount>} hint="buys plus sells" />
        <Kpi label="Trades" value={n(costs.trades)} />
        <Kpi
          label="Fees as share of value traded"
          value={costs.feePct === null ? "–" : formatPercent(costs.feePct)}
          hint={costs.feePct === null ? "Shown when most trades have a fee recorded" : undefined}
        />
      </div>

      <SectionCard title="By platform" description="Fees recorded, and how many trades they cover." flush>
        {costs.platforms.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Nothing traded in this year.</p>
        ) : (
          <ul className="divide-y divide-line">
            {costs.platforms.map((p) => (
              <li key={p.platform} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <span className="min-w-0">
                  <span className="t-body-strong block truncate">{p.platform}</span>
                  <span className="t-caption block">
                    {p.trades > 0 ? (
                      <>
                        {n(p.trades)} {p.trades === 1 ? "trade" : "trades"} · <Amount>{formatINRCompact(p.turnover)}</Amount> traded
                      </>
                    ) : (
                      "Typed on misc entries"
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {p.trades > 0 && p.recorded === 0 ? (
                    <span className="t-caption">Not recorded</span>
                  ) : (
                    <>
                      <span className="t-body-strong num block">
                        <Amount>{formatINRWhole(p.fees)}</Amount>
                      </span>
                      {p.trades > 0 && p.recorded < p.trades && (
                        <span className="t-caption block">
                          on {n(p.recorded)} of {n(p.trades)}
                        </span>
                      )}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="Tax paid for selling early"
        description="Extra tax on gains from sales made before the long-term date, compared with the same gain sold after it."
      >
        <p className="t-kpi num">
          <Amount>{formatINRWhole(early.total)}</Amount>
        </p>
        {early.sales.length === 0 ? (
          <p className="t-caption mt-2">No sale at a short-term gain in this year.</p>
        ) : (
          <>
            <ul className="mt-3 divide-y divide-line">
              {early.sales.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="t-body-strong block truncate">{s.label}</span>
                    <span className="t-caption block">
                      {formatDate(s.date)} · gain <Amount>{formatINRWhole(s.gain)}</Amount>
                    </span>
                  </span>
                  <span className="t-body-strong num shrink-0 text-loss">
                    <Amount>{formatINRWhole(s.extra)}</Amount>
                  </span>
                </li>
              ))}
            </ul>
            {early.sales.length > 5 && <p className="t-caption mt-2">and {early.sales.length - 5} more.</p>}
          </>
        )}
        <p className="t-caption mt-3">
          An estimate with cess. Where the gain would have been long-term equity, the tax-free yearly limit could make the real difference larger.
        </p>
      </SectionCard>

      {regularFunds.length > 0 && (
        <SectionCard title="Regular-plan funds" description="Regular plans cost more each year than Direct plans of the same fund.">
          <ul className="divide-y divide-line">
            {regularFunds.map((f) => (
              <li key={f.assetId} className="py-2.5">
                <Link href={`/holdings/${f.assetId}`} className="t-body-strong hover:text-primary">
                  {f.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="t-caption mt-3">How much the Direct plan would save needs each fund&apos;s expense ratio, which the app does not have yet.</p>
        </SectionCard>
      )}
    </div>
  );
}
