"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/erp/auth";
import {
  assignToBatch,
  BatchError,
  createBatch,
  deleteBatch,
  getBatch,
  removeFromBatch,
  updateBatch,
  type BatchInput,
} from "@/lib/erp/data/sap-batches";
import { getSapApplicant } from "@/lib/erp/data/sap-registrations";
import { errorState, FormReader, parseId, successState, type ActionState } from "@/lib/erp/form";
import { isValidISODate } from "@/lib/erp/dates";
import {
  batchCourses,
  batchModes,
  batchSlots,
  batchStatuses,
  MAX_BATCH_CAPACITY,
} from "@/lib/sap/batches";

/*
 * Batches and seat assignment, for administrators and SAP teachers. Deleting
 * a batch is for administrators only.
 */

function revalidateSap() {
  revalidatePath("/admin/sap-batches", "layout");
  revalidatePath("/admin/sap-registrations", "layout");
}

function readBatch(formData: FormData) {
  const form = new FormReader(formData);
  const input: BatchInput = {
    name: form.text("name", { label: "Batch name", required: true, min: 2, max: 120 }),
    course: form.oneOf("course", batchCourses, { label: "A programme" }),
    trainingMode: form.oneOf("trainingMode", batchModes, { label: "A mode" }),
    timing: form.oneOf("timing", batchSlots, { label: "A timing" }),
    startDate: form.date("startDate", { label: "Start date" }),
    endDate: form.raw("endDate").trim(),
    capacity: form.integer("capacity", { label: "Seats", min: 1, max: MAX_BATCH_CAPACITY }),
    status: form.oneOf("status", batchStatuses, { label: "A status" }),
    notes: form.text("notes", { label: "Notes", max: 2000 }),
  };
  if (input.endDate && !isValidISODate(input.endDate)) {
    form.fail("endDate", "Enter a valid end date, or leave it blank.");
  } else if (input.endDate && input.startDate && input.endDate < input.startDate) {
    form.fail("endDate", "The end date can’t be before the start date.");
  }
  return { form, input };
}

export async function saveBatch(
  batchId: number | null,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireRole("admin", "sap_teacher");
  const { form, input } = readBatch(formData);
  if (!form.ok) return errorState("Please fix the highlighted fields.", form.errors);

  let id = batchId;
  try {
    if (id === null) id = await createBatch(admin.id, input);
    else await updateBatch(admin.id, id, input);
  } catch (error) {
    if (error instanceof BatchError) return errorState(error.message);
    throw error;
  }

  revalidateSap();
  redirect(`/admin/sap-batches/${id}`);
}

export async function removeBatch(batchId: number): Promise<ActionState> {
  const admin = await requireRole("admin");
  if (!(await deleteBatch(admin.id, batchId))) return errorState("This batch no longer exists.");
  revalidateSap();
  redirect("/admin/sap-batches");
}

/** Adds the ticked applicants to a batch. */
export async function addStudentsToBatch(
  batchId: number,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireRole("admin", "sap_teacher");
  const ids = formData.getAll("applicant").map(parseId).filter((id): id is number => id !== null);
  if (ids.length === 0) return errorState("Tick at least one student to add.");

  try {
    const added = await assignToBatch(admin.id, batchId, ids);
    revalidateSap();
    return successState(added === 1 ? "1 student added." : `${added} students added.`);
  } catch (error) {
    if (error instanceof BatchError) return errorState(error.message);
    throw error;
  }
}

export async function removeStudentFromBatch(applicantId: number): Promise<ActionState> {
  const admin = await requireRole("admin", "sap_teacher");
  await removeFromBatch(admin.id, applicantId);
  revalidateSap();
  return successState("Removed from the batch.");
}

/** Places one applicant in a batch, moves them, or (with no batch) takes them out. */
export async function setApplicantBatch(
  applicantId: number,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireRole("admin", "sap_teacher");
  if (!(await getSapApplicant(applicantId))) return errorState("This registration no longer exists.");

  const batchId = parseId(formData.get("batch"));
  try {
    if (batchId === null) {
      await removeFromBatch(admin.id, applicantId);
    } else {
      if (!(await getBatch(batchId))) return errorState("That batch no longer exists.");
      await assignToBatch(admin.id, batchId, [applicantId]);
    }
  } catch (error) {
    if (error instanceof BatchError) return errorState(error.message);
    throw error;
  }

  revalidateSap();
  return successState(batchId === null ? "Not in any batch." : "Batch saved.");
}
