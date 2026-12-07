"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { lookupGstin, saveClient } from "@/app/admin/_actions/clients";
import {
  FormMessage,
  FormSection,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/erp/fields";
import { useActionForm } from "@/components/erp/use-action-form";
import type { Client } from "@/lib/erp/data/clients";
import { DEFAULT_STATE_CODE, indianStates, isStateCode, isValidGstin } from "@/lib/erp/gst";
import type { GstinDetails } from "@/lib/erp/gst-lookup";

type LookupState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; details: GstinDetails }
  | { status: "error"; message: string };

export function ClientForm({
  client,
  returnTo,
  lookupEnabled = false,
}: {
  client?: Client;
  returnTo?: "invoice";
  /** A GST lookup API key is configured, so GSTINs can fill in the form. */
  lookupEnabled?: boolean;
}) {
  const { state, pending, formProps, errorFor } = useActionForm(
    saveClient.bind(null, client?.id ?? null),
  );
  const [lookup, setLookup] = useState<LookupState>({ status: "idle" });
  // The GSTIN last sent for lookup, so retyping the same one never pays twice.
  const lastLookedUp = useRef(client?.gstin ?? "");
  const gstinError = errorFor("gstin") ?? (lookup.status === "error" ? lookup.message : undefined);

  /** The fields are uncontrolled, so a lookup writes straight into the form. */
  function setField(name: string, value: string, overwrite: boolean) {
    const field = formProps.ref.current?.elements.namedItem(name);
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
    if (!value || (!overwrite && field.value.trim())) return;
    field.value = value;
  }

  function readGstin() {
    const field = formProps.ref.current?.elements.namedItem("gstin");
    return field instanceof HTMLInputElement ? field.value.trim().toUpperCase() : "";
  }

  /**
   * `overwrite` is true when someone pressed Fetch details: the register's
   * values replace what is there. An automatic lookup only fills blanks.
   */
  async function runLookup(overwrite: boolean) {
    const gstin = readGstin();
    if (!isValidGstin(gstin)) {
      setLookup({ status: "error", message: "Enter a valid 15-character GSTIN first." });
      return;
    }
    lastLookedUp.current = gstin;
    setLookup({ status: "loading" });
    const result = await lookupGstin(gstin);
    // Ignore a reply for a GSTIN that has since been edited away.
    if (readGstin() !== gstin) return;
    if (!result.ok) {
      setLookup({ status: "error", message: result.message });
      return;
    }
    const { details } = result;
    setField("name", details.legalName || details.tradeName, overwrite);
    setField("addressLine1", details.addressLine1, overwrite);
    setField("addressLine2", details.addressLine2, overwrite);
    setField("city", details.city, overwrite);
    setField("pincode", details.pincode, overwrite);
    // The first two digits of a GSTIN are its state code.
    const stateCode = gstin.slice(0, 2);
    if (isStateCode(stateCode)) setField("stateCode", stateCode, true);
    setLookup({ status: "done", details });
  }

  function onGstinChange(value: string) {
    const gstin = value.trim().toUpperCase();
    if (lookup.status === "error" || lookup.status === "done") setLookup({ status: "idle" });
    // Fill a new client in as soon as a complete, valid GSTIN is typed.
    if (lookupEnabled && !client && isValidGstin(gstin) && gstin !== lastLookedUp.current) {
      void runLookup(false);
    }
  }
  const cancelHref = client ? `/admin/clients/${client.id}` : returnTo ? "/admin/invoices/new" : "/admin/clients";

  return (
    <form {...formProps} className="grid gap-5">
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <FormMessage state={state} />

      <FormSection title="Client" description="Who the invoice is billed to.">
        <div className="sm:col-span-2">
          <label htmlFor="f-gstin" className="erp-label">
            GSTIN
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="f-gstin"
              name="gstin"
              defaultValue={client?.gstin}
              onChange={(event) => onGstinChange(event.target.value)}
              aria-invalid={gstinError ? true : undefined}
              aria-describedby="f-gstin-note"
              className="erp-control min-w-0 flex-1 font-mono uppercase"
              maxLength={15}
              autoComplete="off"
              spellCheck={false}
            />
            {lookupEnabled && (
              <button
                type="button"
                onClick={() => runLookup(true)}
                disabled={lookup.status === "loading"}
                className="erp-button-secondary"
              >
                {lookup.status === "loading" ? (
                  <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />
                ) : (
                  <Search size={16} aria-hidden="true" />
                )}
                Fetch details
              </button>
            )}
          </div>
          <div id="f-gstin-note" aria-live="polite">
            {gstinError ? (
              <p className="erp-error">{gstinError}</p>
            ) : lookup.status === "done" ? (
              <p className="erp-hint">
                Filled in from the GST register
                {lookup.details.status && (
                  <>
                    {" "}
                    · status{" "}
                    <span className={lookup.details.status === "Active" ? "" : "font-semibold text-danger"}>
                      {lookup.details.status}
                    </span>
                  </>
                )}
                {lookup.details.tradeName &&
                  lookup.details.tradeName.toLowerCase() !== lookup.details.legalName.toLowerCase() && (
                    <>
                      {" "}
                      · trade name {lookup.details.tradeName}{" "}
                      <button
                        type="button"
                        onClick={() => setField("name", lookup.details.tradeName, true)}
                        className="font-medium underline underline-offset-2"
                      >
                        Use trade name
                      </button>
                    </>
                  )}
              </p>
            ) : (
              <p className="erp-hint">
                {lookupEnabled
                  ? "Enter a GSTIN to fill in the registered name and address. Leave blank for individuals and unregistered businesses."
                  : "Leave blank for individuals and unregistered businesses."}
              </p>
            )}
          </div>
        </div>
        <TextField
          label="Client or company name"
          name="name"
          defaultValue={client?.name}
          error={errorFor("name")}
          autoComplete="organization"
          wrapperClassName="sm:col-span-2"
        />
        <TextField
          label="Contact person"
          name="contactPerson"
          defaultValue={client?.contactPerson}
          error={errorFor("contactPerson")}
          autoComplete="name"
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          defaultValue={client?.email}
          error={errorFor("email")}
          autoComplete="email"
        />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          defaultValue={client?.phone}
          error={errorFor("phone")}
          autoComplete="tel"
        />
      </FormSection>

      <FormSection
        title="Billing address"
        description="The state sets the place of supply, which decides CGST + SGST or IGST."
      >
        <TextField
          label="Address line 1"
          name="addressLine1"
          defaultValue={client?.addressLine1}
          error={errorFor("addressLine1")}
          autoComplete="address-line1"
          wrapperClassName="sm:col-span-2"
        />
        <TextField
          label="Address line 2"
          name="addressLine2"
          defaultValue={client?.addressLine2}
          error={errorFor("addressLine2")}
          autoComplete="address-line2"
          wrapperClassName="sm:col-span-2"
        />
        <TextField
          label="City"
          name="city"
          defaultValue={client?.city}
          error={errorFor("city")}
          autoComplete="address-level2"
        />
        <TextField
          label="PIN code"
          name="pincode"
          defaultValue={client?.pincode}
          error={errorFor("pincode")}
          inputMode="numeric"
          autoComplete="postal-code"
          className="font-mono"
        />
        <SelectField
          label="State"
          name="stateCode"
          defaultValue={client?.stateCode ?? DEFAULT_STATE_CODE}
          error={errorFor("stateCode")}
          wrapperClassName="sm:col-span-2"
        >
          {indianStates.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name} ({s.code})
            </option>
          ))}
        </SelectField>
      </FormSection>

      <FormSection title="Notes" description="Internal only. Never printed on invoices.">
        <TextAreaField
          label="Notes"
          name="notes"
          defaultValue={client?.notes}
          error={errorFor("notes")}
          wrapperClassName="sm:col-span-2"
        />
      </FormSection>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="erp-button" disabled={pending}>
          {pending && <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />}
          {client ? "Save changes" : "Create client"}
        </button>
        <Link href={cancelHref} className="erp-button-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
