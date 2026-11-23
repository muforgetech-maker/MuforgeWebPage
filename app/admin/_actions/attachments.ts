"use server";

import { revalidatePath } from "next/cache";
import { isAttachmentKind } from "@/lib/erp/attachment-rules";
import { requireAdmin } from "@/lib/erp/auth";
import {
  AttachmentError,
  claimUploads,
  deleteAttachment,
  parseUploadPaths,
  prepareUploads,
  type UploadTicket,
} from "@/lib/erp/data/attachments";
import { errorState, parseId, successState, type ActionState } from "@/lib/erp/form";

export type UploadTicketsResult =
  | { ok: true; tickets: UploadTicket[] }
  | { ok: false; message: string };

const STORAGE_UNAVAILABLE =
  "Files can’t be uploaded right now: file storage isn’t reachable or isn’t set up. Remove the files to save without them.";

/**
 * Step 1 of an upload: the browser says what it wants to send, and gets back
 * one signed upload URL per file. Arguments arrive from the browser, so every
 * one is checked.
 */
export async function requestUploadUrls(kind: unknown, files: unknown): Promise<UploadTicketsResult> {
  const admin = await requireAdmin();
  if (!isAttachmentKind(kind) || !Array.isArray(files)) {
    return { ok: false, message: "The upload request could not be read. Reload the page and try again." };
  }
  const requests = files.map((file) => {
    const f = (file ?? {}) as Record<string, unknown>;
    return {
      name: String(f.name ?? "file").slice(0, 255),
      type: String(f.type ?? ""),
      size: Number(f.size ?? 0),
    };
  });

  try {
    return { ok: true, tickets: await prepareUploads(admin.id, kind, requests) };
  } catch (error) {
    if (error instanceof AttachmentError) return { ok: false, message: error.message };
    console.error("[erp] could not issue upload URLs", error);
    return { ok: false, message: STORAGE_UNAVAILABLE };
  }
}

/**
 * Records files uploaded through a document panel against an existing
 * invoice or expense. Saving a new invoice or expense claims its files
 * itself, in the same action that creates it.
 */
export async function attachUploadedFiles(
  kind: unknown,
  ownerId: unknown,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = parseId(String(ownerId));
  if (!isAttachmentKind(kind) || !id) return errorState("That record could not be found.");

  const paths = parseUploadPaths(String(formData.get("uploads") ?? ""));
  if (paths.length === 0) return errorState("Choose a file to attach.");

  let result: { attached: number; failed: string[] };
  try {
    result = await claimUploads(admin.id, kind, id, paths);
  } catch (error) {
    if (error instanceof AttachmentError) return errorState(error.message);
    console.error("[erp] could not record uploaded files", error);
    return errorState(STORAGE_UNAVAILABLE);
  }

  revalidatePath("/admin", "layout");
  if (result.failed.length) {
    return errorState(
      `${result.attached} attached; could not attach ${result.failed.join(", ")}. Try those again.`,
    );
  }
  return successState(`${result.attached} file${result.attached === 1 ? "" : "s"} attached.`);
}

export async function removeAttachmentAction(kind: unknown, attachmentId: unknown): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = parseId(String(attachmentId));
  if (!isAttachmentKind(kind) || !id) return errorState("That file could not be found.");
  try {
    await deleteAttachment(admin.id, kind, id);
  } catch (error) {
    if (error instanceof AttachmentError) return errorState(error.message);
    throw error;
  }
  revalidatePath("/admin", "layout");
  return successState("File removed.");
}
