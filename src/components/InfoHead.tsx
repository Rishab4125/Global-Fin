"use client";

import { Info } from "lucide-react";
import { useEffect, useId, useState } from "react";

/**
 * A heading with an (i) button after it. The explanation stays out of the way until the button is pressed
 * (press again, or Escape, to close). Works on touch, with no hover needed.
 */
export function InfoHead({ heading, info, className = "" }: { heading: React.ReactNode; info: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex items-center gap-1">
        {heading}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? "Hide explanation" : "Show explanation"}
          className={`-my-2 grid size-8 shrink-0 place-items-center rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-primary/40 ${
            open ? "text-primary" : "text-muted hover:text-ink"
          }`}
        >
          <Info size={15} />
        </button>
      </div>
      {open && (
        <div id={id} className="t-caption mt-1.5 text-sm text-muted">
          {info}
        </div>
      )}
    </div>
  );
}
