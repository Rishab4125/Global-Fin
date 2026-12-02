"use client";

import Link from "next/link";
import { Amount } from "@/components/Amount";
import { FormError } from "@/components/fields";
import { useServerForm } from "@/components/useServerForm";
import { setManualValueAction } from "./valueActions";

/** One holding with no market price: what it was last said to be worth, and a quick way to update it. */
export function ValueRow({
  assetId,
  name,
  category,
  current,
  age,
  stale,
  today,
}: {
  assetId: string;
  name: string;
  category: string;
  /** Last value as text, or null when none has been entered. */
  current: string | null;
  age: number | null;
  stale: boolean;
  today: string;
}) {
  const { formRef, state, pending, onSubmit } = useServerForm(setManualValueAction, true);
  return (
    <li className="min-w-0 px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/holdings/${assetId}`} className="t-body-strong block truncate hover:text-primary">
            {name}
          </Link>
          <span className="t-caption block">{category}</span>
        </div>
        <div className="shrink-0 text-right">
          {current ? (
            <>
              <span className="t-body-strong num block">
                <Amount>{current}</Amount>
              </span>
              <span className={`t-caption block ${stale ? "text-accent-strong" : ""}`}>
                {age === null ? "" : age === 0 ? "today" : `${age} day${age === 1 ? "" : "s"} ago`}
                {stale ? " · old" : ""}
              </span>
            </>
          ) : (
            <span className="badge-warn">No value yet</span>
          )}
        </div>
      </div>
      <form ref={formRef} onSubmit={onSubmit} className="mt-3 flex flex-wrap items-end gap-2">
        <input type="hidden" name="assetId" value={assetId} />
        <label className="min-w-0 flex-1 basis-32">
          <span className="t-caption mb-1 block">Worth now (₹)</span>
          <input name="value" inputMode="decimal" required className="input !h-9" aria-label={`Value of ${name} in rupees`} />
        </label>
        <label className="basis-36">
          <span className="t-caption mb-1 block">As of</span>
          <input name="asOf" type="date" required defaultValue={today} max={today} className="input !h-9" aria-label={`Date of the value of ${name}`} />
        </label>
        <button className="btn-primary !h-9" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
      <FormError message={state.error} />
      {state.ok && (
        <p role="status" className="t-caption mt-1 text-gain">
          Saved.
        </p>
      )}
    </li>
  );
}
