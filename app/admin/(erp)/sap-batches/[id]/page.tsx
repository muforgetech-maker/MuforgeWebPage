import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2, UserMinus, UsersRound } from "lucide-react";
import { addStudentsToBatch, removeBatch, removeStudentFromBatch } from "@/app/admin/_actions/sap-batches";
import { ActionButton } from "@/components/erp/action-button";
import { SeatMeter } from "@/components/erp/seat-meter";
import { DetailRow, EmptyState, PageHeader, TableCard } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import { batchCandidates, batchRoster, CANDIDATE_LIMIT, getBatch } from "@/lib/erp/data/sap-batches";
import { formatDate } from "@/lib/erp/dates";
import { parseId } from "@/lib/erp/form";
import { StatusBadge } from "../../sap-registrations/status-badge";
import { BatchStatusBadge } from "../batch-status-badge";
import { AddStudentsForm } from "./add-students-form";

async function loadBatch(params: PageProps<"/admin/sap-batches/[id]">["params"]) {
  const user = await requireRole("admin", "sap_trainer");
  const id = parseId((await params).id);
  return { user, batch: id ? await getBatch(id) : null };
}

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/admin/sap-batches/[id]">): Promise<Metadata> {
  const { batch } = await loadBatch(params);
  return { title: batch?.name ?? "SAP batch" };
}

export default async function SapBatchPage({ params }: PageProps<"/admin/sap-batches/[id]">) {
  const { user, batch } = await loadBatch(params);
  if (!batch) notFound();
  const accepting = batch.status === "Open" || batch.status === "Running";
  const [roster, candidates] = await Promise.all([
    batchRoster(batch.id),
    accepting ? batchCandidates(batch.course) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {batch.name}
            <BatchStatusBadge status={batch.status} />
          </span>
        }
        description={`${batch.course} · ${batch.timing} · ${batch.trainingMode}`}
        back={{ href: "/admin/sap-batches", label: "SAP Batches" }}
        actions={
          <>
            <Link href={`/admin/sap-batches/${batch.id}/edit`} className="erp-button-secondary">
              <Pencil size={16} aria-hidden="true" />
              Edit
            </Link>
            {/* Deleting a batch is for administrators only; see removeBatch. */}
            {user.role === "admin" && (
              <ActionButton
                action={removeBatch.bind(null, batch.id)}
                confirmMessage={
                  roster.length
                    ? `Delete ${batch.name}? Its ${roster.length} students stay registered but will be in no batch.`
                    : `Delete ${batch.name}?`
                }
                className="erp-button-danger"
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete
              </ActionButton>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-6">
          <section className="erp-card grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_16rem]">
            <dl className="divide-y divide-border">
              <DetailRow label="Starts">{formatDate(batch.startDate)}</DetailRow>
              <DetailRow label="Ends">{batch.endDate ? formatDate(batch.endDate) : "—"}</DetailRow>
              <DetailRow label="Timing">{batch.timing}</DetailRow>
              <DetailRow label="Mode">{batch.trainingMode}</DetailRow>
              {batch.notes && (
                <DetailRow label="Notes">
                  <span className="whitespace-pre-line">{batch.notes}</span>
                </DetailRow>
              )}
            </dl>
            <div>
              <h2 className="mb-3 text-sm font-semibold text-text">Seats</h2>
              <SeatMeter filled={batch.filled} capacity={batch.capacity} label={batch.name} size="lg" />
            </div>
          </section>

          <TableCard title={`Students (${roster.length})`}>
            {roster.length === 0 ? (
              <EmptyState
                icon={<UsersRound size={20} aria-hidden="true" />}
                title="No students yet"
                description={
                  accepting
                    ? "Tick registrants under Add students to give them a seat."
                    : `This batch is ${batch.status.toLowerCase()}. Set it to Open to add students.`
                }
              />
            ) : (
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Contact</th>
                    <th>Programme asked for</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <Link
                          href={`/admin/sap-registrations/${student.id}`}
                          className="font-medium text-text hover:text-ember"
                        >
                          {student.fullName}
                        </Link>
                        <p className="mt-0.5 font-mono text-xs text-text-muted">{student.registrationNumber}</p>
                      </td>
                      <td className="text-text-muted">
                        <span className="font-mono">{student.phone}</span>
                        <p className="mt-0.5 text-xs">{student.email}</p>
                      </td>
                      <td className="text-text-muted">{student.courseSelection}</td>
                      <td>
                        <StatusBadge status={student.enrollmentStatus} />
                      </td>
                      <td className="text-right">
                        <ActionButton
                          action={removeStudentFromBatch.bind(null, student.id)}
                          confirmMessage={`Take ${student.fullName} out of ${batch.name}? Their registration stays.`}
                          className="erp-button-secondary py-1.5"
                        >
                          <UserMinus size={15} aria-hidden="true" />
                          Remove
                        </ActionButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TableCard>
        </div>

        {accepting && (
          <AddStudentsForm
            action={addStudentsToBatch.bind(null, batch.id)}
            candidates={candidates}
            seatsLeft={Math.max(batch.capacity - batch.filled, 0)}
            truncated={candidates.length >= CANDIDATE_LIMIT}
          />
        )}
      </div>
    </>
  );
}
