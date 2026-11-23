import "server-only";
import { ALLOWED_ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES } from "@/lib/erp/attachment-rules";
import { databaseUrl } from "@/lib/erp/db";

/*
 * Supabase Storage, over its REST API with plain fetch -- the same approach
 * the enquiry route takes with Resend, so there is no SDK to keep current.
 *
 * Files are never served from Supabase directly. The bucket is private and
 * every download goes through an authenticated route in the ERP, so a
 * receipt cannot be reached by anyone who merely guesses its URL.
 *
 * Uploads go the other way round: the browser sends the file straight to
 * Storage with a signed upload URL issued here, so file bytes never pass
 * through a Server Action or a Vercel function, both of which cap request
 * bodies far below the 10 MB a scanned document can need.
 */

/** One private bucket holds both kinds: expenses/… and invoices/… paths. */
export const ATTACHMENT_BUCKET = "expense-attachments";

/**
 * The project's API origin.
 *
 * SUPABASE_URL wins. Without it the project reference is taken from the
 * pooler username in DATABASE_URL, which is always `postgres.<ref>`, so the
 * common setup needs only the one connection string.
 */
export function supabaseUrl() {
  const configured = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;

  const user = new URL(databaseUrl()).username;
  const ref = user.includes(".") ? user.split(".").pop() : "";
  if (!ref) {
    throw new Error(
      "Could not work out the Supabase project URL. Set SUPABASE_URL (for example " +
        "https://yourproject.supabase.co) in the environment.",
    );
  }
  return `https://${ref}.supabase.co`;
}

function serviceKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Copy the service role key from the Supabase " +
        "dashboard (Project settings > API) into .env.local and the Vercel project. " +
        "It is server-only: never prefix it with NEXT_PUBLIC_.",
    );
  }
  return key;
}

function authHeaders() {
  const key = serviceKey();
  return { authorization: `Bearer ${key}`, apikey: key };
}

/** Creates the private bucket if it is not there yet. Safe to call twice. */
export async function ensureAttachmentBucket() {
  const existing = await fetch(`${supabaseUrl()}/storage/v1/bucket/${ATTACHMENT_BUCKET}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (existing.ok) return "already exists";
  if (existing.status !== 404) {
    throw new Error(`Could not read the storage bucket: ${existing.status} ${await existing.text()}`);
  }

  const created = await fetch(`${supabaseUrl()}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...authHeaders(), "content-type": "application/json" },
    body: JSON.stringify({
      id: ATTACHMENT_BUCKET,
      name: ATTACHMENT_BUCKET,
      public: false,
      file_size_limit: MAX_ATTACHMENT_BYTES,
      allowed_mime_types: Object.keys(ALLOWED_ATTACHMENT_TYPES),
    }),
  });
  if (!created.ok) {
    throw new Error(`Could not create the storage bucket: ${created.status} ${await created.text()}`);
  }
  return "created";
}

/**
 * A URL the browser can upload one file to, without any other credential.
 *
 * Supabase returns a path relative to /storage/v1 carrying a token that is
 * valid for two hours and good for exactly this object path. No upsert is
 * requested, so an upload can never replace a file that is already there.
 */
export async function createSignedUploadUrl(path: string) {
  const response = await fetch(
    `${supabaseUrl()}/storage/v1/object/upload/sign/${ATTACHMENT_BUCKET}/${encodeURI(path)}`,
    {
      method: "POST",
      headers: { ...authHeaders(), "content-type": "application/json" },
      body: "{}",
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new Error(`Could not authorise the upload: ${response.status} ${await response.text()}`);
  }
  const data = (await response.json()) as { url?: unknown };
  if (typeof data.url !== "string" || !data.url.includes("token=")) {
    throw new Error("Storage did not return a signed upload URL.");
  }
  return `${supabaseUrl()}/storage/v1${data.url}`;
}

/**
 * The size and type Storage actually holds for a path, or null if nothing
 * is there. A HEAD request, so the file itself is not downloaded. The server
 * trusts these, never what the browser said it was uploading.
 */
export async function statAttachment(path: string) {
  const response = await fetch(
    `${supabaseUrl()}/storage/v1/object/${ATTACHMENT_BUCKET}/${encodeURI(path)}`,
    { method: "HEAD", headers: authHeaders(), cache: "no-store" },
  );
  if (!response.ok) return null;
  const size = Number(response.headers.get("content-length"));
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  return { size: Number.isFinite(size) ? size : 0, contentType };
}

export async function getAttachment(path: string) {
  const response = await fetch(
    `${supabaseUrl()}/storage/v1/object/${ATTACHMENT_BUCKET}/${encodeURI(path)}`,
    { headers: authHeaders(), cache: "no-store" },
  );
  if (!response.ok) return null;
  return response;
}

/**
 * Removes a stored file.
 *
 * Returns rather than throws: the database row is what the ERP shows, so a
 * storage object left behind is untidy but harmless, and should not stop
 * someone deleting an attachment they no longer want listed.
 */
export async function removeAttachment(path: string) {
  try {
    const response = await fetch(
      `${supabaseUrl()}/storage/v1/object/${ATTACHMENT_BUCKET}/${encodeURI(path)}`,
      { method: "DELETE", headers: authHeaders() },
    );
    if (!response.ok) console.error("[erp] could not delete stored file", path, response.status);
  } catch (error) {
    console.error("[erp] could not delete stored file", path, error);
  }
}
