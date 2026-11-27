"use server";

import { headers } from "next/headers";
import { clientIp } from "@/lib/erp/auth";
import { consumeRegistrationAttempt, createSapApplicant } from "@/lib/erp/data/sap-registrations";
import { validateRegistration, type SapField } from "@/lib/sap/registration";

export type RegistrationResult =
  | { ok: true; registrationNumber: string }
  | { ok: false; message: string; fieldErrors?: Partial<Record<SapField, string>> };

/*
 * The public registration endpoint. No login: anyone can call it, so it
 * trusts nothing from the browser. Next.js already rejects cross-origin
 * posts; this adds a honeypot, a per-address rate limit and the full
 * validation the form ran, before anything touches the database.
 */
export async function submitSapRegistration(
  registration: unknown,
  honeypot: unknown,
): Promise<RegistrationResult> {
  if (typeof honeypot !== "string" || honeypot.trim()) {
    return { ok: false, message: "Your registration could not be verified. Please try again." };
  }

  const checked = validateRegistration(registration);
  if (!checked.ok) {
    return {
      ok: false,
      message: "Some details need attention. Please review the highlighted fields.",
      fieldErrors: checked.errors,
    };
  }

  try {
    if (!(await consumeRegistrationAttempt(clientIp(await headers())))) {
      return { ok: false, message: "Too many registration attempts. Please wait a minute and try again." };
    }

    const created = await createSapApplicant(checked.data);
    if (!created.ok) {
      return {
        ok: false,
        message:
          "This email address is already registered. Contact us on WhatsApp or at sap@muforge.in if you need to change your details.",
        fieldErrors: { email: "This email address is already registered." },
      };
    }
    return { ok: true, registrationNumber: created.registrationNumber };
  } catch (error) {
    console.error("[sap] registration failed", error instanceof Error ? error.message : error);
    return {
      ok: false,
      message:
        "We couldn’t save your registration just now. Your answers are still here; please try again, or email sap@muforge.in.",
    };
  }
}
