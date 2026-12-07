import Image from "next/image";
import type { ReactNode } from "react";
import { AtSign, Globe, Mail, MapPin } from "lucide-react";
import { FitToPage } from "@/components/erp/fit-to-page";
import { QrCode } from "@/components/erp/qr-code";
import type { Party, Seller } from "@/lib/erp/data/invoices";
import { formatRateBp } from "@/lib/erp/gst";
import { computeInvoiceTotals, type LineInput, type TaxMode } from "@/lib/erp/invoice-calc";
import { amountInWords, formatAmount } from "@/lib/erp/money";

/*
 * The parts an invoice and a delivery challan share: the A4 sheet itself,
 * the letterhead, the services panel, the tax summary and totals, payment
 * details, the signature block and the footer band. Keeping them here means
 * the two documents cannot drift apart.
 *
 * The sheet is laid out in A4's own units: 210mm wide with 12mm margins, so
 * the content box is 186mm on screen and on paper alike, and what you see is
 * what prints. Text sizes are fixed rather than responsive for the same
 * reason. Narrow screens scale the whole sheet down (FitToPage).
 *
 * Everything comes from the seller snapshot frozen onto the document, so a
 * reprint years later looks like the copy that was sent.
 */

export function addressLines(party: Party) {
  return [
    [party.addressLine1, party.addressLine2].filter(Boolean).join(", "),
    [party.city, party.pincode].filter(Boolean).join(" – "),
    party.stateCode ? `${party.stateName} (${party.stateCode})` : "",
  ].filter(Boolean);
}

/** One line of free text per entry, without the bullets or numbers people type. */
function listLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-–•*])\s*/, "").trim())
    .filter(Boolean);
}

/** The small capitals label every section of the document starts with. */
export function SectionLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={`text-[10px] font-semibold uppercase tracking-[0.08em] text-paper-muted ${className}`}>
      {children}
    </h3>
  );
}

/**
 * The A4 sheet. On screen it is a page with its margins as padding; in print
 * the @page margins take over, and it stretches to the page's height so the
 * footer band sits at the bottom.
 */
export function PaperSheet({
  label,
  watermark,
  children,
}: {
  label: string;
  watermark: string | null;
  children: ReactNode;
}) {
  return (
    // The frame is what the sheet scales to fit on narrow screens.
    <div className="paper-frame min-w-0">
      <FitToPage />
      <article
        aria-label={label}
        className="paper-document relative mx-auto flex min-h-[297mm] w-[210mm] flex-col overflow-hidden bg-paper p-[12mm] text-[12px] leading-normal text-paper-text shadow-1 ring-1 ring-border paper-print:min-h-[calc(271mm/var(--paper-zoom,1))] paper-print:w-auto paper-print:p-0 paper-print:shadow-none paper-print:ring-0"
      >
        {watermark && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-[24deg] select-none font-display text-[110px] font-bold tracking-widest text-paper-border opacity-60">
              {watermark}
            </span>
          </div>
        )}
        <div className="relative flex flex-1 flex-col">{children}</div>
      </article>
    </div>
  );
}

function ContactLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-1.5">
      <span className="shrink-0 text-paper-accent" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

