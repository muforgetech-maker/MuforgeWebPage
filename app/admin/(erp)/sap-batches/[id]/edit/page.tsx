import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import { getBatch } from "@/lib/erp/data/sap-batches";
import { parseId } from "@/lib/erp/form";
import { BatchForm } from "../../batch-form";

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export const metadata: Metadata = { title: "Edit batch" };

export default async function EditBatchPage({ params }: PageProps<"/admin/sap-batches/[id]/edit">) {
  await requireRole("admin", "sap_teacher");
  const id = parseId((await params).id);
  const batch = id ? await getBatch(id) : null;
  if (!batch) notFound();

  return (
    <div className="max-w-3xl">
      <PageHeader title={`Edit ${batch.name}`} back={{ href: `/admin/sap-batches/${batch.id}`, label: batch.name }} />
      <BatchForm batch={batch} />
    </div>
  );
}
