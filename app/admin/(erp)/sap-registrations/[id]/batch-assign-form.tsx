"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { FormMessage, SelectField } from "@/components/erp/fields";
import { useActionForm } from "@/components/erp/use-action-form";
import type { ActionState } from "@/lib/erp/form";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

type Choice = { id: number; name: string; status: string; capacity: number; filled: number };

/** Which batch this applicant has a seat in, if any. */
export function BatchAssignForm({
  action,
  batchId,
  choices,
}: {
  action: Action;
  batchId: number | null;
  choices: Choice[];
}) {
  const { state, pending, formProps, errorFor } = useActionForm(action);

  return (
    <form {...formProps} className="erp-card space-y-4 p-5 print:hidden">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-text">Batch</h2>
        {batchId && (
          <Link href={`/admin/sap-batches/${batchId}`} className="erp-link text-xs">
            Open batch
          </Link>
        )}
      </div>
      {choices.length === 0 ? (
        <p className="text-sm text-text-muted">
          No open batches.{" "}
          <Link href="/admin/sap-batches/new" className="erp-link">
            Create one
          </Link>{" "}
          to give this student a seat.
        </p>
      ) : (
        <>
          <SelectField label="Seat in" name="batch" defaultValue={batchId ?? ""} error={errorFor("batch")}>
            <option value="">No batch</option>
            {choices.map((choice) => {
              const full = choice.filled >= choice.capacity && choice.id !== batchId;
              return (
                <option key={choice.id} value={choice.id} disabled={full}>
                  {choice.name} · {choice.filled}/{choice.capacity}
                  {full ? " · full" : choice.status !== "Open" && choice.status !== "Running" ? ` · ${choice.status}` : ""}
                </option>
              );
            })}
          </SelectField>
          <FormMessage state={state} />
          <button type="submit" className="erp-button-secondary w-full" disabled={pending}>
            <Check size={16} aria-hidden="true" />
            {pending ? "Saving…" : "Save batch"}
          </button>
        </>
      )}
    </form>
  );
}
