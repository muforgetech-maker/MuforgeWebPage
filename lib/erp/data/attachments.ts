import "server-only";
import { randomUUID } from "node:crypto";
import {
  ALLOWED_ATTACHMENT_TYPES,
  attachmentProblem,
  cleanFileName,
  MAX_FILES_PER_SAVE,
  type AttachmentKind,
} from "@/lib/erp/attachment-rules";
import { all, audit, one, run, transaction } from "@/lib/erp/db";
import { createSignedUploadUrl, removeAttachment, statAttachment } from "@/lib/erp/storage";

/*
 * Documents kept against an invoice (purchase order, work order, proof of
 * delivery) or an expense (the receipt).
 *
 * How a file gets here:
 *   1. prepareUploads() checks each file's name, type and size, and returns
 *      a signed upload URL per file. The path is generated here -- a fresh
 *      id under the kind's folder -- so nothing a person types can steer
 *      where a file lands. Each path is recorded in pending_uploads against
 *      the person and the kind.
 *   2. The browser uploads straight to Storage with those URLs.
 *   3. claimUploads() runs when the invoice or expense is saved. It accepts
 *      only paths this person was issued for this kind, asks Storage what was
 *      actually stored (never trusting what the browser said), and records
 *      the file against the record.
 *
 * Paths that are issued but never claimed -- a form abandoned after its
 * files went up -- are swept, files and all, after a day.
 */

export class AttachmentError extends Error {}

// Table and column names are these constants, never input, so they are safe
// to place in SQL text.
const KINDS = {
  invoice: { table: "invoice_attachments", ownerColumn: "invoice_id", ownerTable: "invoices", folder: "invoices" },
  expense: { table: "expense_attachments", ownerColumn: "expense_id", ownerTable: "expenses", folder: "expenses" },
} as const satisfies Record<
  AttachmentKind,
  { table: string; ownerColumn: string; ownerTable: string; folder: string }
>;

const PENDING_LIFETIME_MS = 24 * 60 * 60 * 1000;

export type Attachment = {
  id: number;
  kind: AttachmentKind;
  ownerId: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedByName: string | null;
};

export async function listAttachments(kind: AttachmentKind, ownerId: number): Promise<Attachment[]> {
  const k = KINDS[kind];
  const rows = await all<Omit<Attachment, "kind">>(
    `SELECT a.id, a.${k.ownerColumn} AS "ownerId", a.file_name AS "fileName",
            a.content_type AS "contentType", a.size_bytes AS "sizeBytes",
            a.uploaded_at AS "uploadedAt", u.name AS "uploadedByName"
       FROM ${k.table} a
       LEFT JOIN users u ON u.id = a.uploaded_by
      WHERE a.${k.ownerColumn} = ?
      ORDER BY a.id`,
    ownerId,
  );
  return rows.map((row) => ({ ...row, kind }));
}

export async function getAttachmentRecord(kind: AttachmentKind, id: number) {
  const k = KINDS[kind];
  return (
    (await one<{ id: number; ownerId: number; storagePath: string; fileName: string; contentType: string }>(
      `SELECT id, ${k.ownerColumn} AS "ownerId", storage_path AS "storagePath",
              file_name AS "fileName", content_type AS "contentType"
         FROM ${k.table} WHERE id = ?`,
      id,
    )) ?? null
  );
}

/**
 * The stored files of one record. Read these before deleting the record:
 * its attachment rows go with it (ON DELETE CASCADE) but the files do not.
 */
export async function storagePathsFor(kind: AttachmentKind, ownerId: number) {
  const k = KINDS[kind];
  const rows = await all<{ path: string }>(
    `SELECT storage_path AS path FROM ${k.table} WHERE ${k.ownerColumn} = ?`,
    ownerId,
  );
  return rows.map((row) => row.path);
}

/** Removes stored files after their rows are gone. Never throws. */
export async function removeStoredFiles(paths: string[]) {
  await Promise.all(paths.map((path) => removeAttachment(path)));
}

/** Deletes issued-but-unclaimed uploads older than a day, files included. */
async function sweepAbandonedUploads() {
  const cutoff = new Date(Date.now() - PENDING_LIFETIME_MS).toISOString();
  const stale = await all<{ path: string }>(
    `DELETE FROM pending_uploads WHERE created_at < ? RETURNING storage_path AS path`,
    cutoff,
  );
  await removeStoredFiles(stale.map((row) => row.path));
}

export type UploadRequest = { name: string; type: string; size: number };
export type UploadTicket = { path: string; uploadUrl: string };

