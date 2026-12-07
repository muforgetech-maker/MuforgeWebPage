"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, Download, ExternalLink, LoaderCircle, X } from "lucide-react";

/*
 * Shows an invoice document or receipt in a dialog: a file just chosen in a
 * form (straight from the device, nothing sent anywhere), or one already
 * stored (fetched through /admin/attachments/<kind>/<id>, which checks the
 * session).
 *
 * The bytes are shown through an object URL created here with the type the
 * file was checked and stored as: only JPG, PNG, WEBP and PDF are accepted
 * (lib/erp/attachment-rules.ts), so a file is always shown as an image or a
 * PDF and never as a web page. Images go in an <img>, which runs nothing;
 * PDFs go to the browser's own PDF viewer. The download route itself stays
 * locked down as before: it still sends files as attachments, with nosniff
 * and a sandbox CSP.
 */

export type PreviewTarget =
  | { key: string; name: string; type: string; file: File }
  | { key: string; name: string; type: string; url: string };

export function canPreview(type: string) {
  return type.startsWith("image/") || type === "application/pdf";
}

async function loadBlob(target: PreviewTarget): Promise<Blob> {
  if ("file" in target) return target.file;
  const response = await fetch(target.url, { cache: "no-store" });
  // A lapsed session redirects to the sign-in page rather than failing.
  if (response.redirected || response.status === 401 || response.status === 403) {
    throw new Error("Your session has ended. Reload the page and sign in again.");
  }
  if (!response.ok) throw new Error("This file could not be loaded. Try downloading it instead.");
  return await response.blob();
}

/**
 * Render with `key={target.key}`, so each file gets a fresh dialog; closing
 * it calls onClose, and unmounting releases the object URL.
 */
export function FilePreview({ target, onClose }: { target: PreviewTarget; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<{ url: string } | { error: string } | null>(null);
  const isPdf = target.type === "application/pdf";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();

    let url: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const blob = await loadBlob(target);
        // Always the checked type, whatever the server or file claimed.
        url = URL.createObjectURL(new Blob([blob], { type: target.type }));
        if (cancelled) URL.revokeObjectURL(url);
        else setView({ url });
      } catch (error) {
        if (!cancelled) setView({ error: error instanceof Error ? error.message : "This file could not be loaded." });
      }
    })();

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [target]);

  const url = view && "url" in view ? view.url : null;

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Preview of ${target.name}`}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto h-[min(90dvh,64rem)] w-[min(64rem,calc(100vw-1.5rem))] max-h-none max-w-none overflow-hidden rounded-card border border-border bg-surface p-0 text-text shadow-1 backdrop:bg-black/60"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold" title={target.name}>
            {target.name}
          </p>
          {url && (
            <>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="erp-button-secondary px-3 py-1.5"
                title="Open in a new tab"
              >
                <ExternalLink size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Open in new tab</span>
              </a>
              <a href={url} download={target.name} className="erp-button-secondary px-3 py-1.5" title="Download">
                <Download size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Download</span>
              </a>
            </>
          )}
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close preview"
            className="inline-flex size-9 items-center justify-center rounded-control text-text-muted transition-colors duration-200 hover:bg-surface-2 hover:text-text"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-surface-2">
          {!view && (
            <p className="flex items-center gap-2 text-sm text-text-muted">
              <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />
              Loading preview…
            </p>
          )}
          {view && "error" in view && (
            <p role="alert" className="flex max-w-sm items-start gap-2 px-6 text-sm text-danger">
              <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              {view.error}
            </p>
          )}
          {url &&
            (isPdf ? (
              <iframe src={url} title={target.name} className="size-full border-0 bg-white" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- an object URL; next/image cannot optimise it
              <img src={url} alt={target.name} className="max-h-full max-w-full object-contain p-3" />
            ))}
        </div>

        {url && isPdf && (
          <p className="border-t border-border px-4 py-2 text-xs text-text-muted sm:hidden">
            PDF not showing? Use <span className="font-medium text-text">Open in new tab</span>.
          </p>
        )}
      </div>
    </dialog>
  );
}
