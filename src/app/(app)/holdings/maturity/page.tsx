import { ArrowLeft, CalendarCheck } from "lucide-react";
import Link from "next/link";
import { Amount } from "@/components/Amount";
import { EmptyState, PageHeader, SectionCard } from "@/components/ui";
import { daysBetween, todayIso } from "@/domain/dates";
import { ASSET_RULES } from "@/domain/taxRules";
import { requireUser } from "@/features/auth/session";
import { loadPortfolio } from "@/features/portfolio/data";
import { MATURING } from "@/features/sales/maturity";
import { formatDate, formatINRWhole } from "@/lib/format";

export const metadata = { title: "Record maturity" };

export default async function PickMaturityPage() {
  const user = await requireUser();
  const pf = await loadPortfolio(user.id);
  const today = todayIso();
  const rows = pf.holdings
    .filter((h) => MATURING.includes(h.type))
    .map((h) => {
      const due = typeof h.details.maturity === "string" ? h.details.maturity : null;
      return { h, due, days: due ? daysBetween(today, due) : null };
    })
    .sort((a, b) => (a.due ?? "9999") .localeCompare(b.due ?? "9999") || a.h.name.localeCompare(b.h.name));

  return (
    <div>
      <Link href="/holdings" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft size={15} />
        Holdings
      </Link>
      <PageHeader title="Record maturity" description="Choose the deposit or bond that was paid out. Soonest due first." />
      <SectionCard flush>
        {rows.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="No deposits or bonds held" text="Add an FD, RD or bond first, then record its maturity here." />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map(({ h, due, days }) => (
              <li key={h.id}>
                <Link href={`/holdings/maturity/${h.id}`} className="flex items-center justify-between gap-3 px-4 py-3 outline-none hover:bg-surface2 focus-visible:bg-surface2 sm:px-5">
                  <span className="min-w-0">
                    <span className="t-body-strong block truncate">{h.name}</span>
                    <span className="t-caption block">
                      {ASSET_RULES[h.type].label}
                      {due ? ` · due ${formatDate(due)}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="t-body-strong num block">
                      <Amount>{formatINRWhole(h.cost)}</Amount>
                    </span>
                    {days !== null && (
                      <span className={days <= 0 ? "badge-warn" : "t-caption block"}>
                        {days <= 0 ? "due" : `in ${days} day${days === 1 ? "" : "s"}`}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
