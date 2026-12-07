import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Mail, MessageCircle, Phone, Trash2 } from "lucide-react";
import { setApplicantBatch } from "@/app/admin/_actions/sap-batches";
import { removeSapApplicant, saveSapFollowUp } from "@/app/admin/_actions/sap-registrations";
import { ActionButton } from "@/components/erp/action-button";
import { DetailRow, PageHeader } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import { batchChoices, getApplicantBatchId } from "@/lib/erp/data/sap-batches";
import { getSapApplicant, type SapApplicant } from "@/lib/erp/data/sap-registrations";
import { formatDate, formatTimestamp } from "@/lib/erp/dates";
import { parseId } from "@/lib/erp/form";
import { isExperienced } from "@/lib/sap/registration";
import { StatusBadge } from "../status-badge";
import { BatchAssignForm } from "./batch-assign-form";
import { FollowUpForm, PrintButton } from "./follow-up-form";

async function loadApplicant(params: PageProps<"/admin/sap-registrations/[id]">["params"]) {
  const user = await requireRole("admin", "sap_trainer");
  const id = parseId((await params).id);
  return { user, applicant: id ? await getSapApplicant(id) : null };
}

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/admin/sap-registrations/[id]">): Promise<Metadata> {
  const { applicant } = await loadApplicant(params);
  return { title: applicant ? `${applicant.fullName} · ${applicant.registrationNumber}` : "SAP registration" };
}

