import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { courseFromParam } from "@/lib/sap/registration";
import { SapRegistrationForm } from "./registration-form";

export const metadata: Metadata = {
  title: "Register for SAP Training",
  description:
    "Register for MuForge SAP FICO and SAP MM training. Tell us about your background and our admissions team will help you choose the right programme.",
  alternates: { canonical: "/sap-training/register" },
  openGraph: {
    title: "Register for SAP Training | MuForge",
    description:
      "Register for MuForge SAP FICO and SAP MM training. Our admissions team will help you choose the right programme.",
    url: "/sap-training/register",
    siteName: "MuForge",
    locale: "en_IN",
    type: "website",
  },
};

export default function SapRegisterPage({ searchParams }: PageProps<"/sap-training/register">) {
  return (
    <section className="py-section">
      <div className="section-shell grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="min-w-0">
          <Link
            href="/sap-training"
            className="mb-6 inline-flex items-center gap-1.5 rounded-control text-sm text-text-muted transition-colors duration-200 hover:text-text"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            SAP training
          </Link>
          <span className="eyebrow block">SAP training registration</span>
          <h1 className="mt-4 text-h1 font-semibold text-text">Your next chapter starts here.</h1>
          <p className="mt-4 max-w-measure text-text-muted">
            Five short steps, about three minutes. Tell us where you are now and what you want to
            learn, and our admissions team will get in touch to plan your SAP FICO or SAP MM path.
          </p>

          <div className="mt-10">
            {/* ?course= picks the programme, which makes this part per request. */}
            <Suspense fallback={<div className="h-[36rem] rounded-card border border-border bg-surface" aria-hidden="true" />}>
              <RegistrationEntry searchParams={searchParams} />
            </Suspense>
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28">
          <div className="rounded-card border border-border bg-surface-2 p-5">
            <h2 className="text-sm font-semibold text-text">What happens next</h2>
            <ol className="mt-3 space-y-3 text-sm text-text-muted">
              <li>1. You get a registration number straight away.</li>
              <li>2. Our admissions team calls or messages you.</li>
              <li>3. We talk through the programme, schedule and fees before you decide.</li>
            </ol>
          </div>
          <div className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-text">Prefer to talk first?</h2>
            <div className="mt-3 flex flex-col gap-2 text-sm">
              <a
                href="https://wa.me/919790261693"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-text-muted transition-colors duration-200 hover:text-ember"
              >
                <MessageCircle size={15} aria-hidden="true" />
                WhatsApp +91 97902 61693
              </a>
              <a
                href="mailto:sap@muforge.in"
                className="inline-flex items-center gap-2 text-text-muted transition-colors duration-200 hover:text-ember"
              >
                <Mail size={15} aria-hidden="true" />
                sap@muforge.in
              </a>
            </div>
          </div>
          <p className="flex items-start gap-2 px-1 text-xs text-text-muted">
            <ShieldCheck size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
            Your details are seen only by the MuForge admissions team.{" "}
            <Link href="/sap-training/privacy" className="underline underline-offset-4 hover:text-text">
              Privacy
            </Link>
          </p>
        </aside>
      </div>
    </section>
  );
}

async function RegistrationEntry({ searchParams }: Pick<PageProps<"/sap-training/register">, "searchParams">) {
  const params = await searchParams;
  return <SapRegistrationForm initialCourse={courseFromParam(params.course)} />;
}
