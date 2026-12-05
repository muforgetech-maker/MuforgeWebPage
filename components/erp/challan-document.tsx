import {
  DocumentFooter,
  DocumentHeader,
  DocumentTitle,
  PartyBlock,
  ServicesPanel,
  SignatureBlock,
  singleTaxRate,
  TaxSummary,
  taxRows,
  TermsList,
  TotalsBlock,
} from "@/components/erp/document-chrome";
import { FitToPage } from "@/components/erp/fit-to-page";
import type { ChallanDetail } from "@/lib/erp/data/challans";
import { formatDate } from "@/lib/erp/dates";
import { formatAmount, formatQuantity } from "@/lib/erp/money";

/*
 * The delivery challan as a document, on the same stationery as the invoice
 * so the two read as one set.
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
  const watermark =
    challan.status === "draft" ? "DRAFT" : challan.status === "cancelled" ? "CANCELLED" : null;
  const totalQuantityMilli = challan.items.reduce((sum, item) => sum + item.quantityMilli, 0);
  const taxed = challan.taxMode !== "none";
  const rows = taxRows(challan.items, challan.taxMode);
  const taxPaise = challan.cgstPaise + challan.sgstPaise + challan.igstPaise;
  const singleRateBp = singleTaxRate(challan.items);

  return (
    <article
      aria-label={`Delivery challan ${challan.number ?? "draft"}`}
      className="paper-document relative mx-auto w-full max-w-[52rem] overflow-hidden rounded-card border border-border bg-paper p-6 text-[13px] leading-relaxed text-paper-text shadow-1 sm:p-10 paper-print:max-w-none paper-print:rounded-none paper-print:border-0 paper-print:p-0 paper-print:text-[12px] paper-print:leading-normal paper-print:shadow-none"
    >
      {watermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span className="-rotate-[24deg] select-none font-display text-[6rem] font-bold tracking-widest text-paper-border opacity-60 sm:text-[8rem]">
            {watermark}
          </span>
        </div>
      )}

      <FitToPage />
      <div className="relative">
        <DocumentHeader seller={seller} />

        <DocumentTitle
          title="Delivery Challan"
          subtitle="Not a tax invoice"
          rows={[
            {
              label: "Challan No",
              value: <span className="font-mono">{challan.number ?? "Not yet issued"}</span>,
            },
            { label: "Challan Date", value: formatDate(challan.challanDate) },
            { label: "Reason", value: challan.reason },
            { label: "Place of Supply", value: challan.placeOfSupply },
            ...(challan.vehicleNumber
              ? [
                  {
                    label: "Vehicle No",
                    value: <span className="font-mono">{challan.vehicleNumber}</span>,
                  },
                ]
              : []),
            ...(challan.dispatchThrough
              ? [{ label: "Dispatched Through", value: challan.dispatchThrough }]
              : []),
          ]}
        />

        <section className="mt-8 grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] paper-print:mt-4 paper-print:gap-5">
          <PartyBlock title="Consignee" party={billTo} />
          <ServicesPanel seller={seller} />
        </section>

        {challan.shipTo && (
          <section className="mt-5 rounded-card border border-paper-border p-4">
            <h3 className="text-sm font-semibold text-paper-text">Deliver To</h3>
            <p className="mt-1 whitespace-pre-line text-xs text-paper-muted">{challan.shipTo}</p>
          </section>
        )}

        {/* Items */}
        <table className="mt-8 w-full border-collapse text-xs paper-print:mt-4">
          <caption className="sr-only">Items in this consignment</caption>
          <thead>
            <tr className="bg-paper-brand text-paper-brand-ink paper-print:[&>th]:py-2">
              <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                S.No
              </th>
              <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                Description of Goods
              </th>
              <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                HSN/SAC
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Qty
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Rate (₹)
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                {taxed ? "Taxable Value (₹)" : "Value (₹)"}
              </th>
            </tr>
          </thead>
          <tbody>
            {challan.items.map((item, index) => (
              <tr key={item.id} className="border-b border-paper-border align-top paper-print:break-inside-avoid paper-print:[&>td]:py-1.5">
                <td className="px-3 py-3 tabular-nums text-paper-muted">{index + 1}</td>
                <td className="px-3 py-3 font-medium">{item.description}</td>
                <td className="px-3 py-3 font-mono">{item.sac || "—"}</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">
                  {formatQuantity(item.quantityMilli)}
                  {item.unit && <span className="ml-1 text-paper-muted">{item.unit}</span>}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">
                  {formatAmount(item.ratePaise)}
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">
                  {formatAmount(item.amountPaise)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td colSpan={3} className="px-3 py-2.5">
                Total
              </td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                {formatQuantity(totalQuantityMilli)}
              </td>
              <td />
              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                {formatAmount(challan.totalValuePaise)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Tax summary and totals: the invoice's own blocks */}
        <section className="mt-6 grid gap-6 sm:grid-cols-2 sm:items-start paper-print:mt-4 paper-print:break-inside-avoid">
          {taxed && rows.length > 0 ? (
            <TaxSummary
              rows={rows}
              totalTaxPaise={taxPaise}
              singleRateBp={singleRateBp}
              caption="Tax on this consignment, by type and rate"
            />
          ) : (
            <p className="self-start text-xs text-paper-muted">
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

        <p className="mt-4 text-xs text-paper-muted">
          This is a delivery challan, not a tax invoice.{" "}
          {taxed
            ? "The GST above is shown as GST rules require for goods moving for supply; it is charged on the invoice raised against this delivery."
            : "GST, where it applies, is charged on the invoice raised against this delivery."}
        </p>

        {challan.notes && (
          <p className="mt-6 whitespace-pre-line border-t border-paper-border pt-4 text-xs text-paper-muted paper-print:mt-4 paper-print:pt-3">
            {challan.notes}
          </p>
        )}

        <section className="mt-6 grid gap-6 border-t border-paper-border pt-5 sm:grid-cols-[minmax(0,0.95fr)_minmax(0,1.6fr)_minmax(0,0.75fr)] paper-print:mt-4 paper-print:gap-5 paper-print:break-inside-avoid paper-print:pt-4">
          <div>
            <h3 className="text-sm font-semibold text-paper-text">Received in Good Condition</h3>
            <div className="mt-10 border-t border-paper-border pt-1.5 text-xs text-paper-muted">
              Consignee’s name and signature
            </div>
          </div>
          <TermsList terms={challan.terms} />
          <SignatureBlock seller={seller} />
        </section>

        <DocumentFooter seller={seller} />
      </div>
    </article>
  );
}
