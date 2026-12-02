"use client";

import { useState } from "react";
import { Field, FormError } from "@/components/fields";
import { useServerForm } from "@/components/useServerForm";
import type { AssetTypeId } from "@/domain/taxRules";
import { formatINR, gainClass } from "@/lib/format";
import { recordSaleAction } from "./actions";
import { maturityPrice } from "./maturity";

/**
 * Closing a deposit or bond at the end of its term. It records the ordinary closing sale of everything held, at the
 * amount that came back, so the interest shows up as income taxed at the slab rate like any other gain.
 */
export function MaturityForm({
  assetId,
  type,
  qty,
  invested,
  today,
  dueDate,
}: {
  assetId: string;
  type: AssetTypeId;
  qty: number;
  invested: number;
  today: string;
  dueDate: string | null;
}) {
  const { formRef, state, pending, onSubmit } = useServerForm(recordSaleAction);
  const [amount, setAmount] = useState("");
  const received = Number(amount);
  const valid = amount.trim() !== "" && Number.isFinite(received) && received >= 0;
  const interest = valid ? received - invested : null;
  // The sale form stores a price per unit. One unit (an FD) makes it the amount itself.
  const price = valid ? maturityPrice(received, qty, type) : 0;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="card space-y-5">
      <input type="hidden" name="assetId" value={assetId} />
      <input type="hidden" name="qty" value={String(qty)} />
      <input type="hidden" name="price" value={String(price)} />
      <input type="hidden" name="fees" value="0" />
      <input type="hidden" name="applyTax" value="yes" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Paid out on" hint={dueDate ? `Due date was ${dueDate}` : undefined}>
          <input
            name="sellDate"
            type="date"
            required
            defaultValue={dueDate && dueDate <= today ? dueDate : today}
            max={today}
            className="input"
          />
        </Field>
        <Field label="Amount received (₹)" hint="The full amount that came to you: money invested plus interest">
          <input
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input"
            aria-label="Amount received in rupees"
          />
        </Field>
      </div>

      {interest !== null && (
        <div className="rounded-xl border border-primary/20 bg-primary-soft p-4 text-sm">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="kpi-label">Invested</div>
              <div className="num text-lg font-semibold">{formatINR(invested)}</div>
            </div>
            <div>
              <div className="kpi-label">{interest >= 0 ? "Interest earned" : "Shortfall"}</div>
              <div className={`num text-lg font-semibold ${gainClass(interest)}`}>{formatINR(interest)}</div>
            </div>
          </div>
          <p className="mt-3 border-t border-primary/15 pt-3 text-xs text-muted">
            Interest is taxed at your slab rate. It shows up in the Analyser&apos;s Tax view as income for the year you receive it.
          </p>
        </div>
      )}

      <FormError message={state.error} />
      <button className="btn-primary" disabled={pending || !valid}>
        {pending ? "Saving…" : "Record maturity"}
      </button>
    </form>
  );
}
