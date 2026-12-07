import type { Metadata } from "next";
import { PageHeader } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import { BatchForm } from "../batch-form";

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export const metadata: Metadata = { title: "New batch" };

export default async function NewBatchPage() {
  await requireRole("admin", "sap_teacher");
  return (
    <div className="max-w-3xl">
      <PageHeader title="New batch" back={{ href: "/admin/sap-batches", label: "SAP Batches" }} />
      <BatchForm />
    </div>
  );
}
