"use client";

import { RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { refreshPricesAction } from "./actions";

/** Pulls the latest end-of-day prices now. The daily job does this on its own; this is for a first run or a catch-up. */
export function RefreshPricesButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await refreshPricesAction();
            setMsg(r.error ?? "Prices updated.");
          })
        }
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-primary outline-none hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60"
      >
        <RefreshCw size={14} className={pending ? "animate-spin" : ""} />
        {pending ? "Updating…" : "Refresh prices"}
      </button>
      {msg && (
        <span role="status" className="t-caption">
          {msg}
        </span>
      )}
    </span>
  );
}
