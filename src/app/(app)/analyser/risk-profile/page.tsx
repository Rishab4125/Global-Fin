import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { FormError } from "@/components/fields";
import { PageHeader, SectionCard } from "@/components/ui";
import { requireUser } from "@/features/auth/session";
import { BUCKETS, BUCKET_LABELS, TARGETS } from "@/features/analyser/allocation";
import { QUESTIONS, MAX_SCORE } from "@/features/analyser/riskProfile";
import { saveBucketsAction, saveRiskProfileAction, skipRiskProfileAction } from "@/features/analyser/riskActions";
import { loadRiskProfile } from "@/features/analyser/riskLoad";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Risk profile" };

type Query = { done?: string; error?: string; first?: string; saved?: string };

export default async function RiskProfilePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const user = await requireUser();
  const state = await loadRiskProfile(user.id);

  if (query.done && state.kind === "saved") {
    const { profile, score } = state.saved;
    return (
      <div>
        <PageHeader title="Your risk profile" description="A way to compare your mix with a reference. It is not an assessment of what is suitable for you." />
        <SectionCard>
          <div className="t-label">Result</div>
          <div className="t-hero mt-1">{profile}</div>
          {score !== null && (
            <p className="t-caption mt-1">
              Score {score} of {MAX_SCORE}. Up to 10 is Conservative, 11 to 15 Balanced, 16 and above Aggressive.
            </p>
          )}
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {BUCKETS.map((b) => (
              <li key={b} className="rounded-xl border border-line bg-surface2 p-3">
                <div className="kpi-label">{b}</div>
                <div className="num text-lg font-semibold">{TARGETS[profile][b]}%</div>
              </li>
            ))}
          </ul>
          <p className="t-caption mt-3">This is the reference mix your investments are compared with in the Analyser.</p>
          <Link href="/analyser" className="btn-primary mt-5 inline-flex">
            See my mix
          </Link>
        </SectionCard>
      </div>
    );
  }

  const saved = state.kind === "saved" ? state.saved : null;
  return (
    <div>
      <Link href={saved ? "/profile/preferences" : "/analyser"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft size={15} />
        {saved ? "Preferences" : "Analyser"}
      </Link>
      <PageHeader
        title="Your risk profile"
        description="Five quick questions, about a minute. The answer sets the reference mix your investments are compared with. It is not advice."
      />

      {state.kind === "unavailable" ? (
        <SectionCard>
          <p className="text-sm text-muted">
            The risk profile cannot be saved yet because its database table has not been created. Run <code>scripts/p1-risk.sql</code> and come back.
          </p>
        </SectionCard>
      ) : (
        <>
          {query.error && (
            <div className="mb-4">
              <FormError
                message={
                  query.error === "1"
                    ? "Please answer all five questions."
                    : query.error === "3"
                      ? "Tick at least one kind of investment."
                      : "Could not save. Please try again. If this keeps happening, the database scripts may not have been run."
                }
              />
            </div>
          )}
          {saved && (
            <p className="t-caption mb-4">
              Current: <strong>{saved.profile}</strong>
              {saved.method === "skipped" ? " (default, questions skipped)" : saved.score !== null ? ` (score ${saved.score} of ${MAX_SCORE})` : ""}, set on{" "}
              {formatDate(saved.takenOn)}.
            </p>
          )}
          {!saved && (
            <form action={skipRiskProfileAction} className="mb-4">
              <button className="btn-ghost">Skip for now (use Balanced)</button>
            </form>
          )}
          {query.saved && (
            <p role="status" className="mb-4 rounded-lg border border-gain/25 bg-gain/10 px-3 py-2.5 text-sm text-gain">
              Saved. Your reference mix now covers only what you ticked.
            </p>
          )}
          <SectionCard
            title="Where do you invest?"
            info="Tick the kinds of investment you use. The reference mix in the Analyser is then worked out over just these, so a mix of stocks, gold and debt adds up to 100% without crypto."
          >
            <form action={saveBucketsAction}>
              <div className="grid gap-2 sm:grid-cols-2">
                {BUCKETS.map((b) => (
                  <label
                    key={b}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
                  >
                    <input type="checkbox" name="bucket" value={b} defaultChecked={(saved?.buckets ?? BUCKETS).includes(b)} className="accent-primary" />
                    {BUCKET_LABELS[b]}
                  </label>
                ))}
              </div>
              <button className="btn-ghost mt-3">Save</button>
            </form>
          </SectionCard>
          <form action={saveRiskProfileAction} className="mt-4 space-y-4">
            {QUESTIONS.map((q, i) => (
              <SectionCard key={q.id}>
                <fieldset>
                  <legend className="t-body-strong mb-3">
                    {i + 1}. {q.text}
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.answers.map((a, k) => (
                      <label key={a} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                        <input type="radio" name={q.id} value={k + 1} required className="accent-primary" />
                        {a}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </SectionCard>
            ))}
            <button className="btn-primary">See my profile</button>
          </form>
        </>
      )}
    </div>
  );
}