/** Logo and name on the left, how to reach the business on the right. */
export function DocumentHeader({ seller }: { seller: Seller }) {
  const place = [seller.city, seller.stateName].filter(Boolean).join(", ");
  return (
    <header className="flex items-start justify-between gap-8 border-b border-paper-border pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <Image src="/assets/muforge-logo-clean.png" alt="" width={661} height={420} className="h-12 w-auto" />
        <div className="min-w-0">
          <p className="font-display text-[26px] font-bold leading-none tracking-tight text-paper-text">
            {seller.name}
          </p>
          {seller.tagline && <p className="mt-1.5 text-[12px] text-paper-muted">{seller.tagline}</p>}
        </div>
      </div>

      <div className="min-w-0 max-w-[96mm]">
        <p className="text-[13px] font-semibold text-paper-text">{seller.legalName || seller.name}</p>
        {seller.strapline && <p className="text-[11px] text-paper-muted">{seller.strapline}</p>}
        <ul className="mt-2 grid grid-cols-[auto_auto] gap-x-5 gap-y-1 text-[11px] text-paper-text">
          {place && <ContactLine icon={<MapPin size={12} />}>{place}</ContactLine>}
          {seller.email && <ContactLine icon={<Mail size={12} />}>{seller.email}</ContactLine>}
          {seller.website && (
            <ContactLine icon={<Globe size={12} />}>{seller.website.replace(/^https?:\/\//, "")}</ContactLine>
          )}
          {seller.instagram && <ContactLine icon={<AtSign size={12} />}>{seller.instagram}</ContactLine>}
        </ul>
      </div>
    </header>
  );
}

/** The document's name, with its reference details in a panel beside it. */
export function DocumentTitle({
  title,
  subtitle,
  rows,
}: {
  title: string;
  subtitle?: string;
  rows: { label: string; value: ReactNode }[];
}) {
  return (
    <div className="mt-5 flex items-start justify-between gap-8">
      <div>
        <h2 className="font-display text-[30px] font-bold uppercase leading-none tracking-tight text-paper-text">
          {title}
        </h2>
        {subtitle && <p className="mt-1.5 text-[14px] text-paper-muted">{subtitle}</p>}
        <div className="mt-2.5 h-1 w-14 rounded-full bg-paper-accent" />
      </div>

      <dl className="grid min-w-[72mm] grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-md border border-paper-soft-border bg-paper-soft px-4 py-3 text-[12px]">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-paper-muted">{row.label}</dt>
            <dd className="text-right font-semibold text-paper-text">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function PartyBlock({ title, party }: { title: string; party: Party }) {
  return (
    <div className="rounded-md border border-paper-border p-4">
      <SectionLabel>{title}</SectionLabel>
      <p className="mt-1.5 text-[14px] font-semibold leading-snug text-paper-text">{party.name}</p>
      {party.contactPerson && (
        <p className="text-[11.5px] text-paper-text">
          <span className="text-paper-muted">Attn: </span>
          {party.contactPerson}
        </p>
      )}
      <div className="mt-1.5 space-y-px text-[11.5px] leading-snug text-paper-muted">
        {addressLines(party).map((line) => (
          <p key={line}>{line}</p>
        ))}
        {party.phone && <p>{party.phone}</p>}
        {party.email && <p className="break-all">{party.email}</p>}
      </div>
      {party.gstin && (
        <p className="mt-2 text-[11.5px]">
          <span className="font-semibold text-paper-text">GSTIN </span>
          <span className="font-mono">{party.gstin}</span>
        </p>
      )}
    </div>
  );
}

/** What the business does, beside the bill-to block. */
export function ServicesPanel({ seller }: { seller: Seller }) {
  const services = seller.panelServices
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!services.length && !seller.panelHeading) return null;

  return (
    <aside className="flex flex-col rounded-md border border-paper-soft-border bg-paper-soft p-4">
      {seller.panelHeading && (
        <h3 className="font-display text-[15px] font-semibold leading-snug text-paper-accent">{seller.panelHeading}</h3>
      )}
      {/* A two-column list: separators between inline items ended up at the
          start of wrapped lines. */}
      {services.length > 0 && (
        <ul className="mb-3 mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11.5px] text-paper-text">
          {services.map((service) => (
            <li key={service} className="flex items-center gap-2">
              <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-paper-accent" />
              {service}
            </li>
          ))}
        </ul>
      )}
      {seller.panelQuote && (
        <p className="mt-auto border-t border-paper-soft-border pt-2.5 text-center text-[11px] italic text-paper-muted">
          “{seller.panelQuote}”
        </p>
      )}
    </aside>
  );
}

/** The items table's header cells: navy band, white text. */
export function ItemHead({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return (
    <th
      scope="col"
      className={`px-3 py-2 text-[11px] font-semibold first:rounded-l-md last:rounded-r-md ${align === "right" ? "text-right" : "text-left"}`}
    >
      {children}
    </th>
  );
}

type TaxRow = { label: string; rateBp: number; paise: number };

/**
 * One row per tax actually shown.
 *
 * Within the seller's state a rate is halved into CGST and SGST; across
 * states it is one IGST line. Rates are listed separately rather than
 * merged, because a GST return needs them that way.
 */
export function taxRows(items: LineInput[], taxMode: TaxMode): TaxRow[] {
  const groups = computeInvoiceTotals(items, taxMode, false).taxGroups.filter((group) => group.rateBp > 0);

  if (taxMode === "intra") {
    return groups.flatMap((group) => [
      { label: "CGST", rateBp: group.rateBp / 2, paise: group.cgstPaise },
      { label: "SGST", rateBp: group.rateBp / 2, paise: group.sgstPaise },
    ]);
  }
  if (taxMode === "inter") {
    return groups.map((group) => ({ label: "IGST", rateBp: group.rateBp, paise: group.igstPaise }));
  }
  return [];
}

/**
 * The one GST rate on the document, if there is exactly one. That is almost
 * every invoice and challan, and lets the total state its rate instead of
 * leaving it to be worked out.
 */
export function singleTaxRate(items: { taxRateBp: number }[]) {
  const rates = new Set(items.map((item) => item.taxRateBp).filter((bp) => bp > 0));
  return rates.size === 1 ? [...rates][0] : undefined;
}

export function TaxSummary({
  rows,
  totalTaxPaise,
  singleRateBp,
  caption,
}: {
  rows: TaxRow[];
  totalTaxPaise: number;
  singleRateBp: number | undefined;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-md border border-paper-soft-border">
      <h3 className="bg-paper-soft px-3 py-1.5 text-[12px] font-semibold text-paper-text">Tax Summary</h3>
      <table className="w-full border-collapse text-[11.5px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-y border-paper-soft-border text-paper-muted">
            <th scope="col" className="px-3 py-1 text-left font-semibold">Tax Type</th>
            <th scope="col" className="px-3 py-1 text-left font-semibold">Rate</th>
            <th scope="col" className="px-3 py-1 text-right font-semibold">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.label}-${row.rateBp}-${index}`} className="border-b border-paper-soft-border">
              <td className="px-3 py-1">{row.label}</td>
              <td className="px-3 py-1 tabular-nums">{formatRateBp(row.rateBp)}</td>
              <td className="px-3 py-1 text-right font-mono tabular-nums">{formatAmount(row.paise)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-paper-soft font-semibold">
            <td className="px-3 py-1">Total GST</td>
            <td className="px-3 py-1 tabular-nums">{singleRateBp ? formatRateBp(singleRateBp) : "—"}</td>
            <td className="px-3 py-1 text-right font-mono tabular-nums">{formatAmount(totalTaxPaise)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Before-tax amount, GST, round-off, the total on a navy band, and the total in words. */
export function TotalsBlock({
  subtotalLabel,
  subtotalPaise,
  showTax,
  taxPaise,
  singleRateBp,
  roundOffPaise,
  totalLabel,
  totalPaise,
}: {
  subtotalLabel: string;
  subtotalPaise: number;
  showTax: boolean;
  taxPaise: number;
  singleRateBp: number | undefined;
  roundOffPaise: number;
  totalLabel: string;
  totalPaise: number;
}) {
  return (
    <div>
      <dl className="grid gap-1.5 px-1 text-[12px]">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-paper-muted">{subtotalLabel}</dt>
          <dd className="font-mono tabular-nums">{formatAmount(subtotalPaise)}</dd>
        </div>
        {showTax && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-paper-muted">Add: GST{singleRateBp ? ` (${formatRateBp(singleRateBp)})` : ""}</dt>
            <dd className="font-mono tabular-nums">{formatAmount(taxPaise)}</dd>
          </div>
        )}
        {roundOffPaise !== 0 && (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-paper-muted">Round off</dt>
            <dd className="font-mono tabular-nums">
              {roundOffPaise > 0 ? "+" : ""}
              {formatAmount(roundOffPaise)}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-2.5 flex items-center justify-between gap-4 rounded-md bg-paper-brand px-4 py-2.5 text-paper-brand-ink">
        <p className="text-[12.5px] font-semibold">{totalLabel}</p>
        <p className="font-mono text-[19px] font-bold tabular-nums">{formatAmount(totalPaise)}</p>
      </div>

      <div className="mt-2 px-1">
        <SectionLabel>Amount in Words</SectionLabel>
        <p className="mt-0.5 text-[11.5px] font-medium text-paper-text">{amountInWords(totalPaise)}</p>
      </div>
    </div>
  );
}

/** Free-text notes, one per line, as a short list. */
export function NotesBlock({ notes }: { notes: string }) {
  const items = listLines(notes);
  if (!items.length) return null;
  return (
    <section className="mt-4 border-t border-paper-border pt-3 paper-print:break-inside-avoid">
      <SectionLabel>Notes</SectionLabel>
      <ul className="mt-1.5 grid list-disc gap-0.5 pl-4 text-[11.5px] text-paper-muted marker:text-paper-accent">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export function PaymentDetails({ seller }: { seller: Seller }) {
  const rows = [
    ["Bank", seller.bankName],
    ["Account No", seller.bankAccountNumber],
    ["IFSC", seller.bankIfsc],
    ["Account Name", seller.bankAccountName],
    ["UPI", seller.upiId],
  ].filter(([, value]) => Boolean(value)) as [string, string][];

  if (!rows.length) return null;

  return (
    <div>
      <SectionLabel>Payment Details</SectionLabel>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11.5px]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-paper-muted">{label}</dt>
            {/* Monospace only where digits must be read exactly. */}
            <dd className={`font-medium text-paper-text ${/Name$|^Bank$/.test(label) ? "" : "font-mono"}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function TermsList({ terms }: { terms: string }) {
  // The list numbers itself, so a typed "1." or bullet is dropped.
  const items = listLines(terms);
  if (!items.length) return null;

  return (
    <div>
      <SectionLabel>Terms &amp; Conditions</SectionLabel>
      <ol className="mt-1.5 grid list-decimal gap-0.5 pl-4 text-[11px] leading-snug text-paper-muted">
        {items.map((item) => (
          <li key={item} className="pl-0.5">
            {item}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SignatureBlock({ seller }: { seller: Seller }) {
  return (
    <div className="flex flex-col items-center text-center">
      <SectionLabel>For {seller.name}</SectionLabel>
      <p className="mt-3 whitespace-nowrap font-display text-[19px] italic text-paper-text">Team {seller.name}</p>
      <div className="mt-1.5 w-full border-t border-paper-border pt-1 text-[11px] text-paper-muted">
        Authorised Signatory
      </div>
    </div>
  );
}

/** The navy band at the foot of the page, pinned to the bottom of the sheet. */
export function DocumentFooter({ seller }: { seller: Seller }) {
  const website = seller.website?.trim();
  const url = website ? (website.startsWith("http") ? website : `https://${website}`) : "";

  if (!seller.footerLine && !url) return null;

  return (
    <div className="mt-auto pt-5 paper-print:break-inside-avoid">
      <footer className="flex items-center justify-between gap-6 rounded-md bg-paper-brand px-5 py-3 text-paper-brand-ink">
        {seller.footerLine && (
          <p className="font-display text-[15px] font-semibold italic">{seller.footerLine}</p>
        )}
        {url && (
          <div className="flex shrink-0 items-center gap-3">
            <QrCode value={url} title={`QR code linking to ${url}`} className="size-12 rounded-sm" />
            <p className="text-[10.5px] leading-snug">
              Scan to visit
              <br />
              our website
            </p>
          </div>
        )}
      </footer>
    </div>
  );
}
