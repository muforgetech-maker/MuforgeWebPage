"use client";

import { Check, Printer } from "lucide-react";
import { FormMessage, SelectField, TextAreaField } from "@/components/erp/fields";
import { useActionForm } from "@/components/erp/use-action-form";
import type { ActionState } from "@/lib/erp/form";
import { enrollmentStatuses, type EnrollmentStatus } from "@/lib/sap/registration";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

/** Status and internal notes for one applicant. */
export function FollowUpForm({
  action,
  status,
  notes,
}: {
  action: Action;
  status: EnrollmentStatus;
  notes: string;
}) {
  const { state, pending, formProps, errorFor } = useActionForm(action);

  return (
    <form {...formProps} className="erp-card space-y-4 p-5 print:hidden">
      <h2 className="text-sm font-semibold text-text">Follow-up</h2>
      <SelectField label="Status" name="status" defaultValue={status} error={errorFor("status")}>
        {enrollmentStatuses.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </SelectField>
      <TextAreaField
        label="Internal notes"
        name="notes"
        rows={6}
        maxLength={5000}
        defaultValue={notes}
        error={errorFor("notes")}
        hint="Calls, counselling outcomes, fees discussed. Only the team sees these."
      />
      <FormMessage state={state} />
      <button type="submit" className="erp-button w-full" disabled={pending}>
        <Check size={16} aria-hidden="true" />
        {pending ? "Saving…" : "Save follow-up"}
      </button>
    </form>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="erp-button-secondary" onClick={() => window.print()}>
      <Printer size={16} aria-hidden="true" />
      Print / PDF
    </button>
  );
}
