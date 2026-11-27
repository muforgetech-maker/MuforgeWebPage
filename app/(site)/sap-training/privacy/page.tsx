import type { Metadata } from "next";
import Link from "next/link";
import { LegalArticle } from "../legal-article";

export const metadata: Metadata = {
  title: "SAP Training Registration Privacy",
  description: "How MuForge handles the information you give when you register for SAP training.",
  alternates: { canonical: "/sap-training/privacy" },
};

export default function SapPrivacyPage() {
  return (
    <LegalArticle eyebrow="Your information" title="Privacy information" updated="27 November 2026">
      <p>
        When you register for SAP training, MuForge collects what you enter in the form: your
        contact details, your education or work background, your SAP learning preferences, and how
        you heard about the programme.
      </p>
      <section>
        <h2>How we use it</h2>
        <p>
          We use your details to respond to your registration, understand what you want to learn,
          follow up about admission, and look at overall trends in where registrations come from.
          Registering does not confirm admission or payment.
        </p>
      </section>
      <section>
        <h2>Storage and access</h2>
        <p>
          Registrations are stored in MuForge’s database, hosted with Supabase. Only signed-in
          MuForge staff can see individual registrations; the public registration page cannot show
          anyone else’s details. We do not sell applicant information.
        </p>
      </section>
      <section>
        <h2>Retention and your choices</h2>
        <p>
          We keep registration details only as long as we need them for admission follow-up,
          business records and our legal obligations. To correct or remove your details, or to stop
          us contacting you, use the <Link href="/contact">contact page</Link> or email{" "}
          <a href="mailto:sap@muforge.in">sap@muforge.in</a>.
        </p>
      </section>
      <section>
        <h2>Security</h2>
        <p>
          Access to registrations is controlled by staff logins. To prevent abuse of the form, a
          one-way hash of your network address is kept for up to 24 hours and then deleted. A draft
          of your answers is saved in your own browser while you fill in the form and cleared when
          you submit. No online service can guarantee absolute security, so please don’t include
          sensitive information the form does not ask for.
        </p>
      </section>
    </LegalArticle>
  );
}
