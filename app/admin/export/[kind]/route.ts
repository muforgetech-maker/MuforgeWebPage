import { requireAdmin, requireRole } from "@/lib/erp/auth";
import { listExpenses } from "@/lib/erp/data/expenses";
import { invoiceRegister } from "@/lib/erp/data/invoices";
import { listPayments } from "@/lib/erp/data/payments";
import { exportSapApplicants, readSapFilters } from "@/lib/erp/data/sap-registrations";
import { todayIST } from "@/lib/erp/dates";
import { stateName } from "@/lib/erp/gst";
import { paiseToInput } from "@/lib/erp/money";
import { resolvePeriod } from "@/lib/erp/period";

/*
 * CSV downloads for an accountant or a spreadsheet. Signed-in admins only;
 * the period comes from the same ?period= / ?from=&to= as the pages.
 */

type Cell = string | number;

// Text that starts with = + - @ can run as a formula when the file is opened
// in Excel or Sheets. Prefixing an apostrophe keeps it as plain text.
function text(value: string) {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function toCsv(header: string[], rows: Cell[][]) {
  const escape = (cell: Cell) => {
    const value = String(cell);
    return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  };
  // The BOM tells Excel the file is UTF-8, so ₹ and non-Latin names survive.
  return `﻿${[header, ...rows].map((row) => row.map(escape).join(",")).join("\r\n")}\r\n`;
}

const money = (paise: number) => paiseToInput(paise);

export async function GET(request: Request, { params }: RouteContext<"/admin/export/[kind]">) {
  await requireAdmin();
  const { kind } = await params;
  const searchParams = Object.fromEntries(new URL(request.url).searchParams);
  const period = resolvePeriod(searchParams, todayIST(), "fy");

  let csv: string;
  if (kind === "invoices") {
    csv = toCsv(
      [
        "Invoice no", "Status", "Invoice date", "Due date", "Client", "Client GSTIN",
        "Place of supply", "Taxable value", "CGST", "SGST", "IGST", "Round off", "Total",
        "Paid", "Balance",
      ],
      (await invoiceRegister(period.from, period.to)).map((r) => {
        const isVoid = r.status === "void";
        return [
          r.number, isVoid ? "Void" : "Issued", r.issueDate, r.dueDate, text(r.clientName),
          r.clientGstin, `${r.placeOfSupply}-${stateName(r.placeOfSupply)}`,
          money(r.subtotalPaise), money(r.cgstPaise), money(r.sgstPaise), money(r.igstPaise),
          money(r.roundOffPaise), money(r.totalPaise), money(r.paidPaise),
          money(isVoid ? 0 : r.totalPaise - r.paidPaise),
        ];
      }),
    );
  } else if (kind === "payments") {
    csv = toCsv(
      ["Date", "Invoice no", "Client", "Method", "Reference", "Amount"],
      (await listPayments({ from: period.from, to: period.to })).map((p) => [
        p.paidOn, p.invoiceNumber, text(p.clientName), p.method, text(p.reference), money(p.amountPaise),
      ]),
    );
  } else if (kind === "expenses") {
    csv = toCsv(
      ["Date", "Category", "Description", "Paid to", "Method", "Reference", "Amount", "GST included"],
      (await listExpenses({ from: period.from, to: period.to })).map((e) => [
        e.spentOn, e.category, text(e.description), text(e.vendor), e.method, text(e.reference),
        money(e.amountPaise), money(e.gstPaise),
      ]),
    );
  } else if (kind === "sap-registrations") {
    // Applicants' personal details: administrators only, unlike the money
    // exports above, which accountants share.
    await requireRole("admin");
    // Filtered like the SAP Registrations list, not by accounting period.
    const yesNo = (value: boolean) => (value ? "Yes" : "No");
    csv = toCsv(
      [
        "Registration no", "Registered at", "Status", "Full name", "Date of birth", "Email", "Mobile",
        "WhatsApp", "City", "State", "Applicant type", "College", "Degree", "Specialisation",
        "Year of study", "Expected graduation", "Highest qualification", "Graduation year",
        "Currently working", "Job title", "Company", "Industry", "Work experience", "Other status",
        "Programme", "SAP experience", "SAP module", "SAP years", "SAP experience details",
        "Why SAP", "Training mode", "Batch timing", "Source", "Other source", "Referred by",
        "Privacy consent", "Terms consent", "Internal notes",
      ],
      (await exportSapApplicants(readSapFilters(searchParams))).map((a) => [
        a.registrationNumber, a.createdAt, a.enrollmentStatus, text(a.fullName), a.dateOfBirth,
        text(a.email), text(a.phone), text(a.whatsapp), text(a.city), text(a.state), a.applicantCategory,
        text(a.collegeName), text(a.degree), text(a.specialization), a.currentYear,
        a.expectedGraduationYear, text(a.highestQualification), a.graduationYear,
        a.applicantCategory === "Graduate" ? yesNo(a.currentlyWorking) : "", text(a.jobTitle),
        text(a.companyName), text(a.industry), a.workExperience, text(a.otherStatus), a.courseSelection,
        a.sapKnowledge, text(a.sapModule), a.sapExperienceYears, text(a.sapExperienceDescription),
        text(a.learningReason), a.trainingMode, a.batchTiming, a.marketingSource,
        text(a.otherSourceDescription), text(a.referralName), yesNo(a.privacyConsent),
        yesNo(a.termsConsent), text(a.adminNotes),
      ]),
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="muforge-sap-registrations-${todayIST()}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } else {
    return new Response("Unknown export.", { status: 404 });
  }

  const range = period.key === "all" ? "all-time" : `${period.from}-to-${period.to}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="muforge-${kind}-${range}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
