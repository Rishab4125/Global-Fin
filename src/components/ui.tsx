import type { LucideIcon } from "lucide-react";
import { InfoHead } from "./InfoHead";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}

export function Kpi({
  label,
  value,
  hint,
  info,
  tone = "default",
  icon: Icon,
}: {
  label: string;
  /** Text, or an <Amount> so the eye icon can hide it. */
  value: React.ReactNode;
  hint?: React.ReactNode;
  /** A longer explanation kept behind an (i) button next to the label. */
  info?: React.ReactNode;
  tone?: "default" | "gain" | "loss";
  icon?: LucideIcon;
}) {
  const color = tone === "gain" ? "text-gain" : tone === "loss" ? "text-loss" : "text-ink";
  return (
    <div className="card !p-4 sm:!p-5">
      <div className="flex items-center justify-between">
        {info ? <InfoHead heading={<span className="kpi-label">{label}</span>} info={info} /> : <span className="kpi-label">{label}</span>}
        {Icon && (
          <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary">
            <Icon size={16} />
          </span>
        )}
      </div>
      <div className={`t-kpi num mt-2 ${color}`}>{value}</div>
      {hint && <div className="t-caption mt-2">{hint}</div>}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  info,
  children,
  flush,
  action,
}: {
  title?: string;
  description?: string;
  /** An explanation kept behind an (i) button next to the title, instead of always showing under it. */
  info?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
  /** Shown at the right of the title, e.g. a subtotal. */
  action?: React.ReactNode;
}) {
  return (
    <section className="card !p-0 overflow-hidden">
      {title && (
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          {info ? (
            <InfoHead heading={<h2 className="text-base font-semibold">{title}</h2>} info={info} />
          ) : (
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{title}</h2>
              {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
            </div>
          )}
          {action}
        </div>
      )}
      <div className={flush ? "overflow-x-auto" : "p-5"}>{children}</div>
    </section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-primary-soft text-primary">
        <Icon size={20} />
      </span>
      <p className="mt-3 font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
