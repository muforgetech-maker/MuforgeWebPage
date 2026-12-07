"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Download, Eye, FileText, LoaderCircle, Paperclip, Trash2, X } from "lucide-react";
import {
  attachUploadedFiles,
  removeAttachmentAction,
  requestUploadUrls,
} from "@/app/admin/_actions/attachments";
import { ActionButton } from "@/components/erp/action-button";
import { FormMessage } from "@/components/erp/fields";
import { canPreview, FilePreview, type PreviewTarget } from "@/components/erp/file-preview";
import { useActionForm } from "@/components/erp/use-action-form";
import {
  ATTACHMENT_ACCEPT,
  attachmentProblem,
  formatFileSize,
  MAX_FILES_PER_SAVE,
  type AttachmentKind,
} from "@/lib/erp/attachment-rules";
import type { Attachment } from "@/lib/erp/data/attachments";
import { formatTimestamp } from "@/lib/erp/dates";

/*
 * Files chosen in a form, uploaded straight to storage when the form is
 * submitted, then handed to the save as a list of stored paths.
 *
 * The bytes go from the browser to Supabase Storage with a signed URL the
 * server issues for each file. They never travel through the Server Action,
 * whose request limit (1 MB in Next.js, 4.5 MB on Vercel) would turn away an
 * ordinary phone photo. If the save then fails validation, the files stay
 * uploaded and the next attempt reuses them instead of sending them again.
 */

type Status = "ready" | "uploading" | "uploaded" | "failed";

type Item = {
  key: string;
  file: File;
  problem: string | null;
  status: Status;
  path?: string;
};

export type DocumentUploads = ReturnType<typeof useDocumentUploads>;

export function useDocumentUploads(kind: AttachmentKind) {
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  function add(list: FileList | null) {
    if (!list?.length) return;
    setMessage(null);
    const chosen = [...list].map<Item>((file) => ({
      key: crypto.randomUUID(),
      file,
      problem: attachmentProblem(file),
      status: "ready",
    }));
    const next = [...items, ...chosen];
    if (next.length > MAX_FILES_PER_SAVE) {
      setMessage(`Attach at most ${MAX_FILES_PER_SAVE} files at a time.`);
    }
    setItems(next.slice(0, MAX_FILES_PER_SAVE));
  }

  function remove(key: string) {
    setMessage(null);
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function clear() {
    setItems([]);
    setMessage(null);
  }

  /**
   * Uploads whatever is not up yet and writes every stored path into the
   * form data as `uploads`. Resolves false, with a message showing, when the
   * save should not go ahead.
   */
  async function uploadAll(formData: FormData): Promise<boolean> {
    setMessage(null);
    if (items.some((item) => item.problem)) {
      setMessage("Remove the files marked in red before saving.");
      return false;
    }

    const done = new Map(items.filter((i) => i.path).map((i) => [i.key, i.path!]));
    const todo = items.filter((item) => !item.path);

    if (todo.length > 0) {
      const keys = new Set(todo.map((item) => item.key));
      setItems((current) =>
        current.map((item) => (keys.has(item.key) ? { ...item, status: "uploading" } : item)),
      );

      const result = await requestUploadUrls(
        kind,
        todo.map((item) => ({ name: item.file.name, type: item.file.type, size: item.file.size })),
      );
      if (!result.ok) {
        setItems((current) =>
          current.map((item) => (keys.has(item.key) ? { ...item, status: "failed" } : item)),
        );
        setMessage(result.message);
        return false;
      }

      const outcomes = await Promise.all(
        todo.map(async (item, index) => {
          const ticket = result.tickets[index];
          try {
            // The shape Supabase's own client sends: a cacheControl field and
            // the file under an empty field name. The signed URL's token is
            // the only credential it needs.
            const body = new FormData();
            body.append("cacheControl", "3600");
            body.append("", item.file);
            const response = await fetch(ticket.uploadUrl, { method: "PUT", body });
            return { key: item.key, path: response.ok ? ticket.path : undefined };
          } catch {
            return { key: item.key, path: undefined };
          }
        }),
      );

      for (const outcome of outcomes) if (outcome.path) done.set(outcome.key, outcome.path);
      const byKey = new Map(outcomes.map((o) => [o.key, o.path]));
      setItems((current) =>
        current.map((item) =>
          byKey.has(item.key)
            ? { ...item, path: byKey.get(item.key), status: byKey.get(item.key) ? "uploaded" : "failed" }
            : item,
        ),
      );
      if (outcomes.some((outcome) => !outcome.path)) {
        setMessage("Some files could not be uploaded. Save again to retry them, or remove them to save without.");
        return false;
      }
    }

    formData.set("uploads", JSON.stringify([...done.values()]));
    return true;
  }

  return {
    items,
    message,
    add,
    remove,
    clear,
    uploadAll,
    busy: items.some((item) => item.status === "uploading"),
  };
}

function StatusLine({ item }: { item: Item }) {
  if (item.problem) {
    return <span className="text-danger">{item.problem}</span>;
  }
  if (item.status === "uploading") {
    return (
      <span className="inline-flex items-center gap-1">
        <LoaderCircle size={12} aria-hidden="true" className="animate-spin" /> Uploading…
      </span>
    );
  }
  if (item.status === "uploaded") {
    return (
      <span className="inline-flex items-center gap-1 text-steel">
        <CircleCheck size={12} aria-hidden="true" /> Uploaded
      </span>
    );
  }
  if (item.status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 text-danger">
        <CircleAlert size={12} aria-hidden="true" /> Not uploaded
      </span>
    );
  }
  return <span>Ready to upload</span>;
}

