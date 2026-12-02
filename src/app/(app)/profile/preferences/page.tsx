import Link from "next/link";
import { PageHeader, SectionCard } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireUser } from "@/features/auth/session";
import { loadRiskProfile } from "@/features/analyser/riskLoad";
import { MAX_SCORE } from "@/features/analyser/riskProfile";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Preferences" };

export default async function PreferencesPage() {
  const user = await requireUser();
  const risk = await loadRiskProfile(user.id);
  const saved = risk.kind === "saved" ? risk.saved : null;

  return (
    <div>
      <PageHeader title="Preferences" description="How the app looks and shows your numbers." />
      <div className="space-y-5">
        <SectionCard title="Theme" description="Starts from your device setting until you pick one.">
          <div className="max-w-xs">
            <ThemeToggle variant="segmented" />
          </div>
        </SectionCard>
        {risk.kind !== "unavailable" && (
          <SectionCard title="Risk profile" description="Sets the reference mix your investments are compared with in the Analyser. It is not advice.">
            <p className="text-sm">
              {saved ? (
                <>
                  <strong>{saved.profile}</strong>
                  <span className="text-muted">
                    {saved.method === "skipped" ? " (default, questions skipped)" : saved.score !== null ? ` (score ${saved.score} of ${MAX_SCORE})` : ""} · set on{" "}
                    {formatDate(saved.takenOn)}
                  </span>
                </>
              ) : (
                <span className="text-muted">Not set yet. Balanced is used.</span>
              )}
            </p>
            <p className="t-caption mt-2">
              Invests in: {saved && saved.buckets.length < 4 ? saved.buckets.join(", ").toLowerCase() : "stocks and funds, debt, gold and crypto (all)"}
            </p>
            <Link href="/analyser/risk-profile" className="btn-ghost mt-3 inline-flex">
              {saved?.method === "questionnaire" ? "Retake" : "Answer the questions"}
            </Link>
          </SectionCard>
        )}
        <SectionCard title="Mix shows" description="Your mix on the dashboard is by what you paid (cost). A by-value view arrives once prices are added.">
          <p className="text-sm text-muted">Cost</p>
        </SectionCard>
        <SectionCard title="Number format" description="Amounts use Indian grouping (₹12,34,567). Headlines are whole rupees; tables show paise.">
          <p className="text-sm text-muted">Indian (lakh and crore)</p>
        </SectionCard>
      </div>
    </div>
  );
}
