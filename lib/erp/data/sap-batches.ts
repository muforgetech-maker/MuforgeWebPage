import "server-only";
import { all, audit, insert, one, run, transaction } from "@/lib/erp/db";
import {
  coursesForBatch,
  type BatchCourse,
  type BatchMode,
  type BatchSlot,
  type BatchStatus,
} from "@/lib/sap/batches";
import type { EnrollmentStatus, SapCourse } from "@/lib/sap/registration";

/*
 * SAP training batches and who is in them. A seat is filled when an
 * applicant's batch_id points at the batch; the capacity is enforced here,
 * inside a transaction that locks the batch row, so two people placing
 * students at once cannot overfill it. Every caller has already checked the
 * signed-in user's role.
 */

export type BatchInput = {
  name: string;
  course: BatchCourse;
  trainingMode: BatchMode;
  timing: BatchSlot;
  startDate: string;
  endDate: string;
  capacity: number;
  status: BatchStatus;
  notes: string;
};

export type Batch = BatchInput & {
  id: number;
  filled: number;
  createdAt: string;
  updatedAt: string;
};

export type BatchStudent = {
  id: number;
  registrationNumber: string;
  fullName: string;
  email: string;
  phone: string;
  courseSelection: SapCourse;
  enrollmentStatus: EnrollmentStatus;
};

export class BatchError extends Error {}

const BATCH_COLUMNS = `
  b.id, b.name, b.course, b.training_mode AS "trainingMode", b.timing,
  b.start_date AS "startDate", b.end_date AS "endDate", b.capacity, b.status, b.notes,
  b.created_at AS "createdAt", b.updated_at AS "updatedAt",
  (SELECT COUNT(*) FROM sap_applicants a WHERE a.batch_id = b.id) AS filled`;

const STUDENT_COLUMNS = `
  id, registration_number AS "registrationNumber", full_name AS "fullName", email, phone,
  course_selection AS "courseSelection", enrollment_status AS "enrollmentStatus"`;

/** Open and running batches first, then the rest; newest start first within each. */
export async function listBatches(): Promise<Batch[]> {
  return await all<Batch>(
    `SELECT ${BATCH_COLUMNS} FROM sap_batches b
      ORDER BY CASE b.status WHEN 'Running' THEN 0 WHEN 'Open' THEN 1 WHEN 'Completed' THEN 2 ELSE 3 END,
               b.start_date DESC, b.id DESC`,
  );
}

export async function getBatch(id: number): Promise<Batch | null> {
  return (await one<Batch>(`SELECT ${BATCH_COLUMNS} FROM sap_batches b WHERE b.id = ?`, id)) ?? null;
}

export async function batchRoster(batchId: number): Promise<BatchStudent[]> {
  return await all<BatchStudent>(
    `SELECT ${STUDENT_COLUMNS} FROM sap_applicants WHERE batch_id = ? ORDER BY lower(full_name), id`,
    batchId,
  );
}

export const CANDIDATE_LIMIT = 200;

/**
 * Applicants in no batch who suit this one: a matching programme, and not
 * marked Not Interested. Enrolled and interested people come first, since
 * they are the ones ready for a seat.
 */
export async function batchCandidates(course: BatchCourse): Promise<BatchStudent[]> {
  return await all<BatchStudent>(
    `SELECT ${STUDENT_COLUMNS} FROM sap_applicants
      WHERE batch_id IS NULL
        AND enrollment_status <> 'Not Interested'
        AND course_selection = ANY(@courses)
      ORDER BY CASE enrollment_status WHEN 'Enrolled' THEN 0 WHEN 'Interested' THEN 1 ELSE 2 END,
               created_at DESC, id DESC
      LIMIT ${CANDIDATE_LIMIT}`,
    { courses: coursesForBatch(course) },
  );
}

/** Headline figures for the batches page. */
export async function batchMetrics() {
  const row = await one<Record<string, number>>(
    `SELECT
       (SELECT COUNT(*) FROM sap_batches WHERE status IN ('Open', 'Running')) AS "current",
       (SELECT COALESCE(SUM(capacity), 0) FROM sap_batches WHERE status IN ('Open', 'Running')) AS "seats",
       (SELECT COUNT(*) FROM sap_applicants a JOIN sap_batches b ON b.id = a.batch_id
         WHERE b.status IN ('Open', 'Running')) AS "filled",
       (SELECT COUNT(*) FROM sap_applicants
         WHERE batch_id IS NULL AND enrollment_status = 'Enrolled') AS "enrolledUnplaced"`,
  );
  return {
    current: row?.current ?? 0,
    seats: row?.seats ?? 0,
    filled: row?.filled ?? 0,
    enrolledUnplaced: row?.enrolledUnplaced ?? 0,
  };
}

/** Batches to offer when placing one applicant: every current one, plus their own. */
export async function batchChoices(includeId: number | null) {
  return await all<Pick<Batch, "id" | "name" | "status" | "capacity" | "filled">>(
    `SELECT b.id, b.name, b.status, b.capacity,
            (SELECT COUNT(*) FROM sap_applicants a WHERE a.batch_id = b.id) AS filled
       FROM sap_batches b
      WHERE b.status IN ('Open', 'Running') OR b.id = ?
      ORDER BY b.start_date DESC, b.id DESC`,
    includeId ?? 0,
  );
}

