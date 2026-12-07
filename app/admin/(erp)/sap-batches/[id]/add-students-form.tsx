"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { FormMessage } from "@/components/erp/fields";
import { useActionForm } from "@/components/erp/use-action-form";
import type { ActionState } from "@/lib/erp/form";
import type { BatchStudent } from "@/lib/erp/data/sap-batches";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Unplaced applicants who suit the batch, each with a tick box. The count
 * ticked is checked against the seats left here for a quick hint; the server
 * checks it again under a lock.
 */
export function AddStudentsForm({
  action,
  candidates,
  seatsLeft,
  truncated,
}: {
  action: Action;
  candidates: BatchStudent[];
  seatsLeft: number;
  truncated: boolean;
}) {
  const { state, pending, formProps } = useActionForm(action, { resetOnSuccess: true });
  const [ticked, setTicked] = useState(0);
  const over = ticked > seatsLeft;

  return (
    <form
      {...formProps}
      onChange={(event) => setTicked(new FormData(event.currentTarget).getAll("applicant").length)}
      onReset={() => setTicked(0)}
      className="erp-card overflow-hidden"
    >
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-text">Add students</h2>
        <p className="mt-0.5 text-xs text-text-muted">
          Registrants in no batch whose programme fits. Enrolled and interested first.
        </p>
      </div>

      {candidates.length === 0 ? (
        <p className="px-4 py-6 text-sm text-text-muted">
          Nobody is waiting. Everyone who fits this batch is already placed, or marked Not Interested.
        </p>
      ) : (
        <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto">
          {candidates.map((student) => (
            <li key={student.id}>
              <label className="flex cursor-pointer items-start gap-3 px-4 py-2.5 hover:bg-surface-2">
                <input
                  type="checkbox"
                  name="applicant"
                  value={student.id}
                  className="mt-1 size-4 shrink-0 accent-[var(--ember)]"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-text">{student.fullName}</span>
                  <span className="block truncate text-xs text-text-muted">
                    {student.enrollmentStatus} · {student.courseSelection}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {candidates.length > 0 && (
        <div className="grid gap-3 border-t border-border px-4 py-3">
          {truncated && (
            <p className="text-xs text-text-muted">Showing the first {candidates.length}. Add these, then reload for more.</p>
          )}
          <FormMessage state={state} />
          <p className={`text-xs ${over ? "font-semibold text-danger" : "text-text-muted"}`}>
            {ticked} ticked · {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} left
            {over && " (too many for the seats left)"}
          </p>
          <button type="submit" className="erp-button w-full" disabled={pending || ticked === 0 || over}>
            <UserPlus size={16} aria-hidden="true" />
            {pending ? "Adding…" : ticked > 1 ? `Add ${ticked} students` : "Add to batch"}
          </button>
        </div>
      )}
    </form>
  );
}
