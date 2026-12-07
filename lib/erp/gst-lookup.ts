import "server-only";

/*
 * Looks up a GSTIN's registered details (legal name, trade name, principal
 * address, status) through a third-party GST verification API. The GST
 * portal's own taxpayer search sits behind a captcha, so every provider is a
 * paid relay of the same GSTN record.
 *
 * Provider: AppyFlow (https://appyflow.in), set GST_LOOKUP_API_KEY to its
 * key_secret. Other providers (Masters India, Sandbox, Surepass…) return the
 * same GSTN field names (lgnm, tradeNam, pradr.addr…); to switch, change
 * `requestUrl` below. The parser looks for the GSTN record wherever the
 * provider nests it.
 */

export type GstinDetails = {
  gstin: string;
  legalName: string;
  tradeName: string;
  /** "Active", "Cancelled", "Suspended"… as the GST portal reports it. */
  status: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  pincode: string;
};

export type GstinLookupResult =
  | { ok: true; details: GstinDetails }
  | { ok: false; message: string };

const TIMEOUT_MS = 10_000;

export function isGstLookupConfigured() {
  return Boolean(process.env.GST_LOOKUP_API_KEY);
}

function requestUrl(gstin: string, key: string) {
  const url = new URL("https://appyflow.in/api/verifyGST");
  url.searchParams.set("gstNo", gstin);
  url.searchParams.set("key_secret", key);
  return url;
}

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const joinParts = (...parts: unknown[]) =>
  parts
    .map(str)
    .filter(Boolean)
    .join(", ");

/** The GSTN taxpayer record, wherever the provider put it. */
function findRecord(body: Raw): Raw | null {
  const candidates = [body.taxpayerInfo, body.data, body.result, body];
  for (const candidate of candidates) {
    if (isObject(candidate) && ("lgnm" in candidate || "tradeNam" in candidate)) return candidate;
    // Some providers wrap once more: { data: { data: {...} } }.
    if (isObject(candidate) && isObject(candidate.data) && "lgnm" in candidate.data) {
      return candidate.data;
    }
  }
  return null;
}

function providerMessage(body: Raw) {
  return str(body.message) || str(body.error) || str(body.errorMessage);
}

export async function fetchGstinDetails(gstin: string): Promise<GstinLookupResult> {
  const key = process.env.GST_LOOKUP_API_KEY;
  if (!key) {
    return { ok: false, message: "GSTIN lookup isn’t set up. Add GST_LOOKUP_API_KEY to the environment." };
  }

  let response: Response;
  try {
    response = await fetch(requestUrl(gstin, key), {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
  } catch {
    return { ok: false, message: "Couldn’t reach the GST lookup service. Try again, or fill the details in by hand." };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!isObject(body)) {
    return { ok: false, message: `The GST lookup service returned an unexpected response (${response.status}).` };
  }

  const record = findRecord(body);
  if (!response.ok || !record) {
    const message = providerMessage(body);
    return {
      ok: false,
      message: message
        ? `GST lookup failed: ${message}`
        : "No registration was found for this GSTIN.",
    };
  }

  const principal = isObject(record.pradr) ? record.pradr : {};
  const addr = isObject(principal.addr) ? principal.addr : {};

  return {
    ok: true,
    details: {
      gstin: str(record.gstin) || gstin,
      legalName: str(record.lgnm),
      tradeName: str(record.tradeNam),
      status: str(record.sts),
      // Door / floor / building, then street / locality.
      addressLine1: joinParts(addr.bno, addr.flno, addr.bnm).slice(0, 150),
      addressLine2: joinParts(addr.st, addr.loc).slice(0, 150),
      city: (str(addr.city) || str(addr.dst)).slice(0, 80),
      pincode: str(addr.pncd),
    },
  };
}
