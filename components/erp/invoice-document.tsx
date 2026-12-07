import {
  DocumentFooter,
  DocumentHeader,
  DocumentTitle,
  ItemHead,
  NotesBlock,
  PaperSheet,
  PartyBlock,
  PaymentDetails,
  ServicesPanel,
  SignatureBlock,
  singleTaxRate,
  TaxSummary,
  taxRows,
  TermsList,
  TotalsBlock,
} from "@/components/erp/document-chrome";
import type { InvoiceDetail } from "@/lib/erp/data/invoices";
import { formatDate } from "@/lib/erp/dates";
import { formatAmount, formatQuantity } from "@/lib/erp/money";

/*
 * The invoice as an A4 document, identical on screen and on paper (see
 * PaperSheet). It uses the paper tokens, which stay light in dark mode,
 * because this is stationery rather than part of the website.
 *
 * Carries what a GST invoice needs: both GSTINs, a consecutive number, the
 * date, place of supply, SAC/HSN per line, taxable value, rate-wise tax
 * split into CGST/SGST or IGST, and the total in words. The tax summary and
 * totals are shared with the delivery challan (document-chrome.tsx).
 */
export function InvoiceDocument({ invoice }: { invoice: InvoiceDetail }) {
  const { seller, billTo } = invoice;
  const gst = invoice.gstRegistered;
  const rows = taxRows(invoice.items, invoice.taxMode);
  const taxPaise = invoice.cgstPaise + invoice.sgstPaise + invoice.igstPaise;
  const watermark = invoice.status === "draft" ? "DRAFT" : invoice.status === "void" ? "VOID" : null;
  const singleRateBp = singleTaxRate(invoice.items);

  return (
    <PaperSheet label={`Invoice ${invoice.number ?? "draft"}`} watermark={watermark}>
      <DocumentHeader seller={seller} />

      <DocumentTitle
        title={gst ? "Tax Invoice" : "Invoice"}
        subtitle={gst ? "GST Bill" : undefined}
        rows={[
          { label: "Invoice No", value: <span className="font-mono">{invoice.number ?? "Not yet issued"}</span> },
          { label: "Invoice Date", value: formatDate(invoice.issueDate) },
          { label: "Due Date", value: formatDate(invoice.dueDate) },
        ]}
      />

      <section className="mt-4 grid grid-cols-2 items-stretch gap-5">
        <PartyBlock title="Bill To" party={billTo} />
        <ServicesPanel seller={seller} />
      </section>

      {/* Line items. A long invoice continues onto a second page with this
          header row repeated, once FitToPage has shrunk it as far as is
          readable. */}
      <table className="mt-4 w-full border-collapse text-[12px]">
        <caption className="sr-only">Items billed on this invoice</caption>
        <thead>
          <tr className="bg-paper-brand text-paper-brand-ink">
            <ItemHead>S.No</ItemHead>
            <ItemHead>Description of Services</ItemHead>
            <ItemHead>HSN/SAC</ItemHead>
            <ItemHead align="right">Qty</ItemHead>
            <ItemHead align="right">Rate (₹)</ItemHead>
            <ItemHead align="right">Amount (₹)</ItemHead>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={item.id} className="border-b border-paper-border align-top paper-print:break-inside-avoid">
              <td className="w-10 px-3 py-2 tabular-nums text-paper-muted">{index + 1}</td>
              <td className="px-3 py-2 font-medium">{item.description}</td>
              <td className="px-3 py-2 font-mono text-[11.5px]">{item.sac || "—"}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">
                {formatQuantity(item.quantityMilli)}
                {item.unit && <span className="ml-1 font-sans text-paper-muted">{item.unit}</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{formatAmount(item.ratePaise)}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold tabular-nums">
                {formatAmount(item.amountPaise)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Tax summary and totals */}
      <section className="mt-4 grid grid-cols-2 items-start gap-5 paper-print:break-inside-avoid">
        {gst && rows.length > 0 ? (
          <TaxSummary rows={rows} totalTaxPaise={taxPaise} singleRateBp={singleRateBp} caption="Tax charged, by type and rate" />
        ) : (
          <p className="self-start text-[11.5px] text-paper-muted">
            {gst ? "No GST is chargeable on the items above." : "Not registered for GST, so no tax is charged on this invoice."}
          </p>
        )}

        <TotalsBlock
          subtotalLabel="Total Amount (Before Tax)"
          subtotalPaise={invoice.subtotalPaise}
          showTax={gst}
          taxPaise={taxPaise}
          singleRateBp={singleRateBp}
          roundOffPaise={invoice.roundOffPaise}
          totalLabel="Total Amount (₹)"
          totalPaise={invoice.totalPaise}
        />
      </section>

      {invoice.notes && <NotesBlock notes={invoice.notes} />}

      {/* Payment, terms and signature. Terms get the widest column, as the
          longest text. */}
      <section className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,0.75fr)] gap-5 border-t border-paper-border pt-4 paper-print:break-inside-avoid">
        <PaymentDetails seller={seller} />
        <TermsList terms={invoice.terms} />
        <SignatureBlock seller={seller} />
      </section>

      <DocumentFooter seller={seller} />
    </PaperSheet>
  );
}
