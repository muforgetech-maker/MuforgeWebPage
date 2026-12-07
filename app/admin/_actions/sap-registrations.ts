"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/erp/auth";
import {
  deleteSapApplicant,
  getSapApplicant,
  updateSapApplicant,
} from "@/lib/erp/data/sap-registrations";
import { errorState, FormReader, successState, type ActionState } from "@/lib/erp/form";
import { enrollmentStatuses } from "@/lib/sap/registration";

/** Saves an applicant's follow-up status and the team's internal notes. */
export async function saveSapFollowUp(
  applicantId: number,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireRole("admin", "sap_trainer");
  const form = new FormReader(formData);
  const status = form.oneOf("status", enrollmentStatuses, { label: "A status" });
  const notes = form.text("notes", { label: "Notes", max: 5000 });
  if (!form.ok) return errorState("Please fix the highlighted fields.", form.errors);

  if (!(await getSapApplicant(applicantId))) return errorState("This registration no longer exists.");
  await updateSapApplicant(admin.id, applicantId, { status, notes });

  revalidatePath("/admin/sap-registrations", "layout");
  return successState("Saved.");
}

export async function removeSapApplicant(applicantId: number): Promise<ActionState> {
  const admin = await requireRole("admin");
  if (!(await deleteSapApplicant(admin.id, applicantId))) {
    return errorState("This registration no longer exists.");
  }
  revalidatePath("/admin/sap-registrations", "layout");
  redirect("/admin/sap-registrations");
}
