/*
 * SAP training batches: the allowed values, shared by the batch form and the
 * Server Actions. Keep in step with the CHECK constraints in
 * supabase/migrations/0008_sap_batches.sql. Free of server-only imports.
 */

import type { SapCourse } from "@/lib/sap/registration";

export const batchCourses = ["SAP FICO", "SAP MM", "Both SAP FICO and SAP MM"] as const;

export const batchModes = ["Online", "Offline", "Hybrid"] as const;

export const batchSlots = ["Morning", "Afternoon", "Evening", "Weekend"] as const;

export const batchStatuses = ["Open", "Running", "Completed", "Cancelled"] as const;

/** Batches that still hold students: what "current batches" means. */
export const currentBatchStatuses = ["Open", "Running"] as const;

export type BatchCourse = (typeof batchCourses)[number];
export type BatchMode = (typeof batchModes)[number];
export type BatchSlot = (typeof batchSlots)[number];
export type BatchStatus = (typeof batchStatuses)[number];

export const MAX_BATCH_CAPACITY = 500;

/**
 * The applicant programmes a batch suits, for suggesting who to add. Anyone
 * who asked for guidance fits any batch.
 */
export function coursesForBatch(course: BatchCourse): SapCourse[] {
  if (course === "SAP FICO") return ["SAP FICO", "Both SAP FICO and SAP MM", "Need Course Guidance"];
  if (course === "SAP MM") return ["SAP MM", "Both SAP FICO and SAP MM", "Need Course Guidance"];
  return ["Both SAP FICO and SAP MM", "SAP FICO", "SAP MM", "Need Course Guidance"];
}
