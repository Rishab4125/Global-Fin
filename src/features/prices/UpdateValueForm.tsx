"use client";

import { Field, FormError, FormNotice } from "@/components/fields";
import { useServerForm } from "@/components/useServerForm";
import { setManualValueAction } from "./valueActions";

/** For a holding with no market price: what is it worth today? The latest entry is the value used everywhere. */
export function UpdateValueForm({ assetId, today, current }: { assetId: string; today: string; current: number | null }) {
  const { formRef, state, pending, onSubmit } = useServerForm(setManualValueAction, true);
  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4 border-t border-line p-5">
      <input type="hidden" name="assetId" value={assetId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Worth today (₹)" hint={current === null ? "Enter your own estimate" : undefined}>
          <input name="value" inputMode="decimal" required defaultValue={current ?? ""} className="input" />
        </Field>
        <Field label="As of">
          <input name="asOf" type="date" required defaultValue={today} max={today} className="input" />
        </Field>
      </div>
      <FormError message={state.error} />
      <FormNotice message={state.ok ? "Value saved." : undefined} />
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save value"}
      </button>
    </form>
  );
}
