/*
 * SAP training registration: the questions, their allowed answers and the
 * rules that decide which answers are required.
 *
 * Shared by the public form (to check each step before moving on) and the
 * Server Action (which checks everything again, because a request does not
 * have to come from the form). Keep this file free of server-only imports.
 */

export const applicantCategories = [
  "Currently Studying",
  "Graduate",
  "Working Professional",
  "Other",
] as const;

export const sapCourses = [
  "SAP FICO",
  "SAP MM",
  "Both SAP FICO and SAP MM",
  "Need Course Guidance",
] as const;

export const sapKnowledgeLevels = [
  "Complete Beginner",
  "Basic SAP Knowledge",
  "Completed SAP Training",
  "Practical SAP Experience",
  "Currently Working with SAP",
] as const;

export const trainingModes = ["Online", "Offline", "Need Details"] as const;

export const batchTimings = ["Morning", "Afternoon", "Evening", "Flexible"] as const;

export const marketingSources = [
  "Instagram",
  "Facebook",
  "LinkedIn",
  "YouTube",
  "Google Search",
  "Friends / Family Referral",
  "College",
  "WhatsApp",
  "MuForge Website",
  "Other",
] as const;

export const studyYears = ["1st Year", "2nd Year", "3rd Year", "4th Year", "Postgraduate", "Other"] as const;

export const workExperienceRanges = [
  "Less than 1 year",
  "1–3 years",
  "3–5 years",
  "5–10 years",
  "10+ years",
] as const;

export const sapExperienceRanges = ["Less than 1 year", "1–2 years", "2–5 years", "5+ years"] as const;

/** Follow-up stages the admissions team moves an applicant through. */
export const enrollmentStatuses = [
  "New Registration",
  "Contacted",
  "Counseling Scheduled",
  "Interested",
  "Enrolled",
  "Not Interested",
] as const;

export type ApplicantCategory = (typeof applicantCategories)[number];
export type SapCourse = (typeof sapCourses)[number];
export type SapKnowledge = (typeof sapKnowledgeLevels)[number];
export type EnrollmentStatus = (typeof enrollmentStatuses)[number];

export type SapRegistrationInput = {
  fullName: string;
  dateOfBirth: string;
  email: string;
  phone: string;
  whatsapp: string;
  city: string;
  state: string;
  applicantCategory: ApplicantCategory;
  collegeName: string;
  degree: string;
  specialization: string;
  currentYear: string;
  expectedGraduationYear: string;
  highestQualification: string;
  graduationYear: string;
  currentlyWorking: boolean;
  jobTitle: string;
  companyName: string;
  industry: string;
  workExperience: string;
  otherStatus: string;
  courseSelection: SapCourse;
  sapKnowledge: SapKnowledge;
  sapModule: string;
  sapExperienceYears: string;
  sapExperienceDescription: string;
  learningReason: string;
  trainingMode: (typeof trainingModes)[number];
  batchTiming: (typeof batchTimings)[number];
  marketingSource: (typeof marketingSources)[number];
  otherSourceDescription: string;
  referralName: string;
  privacyConsent: boolean;
  termsConsent: boolean;
};

export type SapField = keyof SapRegistrationInput;

export const blankRegistration: SapRegistrationInput = {
  fullName: "",
  dateOfBirth: "",
  email: "",
  phone: "",
  whatsapp: "",
  city: "",
  state: "",
  applicantCategory: "Currently Studying",
  collegeName: "",
  degree: "",
  specialization: "",
  currentYear: "",
  expectedGraduationYear: "",
  highestQualification: "",
  graduationYear: "",
  currentlyWorking: false,
  jobTitle: "",
  companyName: "",
  industry: "",
  workExperience: "",
  otherStatus: "",
  courseSelection: "SAP FICO",
  sapKnowledge: "Complete Beginner",
  sapModule: "",
  sapExperienceYears: "",
  sapExperienceDescription: "",
  learningReason: "",
  trainingMode: "Online",
  batchTiming: "Flexible",
  marketingSource: "Instagram",
  otherSourceDescription: "",
  referralName: "",
  privacyConsent: false,
  termsConsent: false,
};

export const registrationSteps = [
  "Personal",
  "Education",
  "SAP course",
  "How you heard",
  "Review",
] as const;

/** True when the applicant says they have hands-on SAP experience. */
export function isExperienced(knowledge: string) {
  return knowledge === "Practical SAP Experience" || knowledge === "Currently Working with SAP";
}

