"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { saveBatch } from "@/app/admin/_actions/sap-batches";
import { FormMessage, FormSection, SelectField, TextAreaField, TextField } from "@/components/erp/fields";
import { useActionForm } from "@/components/erp/use-action-form";
import type { Batch } from "@/lib/erp/data/sap-batches";
import { batchCourses, batchModes, batchSlots, batchStatuses, MAX_BATCH_CAPACITY } from "@/lib/sap/batches";

function Options({ values }: { values: readonly string[] }) {
  return values.map((value) => (
    <option key={value} value={value}>
      {value}
    </option>
  ));
}

export function BatchForm({ batch }: { batch?: Batch }) {
  const { state, pending, formProps, errorFor } = useActionForm(saveBatch.bind(null, batch?.id ?? null));

  return (
    <form {...formProps} className="grid gap-5">
      <FormMessage state={state} />

      <FormSection title="Batch" description="One run of a course, with its own seats and timetable.">
        <TextField
          label="Batch name"
          name="name"
          defaultValue={batch?.name}
          error={errorFor("name")}
          placeholder="SAP FICO – Jan 2027 Evening"
          maxLength={120}
          autoComplete="off"
          wrapperClassName="sm:col-span-2"
        />
        <SelectField label="Programme" name="course" defaultValue={batch?.course} error={errorFor("course")}>
          <Options values={batchCourses} />
        </SelectField>
        <TextField
          label="Seats"
          name="capacity"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_BATCH_CAPACITY}
          defaultValue={batch?.capacity ?? 30}
          error={errorFor("capacity")}
          hint="Students beyond this can’t be added until you raise it."
        />
        <SelectField label="Mode" name="trainingMode" defaultValue={batch?.trainingMode} error={errorFor("trainingMode")}>
          <Options values={batchModes} />
        </SelectField>
        <SelectField label="Timing" name="timing" defaultValue={batch?.timing ?? "Evening"} error={errorFor("timing")}>
          <Options values={batchSlots} />
        </SelectField>
        <TextField
          label="Start date"
          name="startDate"
          type="date"
          defaultValue={batch?.startDate}
          error={errorFor("startDate")}
        />
        <TextField
          label="End date"
          name="endDate"
          type="date"
          defaultValue={batch?.endDate}
          error={errorFor("endDate")}
          hint="Optional."
        />
        <SelectField
          label="Status"
          name="status"
          defaultValue={batch?.status ?? "Open"}
          error={errorFor("status")}
          hint="Completed and cancelled batches keep their students but take no new ones."
        >
          <Options values={batchStatuses} />
        </SelectField>
        <TextAreaField
          label="Notes"
          name="notes"
          rows={3}
          maxLength={2000}
          defaultValue={batch?.notes}
          error={errorFor("notes")}
          hint="Classroom, meeting link, trainer, fees. Only the team sees these."
          wrapperClassName="sm:col-span-2"
        />
      </FormSection>

      <div className="flex items-center gap-3">
        <button type="submit" className="erp-button" disabled={pending}>
          <Check size={16} aria-hidden="true" />
          {pending ? "Saving…" : batch ? "Save batch" : "Create batch"}
        </button>
        <Link href={batch ? `/admin/sap-batches/${batch.id}` : "/admin/sap-batches"} className="erp-button-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
