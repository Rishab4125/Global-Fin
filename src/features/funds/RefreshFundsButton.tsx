"use client";

import { RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { refreshFundsAction } from "./actions";

/** Pulls fund history now (the daily job also does it). Shows what happened, including "press again". */
export function RefreshFundsButton({ label = "Update fund data" }: { label?: string }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setNote(null);
            const r = await refreshFundsAction();
            setNote(r.error ? { text: r.error, ok: false } : { text: "Fund data is up to date.", ok: true });
          })
        }
        className="btn-ghost"
      >
        <RefreshCw size={16} className={pending ? "animate-spin" : ""} />
        {pending ? "Updating, this can take up to a minute…" : label}
      </button>
      {note && (
        <p role="status" className={`t-caption mt-2 ${note.ok ? "text-gain" : ""}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}