export async function getApplicantBatchId(applicantId: number) {
  const row = await one<{ batchId: number | null }>(
    `SELECT batch_id AS "batchId" FROM sap_applicants WHERE id = ?`,
    applicantId,
  );
  return row?.batchId ?? null;
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

const BATCH_PARAMS = `@name, @course, @trainingMode, @timing, @startDate, @endDate, @capacity, @status, @notes`;

export async function createBatch(userId: number, input: BatchInput) {
  return await transaction(async () => {
    const id = await insert(
      `INSERT INTO sap_batches (name, course, training_mode, timing, start_date, end_date, capacity, status, notes)
       VALUES (${BATCH_PARAMS})`,
      input,
    );
    await audit(userId, "create", "sap_batch", id, input.name);
    return id;
  });
}

export async function updateBatch(userId: number, id: number, input: BatchInput) {
  await transaction(async () => {
    const before = await one<{ filled: number }>(
      `SELECT (SELECT COUNT(*) FROM sap_applicants WHERE batch_id = b.id) AS filled
         FROM sap_batches b WHERE b.id = ? FOR UPDATE`,
      id,
    );
    if (!before) throw new BatchError("This batch no longer exists.");
    if (input.capacity < before.filled) {
      throw new BatchError(
        `${before.filled} students are already in this batch. Move some out before lowering the seats below that.`,
      );
    }
    await run(
      `UPDATE sap_batches SET name = @name, course = @course, training_mode = @trainingMode, timing = @timing,
              start_date = @startDate, end_date = @endDate, capacity = @capacity, status = @status,
              notes = @notes, updated_at = erp_now()
        WHERE id = @id`,
      { ...input, id },
    );
    await audit(userId, "update", "sap_batch", id, input.name);
  });
}

/** Deletes a batch; its students go back to the unassigned pool. */
export async function deleteBatch(userId: number, id: number) {
  return await transaction(async () => {
    const row = await one<{ name: string; filled: number }>(
      `SELECT name, (SELECT COUNT(*) FROM sap_applicants WHERE batch_id = b.id) AS filled
         FROM sap_batches b WHERE b.id = ?`,
      id,
    );
    if (!row) return false;
    await run("DELETE FROM sap_batches WHERE id = ?", id);
    await audit(userId, "delete", "sap_batch", id, `${row.name} (${row.filled} students unassigned)`);
    return true;
  });
}

/**
 * Places applicants in a batch, moving them out of any other. Refuses the
 * whole change if it would take the batch past its seats.
 */
export async function assignToBatch(userId: number, batchId: number, applicantIds: number[]) {
  const ids = [...new Set(applicantIds)];
  if (ids.length === 0) return 0;

  return await transaction(async () => {
    // FOR UPDATE: a second assignment to this batch waits until this one commits.
    const batch = await one<{ name: string; capacity: number; status: BatchStatus }>(
      "SELECT name, capacity, status FROM sap_batches WHERE id = ? FOR UPDATE",
      batchId,
    );
    if (!batch) throw new BatchError("This batch no longer exists.");
    if (batch.status === "Completed" || batch.status === "Cancelled") {
      throw new BatchError(`This batch is ${batch.status.toLowerCase()}. Reopen it to add students.`);
    }

    const moving = await all<{ id: number; number: string; from: number | null }>(
      `SELECT id, registration_number AS number, batch_id AS "from"
         FROM sap_applicants WHERE id = ANY(@ids) AND batch_id IS DISTINCT FROM @batchId`,
      { ids, batchId },
    );
    if (moving.length === 0) return 0;

    const filled =
      (await one<{ n: number }>("SELECT COUNT(*) AS n FROM sap_applicants WHERE batch_id = ?", batchId))?.n ?? 0;
    const free = batch.capacity - filled;
    if (moving.length > free) {
      throw new BatchError(
        free <= 0
          ? `${batch.name} is full (${batch.capacity} seats). Add seats to the batch first.`
          : `${batch.name} has ${free} ${free === 1 ? "seat" : "seats"} left, but ${moving.length} students were chosen.`,
      );
    }

    await run(
      "UPDATE sap_applicants SET batch_id = @batchId, updated_at = erp_now() WHERE id = ANY(@ids)",
      { batchId, ids: moving.map((row) => row.id) },
    );
    for (const row of moving) {
      await audit(userId, row.from ? "move" : "assign", "sap_applicant", row.id, `${row.number} → ${batch.name}`);
    }
    return moving.length;
  });
}

/** Takes an applicant out of their batch, freeing the seat. */
export async function removeFromBatch(userId: number, applicantId: number) {
  await transaction(async () => {
    const row = await one<{ number: string; batch: string | null }>(
      `SELECT a.registration_number AS number, b.name AS batch
         FROM sap_applicants a LEFT JOIN sap_batches b ON b.id = a.batch_id
        WHERE a.id = ?`,
      applicantId,
    );
    if (!row?.batch) return;
    await run("UPDATE sap_applicants SET batch_id = NULL, updated_at = erp_now() WHERE id = ?", applicantId);
    await audit(userId, "unassign", "sap_applicant", applicantId, `${row.number} out of ${row.batch}`);
  });
}
