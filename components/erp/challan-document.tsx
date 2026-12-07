import {
  DocumentFooter,
  DocumentHeader,
  DocumentTitle,
  ItemHead,
  NotesBlock,
  PaperSheet,
  PartyBlock,
  SectionLabel,
  ServicesPanel,
  SignatureBlock,
  singleTaxRate,
  TaxSummary,
  taxRows,
  TermsList,
  TotalsBlock,
} from "@/components/erp/document-chrome";
import type { ChallanDetail } from "@/lib/erp/data/challans";
import { formatDate } from "@/lib/erp/dates";
import { formatAmount, formatQuantity } from "@/lib/erp/money";

/*
 * The delivery challan as an A4 document, on the same stationery as the
 * invoice so the two read as one set.
 *
 * Rule 55 wants: a consecutive serial number and date, both parties' names,
 * addresses and GSTINs, a description with HSN/SAC and quantity, the taxable
 * value, the tax rate and amount (CGST + SGST, or IGST) where the movement
 * is a supply, the place of supply and a signature. The tax summary and
 * totals are the invoice's own, so the two documents state the same figures
 * the same way. It is still not a tax invoice, and says so: the tax is
 * charged on the invoice that follows.
 *
 * A challan saved before tax was shown on challans has tax mode "none" and
 * prints as it always did, with the value alone.
 */
export function ChallanDocument({ challan }: { challan: ChallanDetail }) {
  const { seller, billTo } = challan;
  const watermark = challan.status === "draft" ? "DRAFT" : challan.status === "cancelled" ? "CANCELLED" : null;
  const totalQuantityMilli = challan.items.reduce((sum, item) => sum + item.quantityMilli, 0);
  const taxed = challan.taxMode !== "none";
  const rows = taxRows(challan.items, challan.taxMode);
  const taxPaise = challan.cgstPaise + challan.sgstPaise + challan.igstPaise;
  const singleRateBp = singleTaxRate(challan.items);

  return (
    <PaperSheet label={`Delivery challan ${challan.number ?? "draft"}`} watermark={watermark}>
      <DocumentHeader seller={seller} />

      <DocumentTitle
        title="Delivery Challan"
        subtitle="Not a tax invoice"
        rows={[
          { label: "Challan No", value: <span className="font-mono">{challan.number ?? "Not yet issued"}</span> },
          { label: "Challan Date", value: formatDate(challan.challanDate) },
          { label: "Reason", value: challan.reason },
          { label: "Place of Supply", value: challan.placeOfSupply },
          ...(challan.vehicleNumber
            ? [{ label: "Vehicle No", value: <span className="font-mono">{challan.vehicleNumber}</span> }]
            : []),
          ...(challan.dispatchThrough ? [{ label: "Dispatched Through", value: challan.dispatchThrough }] : []),
        ]}
      />

      <section className="mt-4 grid grid-cols-2 items-stretch gap-5">
        <PartyBlock title="Consignee" party={billTo} />
        <ServicesPanel seller={seller} />
      </section>

      {challan.shipTo && (
        <section className="mt-4 rounded-md border border-paper-border px-4 py-3">
          <SectionLabel>Deliver To</SectionLabel>
          <p className="mt-1 whitespace-pre-line text-[11.5px] text-paper-text">{challan.shipTo}</p>
        </section>
      )}

      <table className="mt-4 w-full border-collapse text-[12px]">
        <caption className="sr-only">Items in this consignment</caption>
        <thead>
          <tr className="bg-paper-brand text-paper-brand-ink">
            <ItemHead>S.No</ItemHead>
            <ItemHead>Description of Goods</ItemHead>
            <ItemHead>HSN/SAC</ItemHead>
            <ItemHead align="right">Qty</ItemHead>
            <ItemHead align="right">Rate (₹)</ItemHead>
            <ItemHead align="right">{taxed ? "Taxable Value (₹)" : "Value (₹)"}</ItemHead>
          </tr>
        </thead>
        <tbody>
          {challan.items.map((item, index) => (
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
        <tfoot>
          <tr className="font-semibold">
            <td colSpan={3} className="px-3 py-2">Total</td>
            <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{formatQuantity(totalQuantityMilli)}</td>
            <td />
            <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{formatAmount(challan.totalValuePaise)}</td>
          </tr>
        </tfoot>
      </table>

      {/* Tax summary and totals: the invoice's own blocks */}
      <section className="mt-4 grid grid-cols-2 items-start gap-5 paper-print:break-inside-avoid">
        {taxed && rows.length > 0 ? (
          <TaxSummary rows={rows} totalTaxPaise={taxPaise} singleRateBp={singleRateBp} caption="Tax on this consignment, by type and rate" />
        ) : (
          <p className="self-start text-[11.5px] text-paper-muted">
            {taxed ? "No GST applies to the items above." : "No GST is shown on this challan."}
          </p>
        )}

        <TotalsBlock
          subtotalLabel={taxed ? "Value Before Tax" : "Value of Goods"}
          subtotalPaise={challan.totalValuePaise}
          showTax={taxed}
          taxPaise={taxPaise}
          singleRateBp={singleRateBp}
          roundOffPaise={challan.roundOffPaise}
          totalLabel={taxed ? "Total Value incl. GST (₹)" : "Value of Consignment (₹)"}
          totalPaise={challan.totalPaise}
        />
      </section>

      <p className="mt-3 text-[11px] text-paper-muted">
        This is a delivery challan, not a tax invoice.{" "}
        {taxed
          ? "The GST above is shown as GST rules require for goods moving for supply; it is charged on the invoice raised against this delivery."
          : "GST, where it applies, is charged on the invoice raised against this delivery."}
      </p>

      {challan.notes && <NotesBlock notes={challan.notes} />}

      <section className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,0.75fr)] gap-5 border-t border-paper-border pt-4 paper-print:break-inside-avoid">
        <div>
          <SectionLabel>Received in Good Condition</SectionLabel>
          <div className="mt-10 border-t border-paper-border pt-1 text-[11px] text-paper-muted">
            Consignee’s name and signature
          </div>
        </div>
        <TermsList terms={challan.terms} />
        <SignatureBlock seller={seller} />
      </section>

      <DocumentFooter seller={seller} />
    </PaperSheet>
  );
}
