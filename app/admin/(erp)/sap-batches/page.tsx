import type { Metadata } from "next";
import Link from "next/link";
import { Plus, UsersRound } from "lucide-react";
import { SeatMeter } from "@/components/erp/seat-meter";
import { EmptyState, PageHeader, StatTile, TableCard } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import { batchMetrics, listBatches } from "@/lib/erp/data/sap-batches";
import { formatDate } from "@/lib/erp/dates";
import { BatchStatusBadge } from "./batch-status-badge";

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export const metadata: Metadata = { title: "SAP Batches" };

export default async function SapBatchesPage() {
  await requireRole("admin", "sap_teacher");
  const [batches, metrics] = await Promise.all([listBatches(), batchMetrics()]);
  const free = Math.max(metrics.seats - metrics.filled, 0);

  return (
    <>
      <PageHeader
        title="SAP Batches"
        description={
          <>
            Each run of a course and how many of its seats are filled. Students come from{" "}
            <Link href="/admin/sap-registrations" className="erp-link">
              SAP Registrations
            </Link>
            .
          </>
        }
        actions={
          <Link href="/admin/sap-batches/new" className="erp-button">
            <Plus size={16} aria-hidden="true" />
            New batch
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Current batches" value={metrics.current} detail="Open or running" />
        <StatTile
          label="Seats filled"
          value={`${metrics.filled} / ${metrics.seats}`}
          detail="Across current batches"
          tone={metrics.filled ? "steel" : "default"}
        />
        <StatTile label="Seats left" value={free} detail="Across current batches" />
        <StatTile
          label="Enrolled, no batch"
          value={metrics.enrolledUnplaced}
          detail={metrics.enrolledUnplaced ? "Waiting for a seat" : "Everyone enrolled is placed"}
        />
      </div>

      <div className="mt-6">
        <TableCard>
          {batches.length === 0 ? (
            <EmptyState
              icon={<UsersRound size={20} aria-hidden="true" />}
              title="No batches yet"
              description="Create a batch for each run of a course, then add registered students to it."
              action={
                <Link href="/admin/sap-batches/new" className="erp-button">
                  <Plus size={16} aria-hidden="true" />
                  New batch
                </Link>
              }
            />
          ) : (
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Programme</th>
                  <th>Schedule</th>
                  <th className="w-56">Seats</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      <Link href={`/admin/sap-batches/${batch.id}`} className="font-medium text-text hover:text-ember">
                        {batch.name}
                      </Link>
                    </td>
                    <td className="text-text-muted">{batch.course}</td>
                    <td className="whitespace-nowrap text-text-muted">
                      {formatDate(batch.startDate)}
                      {batch.endDate && ` – ${formatDate(batch.endDate)}`}
                      <p className="mt-0.5 text-xs">
                        {batch.timing} · {batch.trainingMode}
                      </p>
                    </td>
                    <td className="min-w-44">
                      <SeatMeter filled={batch.filled} capacity={batch.capacity} label={batch.name} />
                    </td>
                    <td>
                      <BatchStatusBadge status={batch.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>
      </div>
    </>
  );
}