/** Education and work fields that apply to each applicant category. */
function categoryFields(data: Pick<SapRegistrationInput, "applicantCategory" | "currentlyWorking">): SapField[] {
  switch (data.applicantCategory) {
    case "Currently Studying":
      return ["collegeName", "degree", "specialization", "currentYear", "expectedGraduationYear"];
    case "Graduate":
      return [
        "highestQualification",
        "degree",
        "specialization",
        "collegeName",
        "graduationYear",
        "currentlyWorking",
        ...(data.currentlyWorking ? (["jobTitle", "companyName"] as const) : []),
      ];
    case "Working Professional":
      return ["highestQualification", "degree", "jobTitle", "companyName", "industry", "workExperience"];
    default:
      return ["otherStatus"];
  }
}

/** The fields shown on a step, given the answers so far. */
export function stepFields(step: number, data: SapRegistrationInput): SapField[] {
  switch (step) {
    case 0:
      return ["fullName", "dateOfBirth", "email", "phone", "whatsapp", "city", "state"];
    case 1:
      return ["applicantCategory", ...categoryFields(data)];
    case 2:
      return [
        "courseSelection",
        "sapKnowledge",
        ...(isExperienced(data.sapKnowledge)
          ? (["sapModule", "sapExperienceYears", "sapExperienceDescription"] as const)
          : []),
        "learningReason",
        "trainingMode",
        "batchTiming",
      ];
    case 3:
      return [
        "marketingSource",
        ...(data.marketingSource === "Other" ? (["otherSourceDescription"] as const) : []),
        ...(data.marketingSource === "Friends / Family Referral" ? (["referralName"] as const) : []),
      ];
    default:
      return ["privacyConsent", "termsConsent"];
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9\s()-]{7,20}$/;
const YEAR = /^(19|20)\d{2}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const LONG_TEXT = 2000;
const SHORT_TEXT = 150;

type Result =
  | { ok: true; data: SapRegistrationInput }
  | { ok: false; errors: Partial<Record<SapField, string>> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Checks a whole registration and returns a clean copy of it.
 *
 * Answers that no longer apply are blanked: someone who first chose
 * "Graduate", typed a company, then switched to "Currently Studying" should
 * not have that company saved against them.
 */
export function validateRegistration(input: unknown, today = new Date()): Result {
  const raw = isRecord(input) ? input : {};
  const errors: Partial<Record<SapField, string>> = {};
  const fail = (field: SapField, message: string) => {
    errors[field] ??= message;
  };

  const text = (field: SapField, max = SHORT_TEXT) => {
    const value = raw[field];
    if (typeof value !== "string") return "";
    const trimmed = value.trim();
    if (trimmed.length > max) fail(field, `Please keep this under ${max} characters.`);
    return trimmed;
  };
  const choice = <T extends string>(field: SapField, values: readonly T[], fallback: T): T => {
    const value = raw[field];
    const match = values.find((candidate) => candidate === value);
    if (match === undefined) {
      fail(field, "Please choose an option.");
      return fallback;
    }
    return match;
  };
  const flag = (field: SapField) => raw[field] === true;

  const data: SapRegistrationInput = {
    fullName: text("fullName", 120),
    dateOfBirth: text("dateOfBirth", 10),
    email: text("email", 254).toLowerCase(),
    phone: text("phone", 20),
    whatsapp: text("whatsapp", 20),
    city: text("city", 100),
    state: text("state", 100),
    applicantCategory: choice("applicantCategory", applicantCategories, "Other"),
    collegeName: text("collegeName"),
    degree: text("degree"),
    specialization: text("specialization"),
    currentYear: text("currentYear"),
    expectedGraduationYear: text("expectedGraduationYear", 4),
    highestQualification: text("highestQualification"),
    graduationYear: text("graduationYear", 4),
    currentlyWorking: flag("currentlyWorking"),
    jobTitle: text("jobTitle"),
    companyName: text("companyName"),
    industry: text("industry"),
    workExperience: text("workExperience"),
    otherStatus: text("otherStatus", LONG_TEXT),
    courseSelection: choice("courseSelection", sapCourses, "Need Course Guidance"),
    sapKnowledge: choice("sapKnowledge", sapKnowledgeLevels, "Complete Beginner"),
    sapModule: text("sapModule"),
    sapExperienceYears: text("sapExperienceYears"),
    sapExperienceDescription: text("sapExperienceDescription", LONG_TEXT),
    learningReason: text("learningReason", LONG_TEXT),
    trainingMode: choice("trainingMode", trainingModes, "Need Details"),
    batchTiming: choice("batchTiming", batchTimings, "Flexible"),
    marketingSource: choice("marketingSource", marketingSources, "Other"),
    otherSourceDescription: text("otherSourceDescription"),
    referralName: text("referralName"),
    privacyConsent: flag("privacyConsent"),
    termsConsent: flag("termsConsent"),
  };

  // Personal details.
  if (data.fullName.length < 2) fail("fullName", "Enter your full name.");
  if (!data.dateOfBirth) {
    fail("dateOfBirth", "Enter your date of birth.");
  } else {
    const birth = new Date(`${data.dateOfBirth}T00:00:00Z`);
    const valid =
      ISO_DATE.test(data.dateOfBirth) &&
      !Number.isNaN(birth.getTime()) &&
      birth.toISOString().slice(0, 10) === data.dateOfBirth &&
      birth <= today &&
      birth.getUTCFullYear() >= 1900;
    if (!valid) fail("dateOfBirth", "Enter a valid date of birth.");
  }
  if (!data.email) fail("email", "Enter your email address.");
  else if (!EMAIL.test(data.email)) fail("email", "Enter a valid email address.");
  if (!data.phone) fail("phone", "Enter your mobile number.");
  else if (!PHONE.test(data.phone)) fail("phone", "Enter a valid mobile number, like +91 98765 43210.");
  if (data.whatsapp && !PHONE.test(data.whatsapp)) fail("whatsapp", "Enter a valid WhatsApp number.");
  if (!data.city) fail("city", "Enter your city.");
  if (!data.state) fail("state", "Enter your state.");

  // Education and work: only the fields for the chosen category are kept.
  const applicable = new Set<SapField>(categoryFields(data));
  for (const field of [
    "collegeName", "degree", "specialization", "currentYear", "expectedGraduationYear",
    "highestQualification", "graduationYear", "jobTitle", "companyName", "industry",
    "workExperience", "otherStatus",
  ] as const) {
    if (!applicable.has(field)) {
      data[field] = "";
      delete errors[field];
    } else if (!data[field]) {
      fail(field, "This field is required.");
    }
  }
  if (data.applicantCategory !== "Graduate") data.currentlyWorking = false;
  if (data.currentYear && !studyYears.some((year) => year === data.currentYear)) {
    fail("currentYear", "Please choose an option.");
  }
  if (data.workExperience && !workExperienceRanges.some((range) => range === data.workExperience)) {
    fail("workExperience", "Please choose an option.");
  }
  for (const field of ["expectedGraduationYear", "graduationYear"] as const) {
    if (data[field] && !YEAR.test(data[field])) fail(field, "Enter a four-digit year, like 2027.");
  }

  // SAP background.
  if (isExperienced(data.sapKnowledge)) {
    for (const field of ["sapModule", "sapExperienceYears", "sapExperienceDescription"] as const) {
      if (!data[field]) fail(field, "This field is required.");
    }
    if (data.sapExperienceYears && !sapExperienceRanges.some((range) => range === data.sapExperienceYears)) {
      fail("sapExperienceYears", "Please choose an option.");
    }
  } else {
    data.sapModule = "";
    data.sapExperienceYears = "";
    data.sapExperienceDescription = "";
    delete errors.sapModule;
    delete errors.sapExperienceYears;
    delete errors.sapExperienceDescription;
  }

  // Where they heard about MuForge.
  if (data.marketingSource === "Other") {
    if (!data.otherSourceDescription) fail("otherSourceDescription", "Please tell us where you heard about MuForge.");
  } else {
    data.otherSourceDescription = "";
    delete errors.otherSourceDescription;
  }
  if (data.marketingSource !== "Friends / Family Referral") {
    data.referralName = "";
    delete errors.referralName;
  }

  if (!data.privacyConsent) fail("privacyConsent", "Please accept the privacy information to continue.");
  if (!data.termsConsent) fail("termsConsent", "Please accept the terms to continue.");

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

/** ?course= on the register link pre-selects a programme. */
export function courseFromParam(value: unknown): SapCourse | undefined {
  switch (value) {
    case "fico":
      return "SAP FICO";
    case "mm":
      return "SAP MM";
    case "both":
      return "Both SAP FICO and SAP MM";
    case "guidance":
      return "Need Course Guidance";
    default:
      return undefined;
  }
}
