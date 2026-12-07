import "server-only";
import { createHash } from "node:crypto";
import { all, audit, one, run, transaction } from "@/lib/erp/db";
import { isValidISODate } from "@/lib/erp/dates";
import {
  applicantCategories,
  enrollmentStatuses,
  marketingSources,
  sapCourses,
  sapKnowledgeLevels,
  type EnrollmentStatus,
  type SapRegistrationInput,
} from "@/lib/sap/registration";

/*
 * SAP training registrations. Applicants create them from the public site
 * (no login); everything else is the admissions team in the ERP, and every
 * caller of those functions has already passed requireRole() for an
 * administrator or SAP teacher (deleting, exporting: administrators only).
 */

export type SapApplicant = SapRegistrationInput & {
  id: number;
  registrationNumber: string;
  enrollmentStatus: EnrollmentStatus;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
};

export type SapApplicantListRow = Pick<
  SapApplicant,
  | "id"
  | "registrationNumber"
  | "fullName"
  | "email"
  | "phone"
  | "applicantCategory"
  | "courseSelection"
  | "sapKnowledge"
  | "marketingSource"
  | "enrollmentStatus"
  | "createdAt"
> & { batchName: string | null };

const COLUMNS = `
  id, registration_number AS "registrationNumber", full_name AS "fullName",
  date_of_birth AS "dateOfBirth", email, phone, whatsapp, city, state,
  applicant_category AS "applicantCategory", college_name AS "collegeName", degree,
  specialization, current_year AS "currentYear",
  expected_graduation_year AS "expectedGraduationYear",
  highest_qualification AS "highestQualification", graduation_year AS "graduationYear",
  currently_working AS "currentlyWorking", job_title AS "jobTitle",
  company_name AS "companyName", industry, work_experience AS "workExperience",
  other_status AS "otherStatus", course_selection AS "courseSelection",
  sap_knowledge AS "sapKnowledge", sap_module AS "sapModule",
  sap_experience_years AS "sapExperienceYears",
  sap_experience_description AS "sapExperienceDescription",
  learning_reason AS "learningReason", training_mode AS "trainingMode",
  batch_timing AS "batchTiming", marketing_source AS "marketingSource",
  other_source_description AS "otherSourceDescription", referral_name AS "referralName",
  privacy_consent AS "privacyConsent", terms_consent AS "termsConsent",
  enrollment_status AS "enrollmentStatus", admin_notes AS "adminNotes",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

type ApplicantRow = Omit<SapApplicant, "currentlyWorking" | "privacyConsent" | "termsConsent"> & {
  currentlyWorking: number;
  privacyConsent: number;
  termsConsent: number;
};

const toApplicant = (row: ApplicantRow): SapApplicant => ({
  ...row,
  currentlyWorking: row.currentlyWorking === 1,
  privacyConsent: row.privacyConsent === 1,
  termsConsent: row.termsConsent === 1,
});

/** The registration date in India, from a UTC ISO timestamp column. */
const IST_DAY = `to_char(created_at::timestamptz AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`;

// ---------------------------------------------------------------------------
// Public registration
// ---------------------------------------------------------------------------

const RATE_WINDOW_MS = 60_000;
const MAX_ATTEMPTS_PER_WINDOW = 5;

/**
 * Counts a registration attempt from this address and says whether it is
 * allowed: five a minute per address, enough for a few people sharing one
 * college network, not enough to flood the table.
 */
export async function consumeRegistrationAttempt(ip: string) {
  const ipHash = createHash("sha256").update(`sap-registration:${ip}`).digest("hex");
  const now = Date.now();
  await run("DELETE FROM sap_registration_attempts WHERE at_ms < ?", now - 24 * 3_600_000);
  const recent = await one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sap_registration_attempts WHERE ip_hash = ? AND at_ms > ?",
    ipHash,
    now - RATE_WINDOW_MS,
  );
  if ((recent?.n ?? 0) >= MAX_ATTEMPTS_PER_WINDOW) return false;
  await run("INSERT INTO sap_registration_attempts (ip_hash, at_ms) VALUES (?, ?)", ipHash, now);
  return true;
}

export type CreateResult = { ok: true; registrationNumber: string } | { ok: false; reason: "duplicate" };

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

/** Saves a validated registration and returns its new number. */
export async function createSapApplicant(input: SapRegistrationInput): Promise<CreateResult> {
  if (await one("SELECT 1 FROM sap_applicants WHERE email = ?", input.email)) {
    return { ok: false, reason: "duplicate" };
  }

  // Numbered by the year in India, so a registration at 1am IST on 1 January
  // starts the new year's series.
  const year = Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date()),
  );

  try {
    return await transaction(async () => {
      const sequence = await one<{ n: number }>(
        `INSERT INTO sap_registration_sequences (year, last_number) VALUES (?, 1)
         ON CONFLICT (year) DO UPDATE SET last_number = sap_registration_sequences.last_number + 1
         RETURNING last_number AS n`,
        year,
      );
      const registrationNumber = `MF-SAP-${year}-${String(sequence!.n).padStart(4, "0")}`;
      const created = await one<{ id: number }>(
        `INSERT INTO sap_applicants (
           registration_number, full_name, date_of_birth, email, phone, whatsapp, city, state,
           applicant_category, college_name, degree, specialization, current_year,
           expected_graduation_year, highest_qualification, graduation_year, currently_working,
           job_title, company_name, industry, work_experience, other_status, course_selection,
           sap_knowledge, sap_module, sap_experience_years, sap_experience_description,
           learning_reason, training_mode, batch_timing, marketing_source,
           other_source_description, referral_name, privacy_consent, terms_consent
         ) VALUES (
           @registrationNumber, @fullName, @dateOfBirth, @email, @phone, @whatsapp, @city, @state,
           @applicantCategory, @collegeName, @degree, @specialization, @currentYear,
           @expectedGraduationYear, @highestQualification, @graduationYear, @currentlyWorking,
           @jobTitle, @companyName, @industry, @workExperience, @otherStatus, @courseSelection,
           @sapKnowledge, @sapModule, @sapExperienceYears, @sapExperienceDescription,
           @learningReason, @trainingMode, @batchTiming, @marketingSource,
           @otherSourceDescription, @referralName, @privacyConsent, @termsConsent
         ) RETURNING id`,
        {
          ...input,
          registrationNumber,
          currentlyWorking: input.currentlyWorking ? 1 : 0,
          privacyConsent: input.privacyConsent ? 1 : 0,
          termsConsent: input.termsConsent ? 1 : 0,
        },
      );
      await audit(null, "register", "sap_applicant", created!.id, registrationNumber);
      return { ok: true as const, registrationNumber };
    });
  } catch (error) {
    // Two submissions with the same email racing past the check above.
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate" };
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export type SapFilters = {
  query: string;
  course: string;
  category: string;
  knowledge: string;
  source: string;
  status: string;
  from: string;
  to: string;
};

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Reads the list filters from a query string. Anything not on the allowed
 * lists is dropped, so the values are safe to echo back into the form.
 */
export function readSapFilters(params: SearchParams): SapFilters {
  const get = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const pick = (key: string, values: readonly string[]) => {
    const value = get(key);
    return values.includes(value) ? value : "";
  };
  const date = (key: string) => {
    const value = get(key);
    return isValidISODate(value) ? value : "";
  };
  return {
    query: get("q").trim().slice(0, 100),
    course: pick("course", sapCourses),
    category: pick("category", applicantCategories),
    knowledge: pick("knowledge", sapKnowledgeLevels),
    source: pick("source", marketingSources),
    status: pick("status", enrollmentStatuses),
    from: date("from"),
    to: date("to"),
  };
}

/** The filters as a query string, for the export link. */
export function sapFiltersQuery(filters: SapFilters) {
  const params = new URLSearchParams();
  const entries: [string, string][] = [
    ["q", filters.query], ["course", filters.course], ["category", filters.category],
    ["knowledge", filters.knowledge], ["source", filters.source], ["status", filters.status],
    ["from", filters.from], ["to", filters.to],
  ];
  for (const [key, value] of entries) if (value) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}

function whereClause(filters: SapFilters) {
  const like = `%${filters.query.replace(/[\\%_]/g, "\\$&")}%`;
  return {
    sql: `
      WHERE (@query = '' OR full_name ILIKE @like ESCAPE '\\' OR email::text ILIKE @like ESCAPE '\\'
             OR phone ILIKE @like ESCAPE '\\' OR registration_number ILIKE @like ESCAPE '\\')
        AND (@course = '' OR course_selection = @course)
        AND (@category = '' OR applicant_category = @category)
        AND (@knowledge = '' OR sap_knowledge = @knowledge)
        AND (@source = '' OR marketing_source = @source)
        AND (@status = '' OR enrollment_status = @status)
        AND (@from = '' OR ${IST_DAY} >= @from)
        AND (@to = '' OR ${IST_DAY} <= @to)`,
    params: { ...filters, like },
  };
}

export const SAP_LIST_LIMIT = 500;

/** Matching applicants, newest first, capped at SAP_LIST_LIMIT + 1 rows. */
export async function listSapApplicants(filters: SapFilters) {
  const where = whereClause(filters);
  return await all<SapApplicantListRow>(
    `SELECT id, registration_number AS "registrationNumber", full_name AS "fullName", email, phone,
            applicant_category AS "applicantCategory", course_selection AS "courseSelection",
            sap_knowledge AS "sapKnowledge", marketing_source AS "marketingSource",
            enrollment_status AS "enrollmentStatus", created_at AS "createdAt",
            (SELECT b.name FROM sap_batches b WHERE b.id = sap_applicants.batch_id) AS "batchName"
       FROM sap_applicants ${where.sql}
      ORDER BY created_at DESC, id DESC
      LIMIT ${SAP_LIST_LIMIT + 1}`,
    where.params,
  );
}

/** Every matching applicant with every field, for the CSV export. */
export async function exportSapApplicants(filters: SapFilters) {
  const where = whereClause(filters);
  const rows = await all<ApplicantRow>(
    `SELECT ${COLUMNS} FROM sap_applicants ${where.sql} ORDER BY created_at DESC, id DESC`,
    where.params,
  );
  return rows.map(toApplicant);
}

export async function getSapApplicant(id: number): Promise<SapApplicant | null> {
  const row = await one<ApplicantRow>(`SELECT ${COLUMNS} FROM sap_applicants WHERE id = ?`, id);
  return row ? toApplicant(row) : null;
}

/** Headline counts across every registration, for the tiles above the list. */
export async function sapMetrics() {
  const row = await one<Record<string, number>>(
    `SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE enrollment_status = 'New Registration') AS "awaiting",
            COUNT(*) FILTER (WHERE enrollment_status = 'Enrolled') AS "enrolled",
            COUNT(*) FILTER (WHERE course_selection = 'SAP FICO') AS "fico",
            COUNT(*) FILTER (WHERE course_selection = 'SAP MM') AS "mm",
            COUNT(*) FILTER (WHERE course_selection = 'Both SAP FICO and SAP MM') AS "both",
            COUNT(*) FILTER (WHERE course_selection = 'Need Course Guidance') AS "guidance"
       FROM sap_applicants`,
  );
  return {
    total: row?.total ?? 0,
    awaiting: row?.awaiting ?? 0,
    enrolled: row?.enrolled ?? 0,
    fico: row?.fico ?? 0,
    mm: row?.mm ?? 0,
    both: row?.both ?? 0,
    guidance: row?.guidance ?? 0,
  };
}

type Breakdown = { label: string; count: number }[];

/** Fills in every option, including those with no registrations yet. */
function complete(options: readonly string[], rows: { label: string; count: number }[]): Breakdown {
  return options.map((label) => ({ label, count: rows.find((row) => row.label === label)?.count ?? 0 }));
}

/** Registrations by source, category, course and status within a date range. */
export async function sapAnalytics(from: string, to: string) {
  const params = { from, to };
  const range = `WHERE (@from = '' OR ${IST_DAY} >= @from) AND (@to = '' OR ${IST_DAY} <= @to)`;
  const group = (column: string) =>
    all<{ label: string; count: number }>(
      `SELECT ${column} AS label, COUNT(*) AS count FROM sap_applicants ${range} GROUP BY ${column}`,
      params,
    );
  const [sources, categories, courses, statuses] = await Promise.all([
    group("marketing_source"),
    group("applicant_category"),
    group("course_selection"),
    group("enrollment_status"),
  ]);
  return {
    total: sources.reduce((sum, row) => sum + row.count, 0),
    sources: complete(marketingSources, sources).sort((a, b) => b.count - a.count),
    categories: complete(applicantCategories, categories),
    courses: complete(sapCourses, courses),
    statuses: complete(enrollmentStatuses, statuses),
  };
}

export async function updateSapApplicant(
  userId: number,
  id: number,
  change: { status: EnrollmentStatus; notes: string },
) {
  await transaction(async () => {
    const before = await one<{ status: string; number: string }>(
      `SELECT enrollment_status AS status, registration_number AS number FROM sap_applicants WHERE id = ?`,
      id,
    );
    if (!before) return;
    await run(
      `UPDATE sap_applicants SET enrollment_status = ?, admin_notes = ?, updated_at = erp_now() WHERE id = ?`,
      change.status,
      change.notes,
      id,
    );
    const summary =
      before.status === change.status
        ? `${before.number}: notes updated`
        : `${before.number}: ${before.status} → ${change.status}`;
    await audit(userId, "update", "sap_applicant", id, summary);
  });
}

export async function deleteSapApplicant(userId: number, id: number) {
  return await transaction(async () => {
    const row = await one<{ number: string; name: string }>(
      `SELECT registration_number AS number, full_name AS name FROM sap_applicants WHERE id = ?`,
      id,
    );
    if (!row) return false;
    await run("DELETE FROM sap_applicants WHERE id = ?", id);
    await audit(userId, "delete", "sap_applicant", id, `${row.number} ${row.name}`);
    return true;
  });
}