/** A WhatsApp link from a typed number, assuming India when no code is given. */
function whatsappLink(number: string) {
  const digits = number.replace(/\D/g, "");
  const international = number.trim().startsWith("+") ? digits : digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${international}`;
}

function educationRows(a: SapApplicant): [string, ReactNode][] {
  switch (a.applicantCategory) {
    case "Currently Studying":
      return [
        ["College", a.collegeName],
        ["Degree", a.degree],
        ["Specialisation", a.specialization],
        ["Year of study", a.currentYear],
        ["Graduating", a.expectedGraduationYear],
      ];
    case "Graduate":
      return [
        ["Qualification", a.highestQualification],
        ["Degree", a.degree],
        ["Specialisation", a.specialization],
        ["College", a.collegeName],
        ["Graduated", a.graduationYear],
        ["Working now", a.currentlyWorking ? "Yes" : "No"],
        ...(a.currentlyWorking
          ? ([
              ["Job title", a.jobTitle],
              ["Company", a.companyName],
            ] as [string, ReactNode][])
          : []),
      ];
    case "Working Professional":
      return [
        ["Qualification", a.highestQualification],
        ["Degree", a.degree],
        ["Job title", a.jobTitle],
        ["Company", a.companyName],
        ["Industry", a.industry],
        ["Experience", a.workExperience],
      ];
    default:
      return [["Situation", <span key="s" className="whitespace-pre-line">{a.otherStatus}</span>]];
  }
}

export default async function SapApplicantPage({ params }: PageProps<"/admin/sap-registrations/[id]">) {
  const { user, applicant } = await loadApplicant(params);
  if (!applicant) notFound();
  const a = applicant;
  const whatsapp = a.whatsapp || a.phone;
  const batchId = await getApplicantBatchId(a.id);
  const choices = await batchChoices(batchId);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {a.fullName}
            <StatusBadge status={a.enrollmentStatus} />
          </span>
        }
        description={
          <>
            <span className="font-mono">{a.registrationNumber}</span> · registered {formatTimestamp(a.createdAt)}
          </>
        }
        back={{ href: "/admin/sap-registrations", label: "SAP Registrations" }}
        actions={
          <>
            <a href={whatsappLink(whatsapp)} target="_blank" rel="noreferrer" className="erp-button">
              <MessageCircle size={16} aria-hidden="true" />
              WhatsApp
            </a>
            <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className="erp-button-secondary">
              <Phone size={16} aria-hidden="true" />
              Call
            </a>
            <a href={`mailto:${a.email}`} className="erp-button-secondary">
              <Mail size={16} aria-hidden="true" />
              Email
            </a>
            <PrintButton />
            {/* Deleting a registration is for administrators only; see removeSapApplicant. */}
            {user.role === "admin" && (
              <ActionButton
                action={removeSapApplicant.bind(null, a.id)}
                confirmMessage={`Permanently delete ${a.fullName} (${a.registrationNumber})? This can’t be undone.`}
                className="erp-button-danger"
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete
              </ActionButton>
            )}
          </>
        }
      />

      {/* PageHeader is hidden in print; this stands in for it on paper. */}
      <div className="mb-6 hidden print:block">
        <p className="text-xs uppercase text-text-muted">MuForge SAP training · applicant profile</p>
        <h1 className="mt-1 text-2xl font-semibold">{a.fullName}</h1>
        <p className="text-sm">
          {a.registrationNumber} · registered {formatTimestamp(a.createdAt)} · {a.enrollmentStatus}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-6 md:grid-cols-2 md:items-start">
          <Section title="Contact">
            <DetailRow label="Email">
              <a href={`mailto:${a.email}`} className="erp-link">{a.email}</a>
            </DetailRow>
            <DetailRow label="Mobile"><span className="font-mono">{a.phone}</span></DetailRow>
            <DetailRow label="WhatsApp"><span className="font-mono">{a.whatsapp || "Same as mobile"}</span></DetailRow>
            <DetailRow label="Location">{a.city}, {a.state}</DetailRow>
            <DetailRow label="Date of birth">{formatDate(a.dateOfBirth)}</DetailRow>
          </Section>

          <Section title={a.applicantCategory}>
            {educationRows(a).map(([label, value]) => (
              <DetailRow key={label} label={label}>{value || "—"}</DetailRow>
            ))}
          </Section>

          <Section title="SAP learning path">
            <DetailRow label="Programme">{a.courseSelection}</DetailRow>
            <DetailRow label="Experience">{a.sapKnowledge}</DetailRow>
            {isExperienced(a.sapKnowledge) && (
              <>
                <DetailRow label="Module">{a.sapModule}</DetailRow>
                <DetailRow label="Years">{a.sapExperienceYears}</DetailRow>
                <DetailRow label="Details"><span className="whitespace-pre-line">{a.sapExperienceDescription}</span></DetailRow>
              </>
            )}
            <DetailRow label="Mode">{a.trainingMode}</DetailRow>
            <DetailRow label="Timing">{a.batchTiming}</DetailRow>
            <DetailRow label="Why SAP">
              <span className="whitespace-pre-line">{a.learningReason || "—"}</span>
            </DetailRow>
          </Section>

          <Section title="Source and consent">
            <DetailRow label="Heard via">{a.marketingSource}</DetailRow>
            {a.otherSourceDescription && <DetailRow label="Details">{a.otherSourceDescription}</DetailRow>}
            {a.referralName && <DetailRow label="Referred by">{a.referralName}</DetailRow>}
            <DetailRow label="Privacy">{a.privacyConsent ? "Accepted" : "Not accepted"}</DetailRow>
            <DetailRow label="Terms">{a.termsConsent ? "Accepted" : "Not accepted"}</DetailRow>
            <DetailRow label="Last updated">{formatTimestamp(a.updatedAt)}</DetailRow>
          </Section>

          {a.adminNotes && (
            <section className="hidden print:block md:col-span-2">
              <h2 className="text-sm font-semibold">Internal notes</h2>
              <p className="mt-1 whitespace-pre-line text-sm">{a.adminNotes}</p>
            </section>
          )}
        </div>

        <div className="grid gap-6">
          <FollowUpForm
            action={saveSapFollowUp.bind(null, a.id)}
            status={a.enrollmentStatus}
            notes={a.adminNotes}
          />
          <BatchAssignForm action={setApplicantBatch.bind(null, a.id)} batchId={batchId} choices={choices} />
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="erp-card p-5 print:break-inside-avoid print:border-0 print:p-0">
      <h2 className="text-sm font-semibold text-text">{title}</h2>
      <dl className="mt-2 divide-y divide-border">{children}</dl>
    </section>
  );
}