/** The chosen-files list and the "Add files" button. Used inside a form. */
export function DocumentPicker({
  uploads,
  inputId,
  label = "Add files",
}: {
  uploads: DocumentUploads;
  inputId: string;
  label?: string;
}) {
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  return (
    <div>
      {uploads.items.length > 0 && (
        <ul className="mb-3 divide-y divide-border rounded-control border border-border">
          {uploads.items.map((item) => {
            // Files with a problem (wrong type, too big) are not opened.
            const previewable = !item.problem && canPreview(item.file.type);
            const open = () =>
              setPreview({ key: item.key, name: item.file.name, type: item.file.type, file: item.file });
            return (
            <li key={item.key} className="flex items-center gap-3 px-3 py-2.5">
              <FileText size={16} aria-hidden="true" className="shrink-0 text-text-muted" />
              <div className="min-w-0 flex-1">
                {previewable ? (
                  <button type="button" onClick={open} className="erp-link break-all text-left text-sm">
                    {item.file.name}
                  </button>
                ) : (
                  <p className="break-all text-sm text-text">{item.file.name}</p>
                )}
                <p className="text-xs text-text-muted">
                  {formatFileSize(item.file.size)} · <StatusLine item={item} />
                </p>
              </div>
              {previewable && (
                <button
                  type="button"
                  onClick={open}
                  aria-label={`Preview ${item.file.name}`}
                  title="Preview"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-text"
                >
                  <Eye size={15} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => uploads.remove(item.key)}
                disabled={item.status === "uploading"}
                aria-label={`Remove ${item.file.name}`}
                title="Remove"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-200 hover:bg-danger-wash hover:text-danger disabled:pointer-events-none disabled:opacity-40"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </li>
            );
          })}
        </ul>
      )}
      {preview && <FilePreview key={preview.key} target={preview} onClose={() => setPreview(null)} />}

      {/* A real button-like label around a visually hidden input: the input
          has no name, so the file bytes are never posted with the form. */}
      <label
        htmlFor={inputId}
        className="erp-button-secondary cursor-pointer has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ember"
      >
        <Paperclip size={16} aria-hidden="true" />
        {label}
        <input
          id={inputId}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          className="sr-only"
          onChange={(event) => {
            uploads.add(event.target.files);
            event.target.value = "";
          }}
        />
      </label>

      {uploads.message && (
        <p role="alert" className="erp-error">
          {uploads.message}
        </p>
      )}
    </div>
  );
}

/** A titled card holding a DocumentPicker, for the invoice and expense forms. */
export function DocumentsSection({
  uploads,
  title,
  hint,
  children,
}: {
  uploads: DocumentUploads;
  title: string;
  hint: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="erp-card p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-semibold text-text">
        <Paperclip size={17} aria-hidden="true" className="text-ember" />
        {title}
      </h2>
      <p className="erp-hint mt-1 mb-4">{hint}</p>
      {children}
      <DocumentPicker uploads={uploads} inputId={`documents-${title.toLowerCase().replace(/\W+/g, "-")}`} />
    </section>
  );
}

/**
 * The documents already kept with a saved invoice or expense: download,
 * remove, and add more.
 */
export function AttachmentPanel({
  kind,
  ownerId,
  attachments,
  title,
  hint,
}: {
  kind: AttachmentKind;
  ownerId: number;
  attachments: Attachment[];
  title: string;
  hint: string;
}) {
  const uploads = useDocumentUploads(kind);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const { state, pending, formProps } = useActionForm(attachUploadedFiles.bind(null, kind, ownerId), {
    beforeSubmit: uploads.uploadAll,
  });

  // Once a batch is recorded, empty the picker. Done while rendering rather
  // than in an effect: React's pattern for state that follows other state.
  const [handled, setHandled] = useState(state);
  if (handled !== state) {
    setHandled(state);
    if (state.status === "success") uploads.clear();
  }

  return (
    <section className="erp-card p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-text">
        <Paperclip size={15} aria-hidden="true" className="text-ember" />
        {title}
      </h2>
      <p className="erp-hint mt-1">{hint}</p>

      {attachments.length > 0 && (
        <ul className="mt-3 divide-y divide-border">
          {attachments.map((attachment) => {
            const href = `/admin/attachments/${kind}/${attachment.id}`;
            const isImage = attachment.contentType.startsWith("image/");
            const previewable = canPreview(attachment.contentType);
            const open = () =>
              setPreview({
                key: `stored-${attachment.id}`,
                name: attachment.fileName,
                type: attachment.contentType,
                url: href,
              });
            const thumbnail = isImage ? (
              // Unoptimized on purpose: /_next/image would fetch this
              // without the session cookie and be turned away.
              <Image src={href} alt="" width={40} height={40} unoptimized className="size-full object-cover" />
            ) : (
              <FileText size={16} aria-hidden="true" className="text-text-muted" />
            );
            const thumbnailClass =
              "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-2";
            return (
              <li key={attachment.id} className="flex items-center gap-3 py-2.5">
                {previewable ? (
                  <button
                    type="button"
                    onClick={open}
                    aria-label={`Preview ${attachment.fileName}`}
                    className={`${thumbnailClass} transition-colors duration-200 hover:border-border-strong`}
                  >
                    {thumbnail}
                  </button>
                ) : (
                  <div className={thumbnailClass}>{thumbnail}</div>
                )}
                <div className="min-w-0 flex-1">
                  {previewable ? (
                    <button type="button" onClick={open} className="erp-link break-all text-left text-sm">
                      {attachment.fileName}
                    </button>
                  ) : (
                    <a href={href} download className="erp-link break-all text-sm">
                      {attachment.fileName}
                    </a>
                  )}
                  <p className="text-xs text-text-muted">
                    {formatFileSize(attachment.sizeBytes)} · {formatTimestamp(attachment.uploadedAt)}
                    {attachment.uploadedByName && ` · ${attachment.uploadedByName}`}
                  </p>
                </div>
                {previewable && (
                  <button
                    type="button"
                    onClick={open}
                    aria-label={`Preview ${attachment.fileName}`}
                    title="Preview"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-text"
                  >
                    <Eye size={15} aria-hidden="true" />
                  </button>
                )}
                <a
                  href={href}
                  download
                  title="Download"
                  aria-label={`Download ${attachment.fileName}`}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-text"
                >
                  <Download size={15} aria-hidden="true" />
                </a>
                <ActionButton
                  action={removeAttachmentAction.bind(null, kind, attachment.id)}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-200 hover:bg-danger-wash hover:text-danger"
                  confirmMessage={`Remove ${attachment.fileName}? The file is deleted for good.`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span className="sr-only">Remove {attachment.fileName}</span>
                </ActionButton>
              </li>
            );
          })}
        </ul>
      )}
      {preview && <FilePreview key={preview.key} target={preview} onClose={() => setPreview(null)} />}

      <form {...formProps} className="mt-4 grid gap-3">
        <FormMessage state={state} />
        <DocumentPicker uploads={uploads} inputId={`attach-${kind}-${ownerId}`} />
        {uploads.items.length > 0 && (
          <div>
            <button type="submit" className="erp-button" disabled={pending || uploads.busy}>
              {pending ? (
                <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />
              ) : (
                <Paperclip size={16} aria-hidden="true" />
              )}
              {pending ? "Uploading…" : `Attach ${uploads.items.length} file${uploads.items.length === 1 ? "" : "s"}`}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
