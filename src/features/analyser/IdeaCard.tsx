import { BellOff, Check, ChartLine, Clock, Layers, Scale, ShieldCheck, TrendingDown, X, type LucideIcon } from "lucide-react";
import { InfoHead } from "@/components/InfoHead";
import { Amount } from "@/components/Amount";
import { formatDate, formatINRWhole } from "@/lib/format";
import { setIdeaStatusAction } from "./actions";
import type { Idea, IdeaKind } from "./ideas";
import type { IdeaStatus } from "./status";

const ICON: Record<IdeaKind, { icon: LucideIcon; badge: string; label: string }> = {
  harvest: { icon: ShieldCheck, badge: "badge-gain", label: "Tax" },
  wait: { icon: Clock, badge: "badge-warn", label: "Tax" },
  loss: { icon: TrendingDown, badge: "badge-gain", label: "Tax" },
  fund: { icon: ChartLine, badge: "badge-warn", label: "Fund" },
  mix: { icon: Scale, badge: "badge-warn", label: "Mix" },
  spread: { icon: Layers, badge: "badge-warn", label: "Spread" },
};

const STATUS_TEXT: Record<IdeaStatus, string> = { done: "Marked done", snoozed: "Snoozed", dismissed: "Dismissed" };

/** One idea: what to consider, what it could save, why, and the working. Buttons need no JavaScript. */
export function IdeaCard({ idea, hidden }: { idea: Idea; hidden?: { status: IdeaStatus; snoozedUntil: string | null } }) {
  const k = ICON[idea.kind];
  const Icon = k.icon;
  return (
    <article className={`card min-w-0 ${hidden ? "opacity-70" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <span className={k.badge}>{k.label}</span>
          <InfoHead heading={<h3 className="t-title mt-1 [overflow-wrap:anywhere]">{idea.title}</h3>} info={idea.why} />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-surface2 px-3 py-2.5">
        {idea.signal ? (
          <>
            <span className="t-label">Signal</span>
            <span className="t-body-strong num">{idea.signal}</span>
          </>
        ) : (
          <>
            <span className="t-label">Estimated saving</span>
            <span className="t-kpi num text-gain">
              <Amount>{formatINRWhole(idea.impact)}</Amount> <span className="t-caption">{idea.impactNote}</span>
            </span>
          </>
        )}
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium text-primary outline-none focus-visible:underline">See the working</summary>
        <dl className="mt-2 divide-y divide-line">
          {idea.details.map((d) => (
            <div key={d.label} className="flex justify-between gap-4 py-2 text-sm">
              <dt className="min-w-0 text-muted [overflow-wrap:anywhere]">{d.label}</dt>
              <dd className="num shrink-0 text-right font-medium [overflow-wrap:anywhere]">
                {d.amount !== undefined ? <Amount>{formatINRWhole(d.amount)}</Amount> : <span className="whitespace-normal">{d.text}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </details>

      <form action={setIdeaStatusAction} className="mt-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="key" value={idea.key} />
        {hidden ? (
          <>
            <span className="t-caption">
              {STATUS_TEXT[hidden.status]}
              {hidden.status === "snoozed" && hidden.snoozedUntil ? ` until ${formatDate(hidden.snoozedUntil)}` : ""}
            </span>
            <button name="status" value="restore" className="btn-ghost !h-8 !px-3">
              Show again
            </button>
          </>
        ) : (
          <>
            <button name="status" value="done" className="btn-ghost !h-8 !px-3">
              <Check size={14} /> Done
            </button>
            <button name="status" value="snoozed" className="btn-ghost !h-8 !px-3">
              <BellOff size={14} /> Snooze 30 days
            </button>
            <button name="status" value="dismissed" className="btn-ghost !h-8 !px-3">
              <X size={14} /> Dismiss
            </button>
          </>
        )}
      </form>
    </article>
  );
}
