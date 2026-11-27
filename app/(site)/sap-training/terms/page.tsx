import type { Metadata } from "next";
import Link from "next/link";
import { LegalArticle } from "../legal-article";

export const metadata: Metadata = {
  title: "SAP Training Registration Terms",
  description: "The terms that apply when you register for MuForge SAP training.",
  alternates: { canonical: "/sap-training/terms" },
};

export default function SapTermsPage() {
  return (
    <LegalArticle eyebrow="Before you register" title="Registration terms" updated="27 November 2026">
      <p>
        By submitting a MuForge SAP training registration, you confirm that the information you
        give is accurate to the best of your knowledge and that you are allowed to share it.
      </p>
      <section>
        <h2>A registration is an enquiry</h2>
        <p>
          Your registration asks for information about SAP training. It is not an offer of
          admission, an enrolment confirmation, a payment receipt, a course guarantee or a promise of
          employment. MuForge may contact you using the details you provide to discuss it.
        </p>
      </section>
      <section>
        <h2>Your information</h2>
        <p>
          We handle your information as described in the{" "}
          <Link href="/sap-training/privacy">privacy information</Link>. Please keep your contact
          details up to date and do not submit another person’s information without their
          permission.
        </p>
      </section>
      <section>
        <h2>Programme details</h2>
        <p>
          Training availability, mode, schedules, system access, fees and other programme details
          are confirmed by MuForge. The admissions team will share them before you make any
          enrolment or payment decision.
        </p>
      </section>
      <section>
        <h2>Questions</h2>
        <p>
          For questions about these terms or your registration, use the{" "}
          <Link href="/contact">contact page</Link> or email{" "}
          <a href="mailto:sap@muforge.in">sap@muforge.in</a>.
        </p>
      </section>
    </LegalArticle>
  );
}
