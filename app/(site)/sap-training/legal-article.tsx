import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

/** Layout for the SAP registration privacy and terms pages. */
export function LegalArticle({
  eyebrow,
  title,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <section className="py-section">
      <article className="section-shell max-w-3xl">
        <Link
          href="/sap-training/register"
          className="mb-6 inline-flex items-center gap-1.5 rounded-control text-sm text-text-muted transition-colors duration-200 hover:text-text"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          SAP training registration
        </Link>
        <span className="eyebrow block">{eyebrow}</span>
        <h1 className="mt-4 text-h1 font-semibold text-text">{title}</h1>
        <p className="mt-3 text-sm text-text-muted">For MuForge SAP training registration · Updated {updated}</p>
        <div className="mt-10 space-y-8 text-base text-text-muted [&_a]:font-semibold [&_a]:text-ember [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-h3 [&_h2]:font-semibold [&_h2]:text-text [&_section>p]:mt-2">
          {children}
        </div>
      </article>
    </section>
  );
}
