/*
 * What may be attached to an invoice or an expense. No server imports, so
 * the browser checks a file the moment it is chosen and the server checks it
 * again, by the same rules, before recording it.
 */

/** 10 MB: a photographed bill or a scanned PDF, with room to spare. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** Files per save. Enough for a PO, a work order and a few photos. */
export const MAX_FILES_PER_SAVE = 10;

/*
 * Deliberately no SVG. It is an image to a person but a script host to a
 * browser, and these files are served from the ERP's own origin.
 */
export const ALLOWED_ATTACHMENT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export const ATTACHMENT_ACCEPT = Object.keys(ALLOWED_ATTACHMENT_TYPES).join(",");

export type AttachmentKind = "invoice" | "expense";

export const attachmentKinds: readonly AttachmentKind[] = ["invoice", "expense"];

export function isAttachmentKind(value: unknown): value is AttachmentKind {
  return value === "invoice" || value === "expense";
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Why a file cannot be attached, or null when it can. */
export function attachmentProblem(file: { type: string; size: number }) {
  if (!ALLOWED_ATTACHMENT_TYPES[file.type]) return "Only JPG, PNG, WEBP or PDF files can be attached.";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return `That file is ${formatFileSize(file.size)}. The limit is ${formatFileSize(MAX_ATTACHMENT_BYTES)}.`;
  }
  return null;
}

/** Keeps a display name that is safe to put in a Content-Disposition header. */
export function cleanFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const safe = base.replace(/[\u0000-\u001f\u007f"]/g, "").trim();
  return (safe || "file").slice(0, 120);
}
