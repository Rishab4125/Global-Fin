import { ArrowLeft, PencilLine } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageHeader, SectionCard } from "@/components/ui";
import { daysBetween, todayIso } from "@/domain/dates";
import { ASSET_RULES } from "@/domain/taxRules";
import { requireUser } from "@/features/auth/session";
import { STALE_MANUAL_DAYS } from "@/features/holdings/badges";
import { loadPortfolio } from "@/features/portfolio/data";
import { loadValuations } from "@/features/prices/load";
import { ValueRow } from "@/features/prices/ValueRow";
import { formatINRWhole } from "@/lib/format";

export const metadata = { title: "Update values" };

/**
 * Holdings with no market price (an FD, gold, property, PPF, or a share whose price was not found) are worth what the
 * user says they are. This lists them, the ones with no value first and then the oldest estimates, so they can be
 * brought up to date in one place.
 */
export default async function UpdateValuesPage() {
  const user = await requireUser();
  const pf = await loadPortfolio(user.id);
  const today = todayIso();
  const valuations = await loadValuations(user.id, pf.assets);

  const rows = pf.holdings
    .map((h) => ({ h, v: valuations.get(h.id) }))
    .filter(({ v }) => !v || v.kind === "manual")
    .map(({ h, v }) => {
      const age = v ? daysBetween(v.asOf, today) : null;
      return {
        id: h.id,
        name: h.name,
        category: ASSET_RULES[h.type].category,
        current: v?.kind === "manual" ? formatINRWhole(v.value) : null,
        age,
        stale: age !== null && age > STALE_MANUAL_DAYS,
      };
    })
    .sort((a, b) => (a.age === null ? -1 : b.age === null ? 1 : b.age - a.age) || a.name.localeCompare(b.name));

  return (
    <div>
      <Link href="/holdings" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft size={15} />
        Holdings
      </Link>
      <PageHeader
        title="Update values"
        description="For holdings with no market price. Each value is kept with its date, so your history stays right."
      />
      <SectionCard flush>
        {rows.length === 0 ? (
          <EmptyState icon={PencilLine} title="Every holding has a market price" text="Nothing needs a value from you right now." />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <ValueRow key={r.id} assetId={r.id} name={r.name} category={r.category} current={r.current} age={r.age} stale={r.stale} today={today} />
            ))}
          </ul>
        )}
      </SectionCard>
      <p className="t-caption mt-3">A value older than {STALE_MANUAL_DAYS} days is marked old, and counts less reliably in your total and tax figures.</p>
    </div>
  );
}
