"use client";

import { Check, RefreshCw, TrendingUp } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { refreshPricesAction } from "./actions";

/**
 * Header button that pulls the latest end-of-day prices now (the daily job does it on its own). Styled like the
 * other header buttons: icon only on a phone. A failure shows in a small note under the button, not beside it.
 */
export function RefreshPricesButton() {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 3000);
    return () => clearTimeout(id);
  }, [done]);

  const label = pending ? "Updating…" : done ? "Prices updated" : "Refresh prices";

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        disabled={pending}
        aria-label="Refresh prices"
        title="Refresh prices"
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await refreshPricesAction();
            if (r.error) setError(r.error);
            else setDone(true);
          })
        }
        className="btn-ghost shrink-0 max-sm:!w-10 max-sm:!min-w-10 max-sm:!px-0"
      >
        {pending ? <RefreshCw size={16} className="animate-spin" /> : done ? <Check size={16} /> : <TrendingUp size={16} />}
        <span className="hidden sm:inline">{label}</span>
      </button>
      {error && (
        <span
          role="alert"
          className="t-caption absolute top-full right-0 z-30 mt-1.5 w-64 rounded-lg border border-line bg-surface p-3 text-loss shadow-lg"
        >
          {error}{" "}
          <button type="button" onClick={() => setError(null)} className="font-medium text-primary underline">
            Dismiss
          </button>
        </span>
      )}
    </span>
  );
}
