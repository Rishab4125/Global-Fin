import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { todayIso } from "@/domain/dates";
import { ASSET_RULES } from "@/domain/taxRules";
import { requireUser } from "@/features/auth/session";
import { loadPortfolio } from "@/features/portfolio/data";
import { MATURING } from "@/features/sales/maturity";
import { MaturityForm } from "@/features/sales/MaturityForm";
import { formatDate, formatQty } from "@/lib/format";

export const metadata = { title: "Record maturity" };

export default async function MaturityPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const user = await requireUser();
  const pf = await loadPortfolio(user.id);
  const holding = pf.holdings.find((h) => h.id === assetId);
  if (!holding || !MATURING.includes(holding.type)) notFound();
  const due = typeof holding.details.maturity === "string" ? holding.details.maturity : null;

  return (
    <div>
      <Link href="/holdings/maturity" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft size={15} />
        Record maturity
      </Link>
      <PageHeader
        title={holding.name}
        description={`${ASSET_RULES[holding.type].label} · ${formatQty(holding.qty, holding.type)} held${due ? ` · due ${formatDate(due)}` : ""}`}
      />
      <div className="mb-5 rounded-lg border border-line bg-surface2 px-4 py-3 text-sm text-muted">
        This closes the holding. It is recorded as a sale of everything you hold, at the amount you received, so the interest counts as income
        for the year it was paid.
      </div>
      <MaturityForm assetId={holding.id} type={holding.type} qty={holding.qty} invested={holding.cost} today={todayIso()} dueDate={due} />
    </div>
  );
}