/** Authorises a batch of browser uploads. Throws AttachmentError for a file that cannot be attached. */
export async function prepareUploads(
  userId: number,
  kind: AttachmentKind,
  files: UploadRequest[],
): Promise<UploadTicket[]> {
  if (files.length === 0) return [];
  if (files.length > MAX_FILES_PER_SAVE) {
    throw new AttachmentError(`Attach at most ${MAX_FILES_PER_SAVE} files at a time.`);
  }
  for (const file of files) {
    const problem = attachmentProblem(file);
    if (problem) throw new AttachmentError(`${cleanFileName(file.name)}: ${problem}`);
  }

  try {
    await sweepAbandonedUploads();
  } catch (error) {
    // Tidying up must never stand in the way of someone saving their work.
    console.error("[erp] could not sweep abandoned uploads", error);
  }

  const tickets: UploadTicket[] = [];
  for (const file of files) {
    const path = `${KINDS[kind].folder}/${randomUUID()}.${ALLOWED_ATTACHMENT_TYPES[file.type]}`;
    const uploadUrl = await createSignedUploadUrl(path);
    await run(
      "INSERT INTO pending_uploads (storage_path, kind, file_name, user_id) VALUES (?, ?, ?, ?)",
      path,
      kind,
      cleanFileName(file.name),
      userId,
    );
    tickets.push({ path, uploadUrl });
  }
  return tickets;
}

/** Reads the `uploads` form field the document picker fills in: a JSON list of paths. */
export function parseUploadPaths(raw: string) {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const paths = value.filter((item): item is string => typeof item === "string" && item.length < 300);
    return [...new Set(paths)].slice(0, MAX_FILES_PER_SAVE);
  } catch {
    return [];
  }
}

/**
 * Records uploaded files against an invoice or expense.
 *
 * Returns the names of any it could not record -- an upload that never
 * arrived, or a stored file that turned out not to be an allowed type or
 * size -- so the caller can tell the person rather than drop them silently.
 */
export async function claimUploads(
  userId: number,
  kind: AttachmentKind,
  ownerId: number,
  paths: string[],
): Promise<{ attached: number; failed: string[] }> {
  const k = KINDS[kind];
  const owner = await one<{ id: number }>(`SELECT id FROM ${k.ownerTable} WHERE id = ?`, ownerId);
  if (!owner) throw new AttachmentError(`That ${kind} no longer exists.`);

  let attached = 0;
  const failed: string[] = [];

  for (const path of paths) {
    const pending = await one<{ fileName: string }>(
      `SELECT file_name AS "fileName" FROM pending_uploads
        WHERE storage_path = ? AND user_id = ? AND kind = ?`,
      path,
      userId,
      kind,
    );
    if (!pending) {
      failed.push("a file whose upload was not authorised");
      continue;
    }

    const stored = await statAttachment(path);
    if (!stored) {
      // Left in pending_uploads: the sweep removes it with any partial file.
      failed.push(pending.fileName);
      continue;
    }
    if (attachmentProblem({ type: stored.contentType, size: stored.size })) {
      await run("DELETE FROM pending_uploads WHERE storage_path = ?", path);
      await removeAttachment(path);
      failed.push(pending.fileName);
      continue;
    }

    await transaction(async () => {
      await run(
        `INSERT INTO ${k.table} (${k.ownerColumn}, storage_path, file_name, content_type,
           size_bytes, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ownerId,
        path,
        pending.fileName,
        stored.contentType,
        stored.size,
        userId,
      );
      await run("DELETE FROM pending_uploads WHERE storage_path = ?", path);
      await audit(userId, "attach", kind, ownerId, pending.fileName);
    });
    attached++;
  }

  return { attached, failed };
}

/**
 * Claims the files a form uploaded, for the save that has just created or
 * updated the record. Never throws: the invoice or expense is already saved,
 * and a storage hiccup must not make it look as though it was not. Returns
 * how many files did not make it, so the page can say so.
 */
export async function claimFormUploads(
  userId: number,
  kind: AttachmentKind,
  ownerId: number,
  rawField: string,
) {
  const paths = parseUploadPaths(rawField);
  if (paths.length === 0) return 0;
  try {
    return (await claimUploads(userId, kind, ownerId, paths)).failed.length;
  } catch (error) {
    console.error("[erp] could not record uploaded files", error);
    return paths.length;
  }
}

export async function deleteAttachment(userId: number, kind: AttachmentKind, id: number) {
  const record = await getAttachmentRecord(kind, id);
  if (!record) throw new AttachmentError("That file no longer exists.");

  await transaction(async () => {
    await run(`DELETE FROM ${KINDS[kind].table} WHERE id = ?`, id);
    await audit(userId, "detach", kind, record.ownerId, record.fileName);
  });

  // Only once the row is gone, so a failure here cannot leave a listed
  // attachment whose file has already been removed.
  await removeAttachment(record.storagePath);
  return record.ownerId;
}
