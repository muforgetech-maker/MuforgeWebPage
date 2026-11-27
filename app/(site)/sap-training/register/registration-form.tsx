"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  CircleCheck,
  GraduationCap,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
} from "lucide-react";
import {
  applicantCategories,
  batchTimings,
  blankRegistration,
  isExperienced,
  marketingSources,
  registrationSteps,
  sapCourses,
  sapExperienceRanges,
  sapKnowledgeLevels,
  stepFields,
  studyYears,
  trainingModes,
  validateRegistration,
  workExperienceRanges,
  type SapCourse,
  type SapField,
  type SapRegistrationInput,
} from "@/lib/sap/registration";
import { submitSapRegistration } from "./actions";

const DRAFT_KEY = "muforge-sap-registration-draft";

const controlClass =
  "w-full rounded-control border border-border-strong bg-surface px-3 py-2.5 text-sm text-text transition-colors duration-200 placeholder:text-text-muted hover:border-text-muted aria-[invalid=true]:border-danger";
const labelClass = "mb-2 block text-sm font-medium text-text";
const errorClass = "mt-2 flex items-center gap-1.5 text-sm text-danger";

type Errors = Partial<Record<SapField, string>>;

/** Keeps only known fields of the right type from a saved draft. */
function readDraft(): Partial<SapRegistrationInput> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return {};
    const draft: Record<string, unknown> = {};
    for (const [key, blank] of Object.entries(blankRegistration)) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === typeof blank) draft[key] = value;
    }
    // Consent is given fresh each visit, never carried over from a draft.
    delete draft.privacyConsent;
    delete draft.termsConsent;
    return draft as Partial<SapRegistrationInput>;
  } catch {
    return {};
  }
}

function writeDraft(form: SapRegistrationInput | null) {
  try {
    if (form) localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private browsing or storage disabled: the form still works, unsaved.
  }
}

const noSubscription = () => () => {};

/**
 * The wizard renders in the browser only. It starts from a draft saved in
 * localStorage, which the server cannot see, so server-rendering it would
 * produce HTML that disagrees with the first client render.
 */
export function SapRegistrationForm({ initialCourse }: { initialCourse?: SapCourse }) {
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false);
  if (!inBrowser) {
    return <div className="h-[36rem] rounded-card border border-border bg-surface" aria-hidden="true" />;
  }
  return <RegistrationWizard initialCourse={initialCourse} />;
}

function startingForm(initialCourse?: SapCourse) {
  const draft = readDraft();
  return {
    restored: Object.keys(draft).length > 0,
    form: {
      ...blankRegistration,
      ...draft,
      // A programme chosen on the link just clicked beats the draft's.
      ...(initialCourse ? { courseSelection: initialCourse } : {}),
    },
  };
}

function RegistrationWizard({ initialCourse }: { initialCourse?: SapCourse }) {
  const [start] = useState(() => startingForm(initialCourse));
  const [form, setForm] = useState<SapRegistrationInput>(start.form);
  const [restored, setRestored] = useState(start.restored);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [draftSaved, setDraftSaved] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigatedRef = useRef(false);
  const editedRef = useRef(false);

  // Save a draft shortly after each change, once the visitor has typed.
  useEffect(() => {
    if (!editedRef.current || registrationNumber) return;
    const save = window.setTimeout(() => {
      writeDraft(form);
      setDraftSaved(true);
    }, 400);
    return () => window.clearTimeout(save);
  }, [form, registrationNumber]);

  function startOver() {
    writeDraft(null);
    editedRef.current = false;
    setForm({ ...blankRegistration, courseSelection: initialCourse ?? blankRegistration.courseSelection });
    setErrors({});
    setRestored(false);
    setDraftSaved(false);
    goTo(0);
  }

  // Move focus to the new step's heading, so keyboard and screen-reader
  // users start at the top of it. Skipped on first load.
  useEffect(() => {
    if (!navigatedRef.current) return;
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    headingRef.current?.focus({ preventScroll: true });
  }, [step, registrationNumber]);

  function update<K extends SapField>(field: K, value: SapRegistrationInput[K]) {
    editedRef.current = true;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setDraftSaved(false);
    if (message) setMessage("");
  }

  function goTo(next: number) {
    navigatedRef.current = true;
    setMessage("");
    setStep(next);
  }

  function focusField(field: SapField) {
    // After the step re-renders with the field in it.
    window.setTimeout(() => document.getElementById(`sap-${field}`)?.focus(), 0);
  }

  /** Shows these errors, moving to the earliest step that has one. */
  function showErrors(found: Errors) {
    setErrors(found);
    for (let index = 0; index < registrationSteps.length; index++) {
      const first = stepFields(index, form).find((field) => found[field]);
      if (first) {
        if (index !== step) goTo(index);
        focusField(first);
        return;
      }
    }
  }

  function next() {
    const result = validateRegistration(form);
    const fields = stepFields(step, form);
    const stepErrors: Errors = {};
    if (!result.ok) for (const field of fields) if (result.errors[field]) stepErrors[field] = result.errors[field];
    if (Object.keys(stepErrors).length) {
      setErrors(stepErrors);
      focusField(fields.find((field) => stepErrors[field])!);
      return;
    }
    setErrors({});
    goTo(step + 1);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < registrationSteps.length - 1) {
      next();
      return;
    }
    if (submitting) return;

    const result = validateRegistration(form);
    if (!result.ok) {
      setMessage("Some details need attention before you can submit.");
      showErrors(result.errors);
      return;
    }

    setSubmitting(true);
    setMessage("");
    try {
      const response = await submitSapRegistration(result.data, honeypot);
      if (response.ok) {
        writeDraft(null);
        navigatedRef.current = true;
        setRegistrationNumber(response.registrationNumber);
        return;
      }
      setMessage(response.message);
      if (response.fieldErrors) showErrors(response.fieldErrors);
    } catch {
      setMessage(
        "We couldn’t reach the registration service. Your answers are still here; please check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const fieldProps = { form, errors, update };

  if (registrationNumber) {
    return (
      <div ref={containerRef} className="scroll-mt-28 rounded-card border border-border bg-surface p-6 text-center sm:p-10">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-steel-wash text-steel">
          <CircleCheck size={28} aria-hidden="true" />
        </div>
        <p className="eyebrow mt-6 justify-center">Registration complete</p>
        <h2 ref={headingRef} tabIndex={-1} className="mt-3 text-h2 font-semibold text-text outline-none">
          You’re on your way.
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm text-text-muted">
          Thank you for registering for MuForge SAP training. Our admissions team will contact you
          shortly to talk through the right programme for you.
        </p>
        <div className="mx-auto mt-8 max-w-sm rounded-card border border-border bg-surface-2 p-5">
          <p className="text-2xs font-semibold uppercase text-text-muted">Your registration number</p>
          <p className="mt-2 font-mono text-xl font-semibold tracking-wider text-text">{registrationNumber}</p>
          <p className="mt-2 text-xs text-text-muted">Keep this handy when you speak to us.</p>
        </div>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/sap-training" className="primary-button">
            Back to SAP training
          </Link>
          <a href="https://wa.me/919790261693" target="_blank" rel="noreferrer" className="secondary-button">
            <MessageCircle size={16} aria-hidden="true" />
            WhatsApp us
          </a>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="scroll-mt-28">
      {restored && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-2 px-4 py-3 text-sm text-text">
          <p>We’ve restored the answers you saved on this device.</p>
          <button
            type="button"
            onClick={startOver}
            className="rounded-control font-semibold text-ember transition-colors duration-200 hover:text-ember-hover"
          >
            Start over
          </button>
        </div>
      )}
      <div className="mb-6 flex items-end justify-between gap-4">
        <p className="text-sm font-semibold text-text">
          Step {step + 1} of {registrationSteps.length}
        </p>
        <p className="text-xs text-text-muted" aria-live="polite">
          {draftSaved ? "Draft saved on this device" : " "}
        </p>
      </div>

      <ol className="mb-6 grid grid-cols-5 gap-2" aria-label="Registration progress">
        {registrationSteps.map((label, index) => (
          <li key={label} className="min-w-0" aria-current={index === step ? "step" : undefined}>
            <div className={`mb-2 h-1 rounded-full ${index <= step ? "bg-ember" : "bg-surface-2"}`} />
            <p
              className={`truncate text-2xs font-semibold sm:text-xs ${
                index === step ? "text-text" : "text-text-muted"
              }`}
            >
              {label}
            </p>
          </li>
        ))}
      </ol>

      <form onSubmit={submit} noValidate className="relative rounded-card border border-border bg-surface p-5 sm:p-8">
        {/* Honeypot: hidden from people, filled in by naive bots. */}
        <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
          <label htmlFor="sap-website">Leave this field empty</label>
          <input
            id="sap-website"
            name="website"
            type="text"
            value={honeypot}
            onChange={(event) => setHoneypot(event.target.value)}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        {step === 0 && (
          <Step headingRef={headingRef} title="Personal information" subtitle="Let’s start with a few details about you.">
            <TextInput {...fieldProps} field="fullName" label="Full name" required autoComplete="name" placeholder="As it appears on your ID" />
            <TextInput {...fieldProps} field="dateOfBirth" label="Date of birth" required type="date" autoComplete="bday" />
            <TextInput {...fieldProps} field="email" label="Email address" required type="email" autoComplete="email" placeholder="you@example.com" />
            <TextInput {...fieldProps} field="phone" label="Mobile number" required type="tel" autoComplete="tel" placeholder="+91 98765 43210" mono />
            <TextInput {...fieldProps} field="whatsapp" label="WhatsApp number" type="tel" placeholder="If different from mobile" mono />
            <TextInput {...fieldProps} field="city" label="City" required autoComplete="address-level2" />
            <TextInput {...fieldProps} field="state" label="State" required autoComplete="address-level1" />
          </Step>
        )}

        {step === 1 && (
          <Step headingRef={headingRef} title="Education and work" subtitle="This helps us tailor your learning path.">
            <Select {...fieldProps} field="applicantCategory" label="What best describes you right now?" required options={applicantCategories} />
            {form.applicantCategory === "Currently Studying" && (
              <>
                <TextInput {...fieldProps} field="collegeName" label="College name" required />
                <TextInput {...fieldProps} field="degree" label="Degree or course" required placeholder="B.Com, BBA, B.E…" />
                <TextInput {...fieldProps} field="specialization" label="Department or specialisation" required />
                <Select {...fieldProps} field="currentYear" label="Current year of study" required options={studyYears} placeholder="Choose a year" />
                <TextInput {...fieldProps} field="expectedGraduationYear" label="Expected graduation year" required inputMode="numeric" maxLength={4} placeholder="2027" mono />
              </>
            )}
            {form.applicantCategory === "Graduate" && (
              <>
                <TextInput {...fieldProps} field="highestQualification" label="Highest qualification" required placeholder="UG, PG, Diploma…" />
                <TextInput {...fieldProps} field="degree" label="Degree" required />
                <TextInput {...fieldProps} field="specialization" label="Department or specialisation" required />
                <TextInput {...fieldProps} field="collegeName" label="College or university" required />
                <TextInput {...fieldProps} field="graduationYear" label="Year of graduation" required inputMode="numeric" maxLength={4} placeholder="2025" mono />
                <fieldset>
                  <legend className={labelClass}>Are you working at the moment?</legend>
                  <div className="flex gap-6 pt-1.5 text-sm text-text">
                    {[true, false].map((value) => (
                      <label key={String(value)} className="flex items-center gap-2">
                        <input
                          id={value ? "sap-currentlyWorking" : undefined}
                          type="radio"
                          name="currentlyWorking"
                          checked={form.currentlyWorking === value}
                          onChange={() => update("currentlyWorking", value)}
                          className="size-4 accent-[var(--ember)]"
                        />
                        {value ? "Yes" : "No"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {form.currentlyWorking && (
                  <>
                    <TextInput {...fieldProps} field="jobTitle" label="Current job title" required />
                    <TextInput {...fieldProps} field="companyName" label="Company name" required autoComplete="organization" />
                  </>
                )}
              </>
            )}
            {form.applicantCategory === "Working Professional" && (
              <>
                <TextInput {...fieldProps} field="highestQualification" label="Highest qualification" required />
                <TextInput {...fieldProps} field="degree" label="Degree or specialisation" required />
                <TextInput {...fieldProps} field="jobTitle" label="Current job title" required />
                <TextInput {...fieldProps} field="companyName" label="Company name" required autoComplete="organization" />
                <TextInput {...fieldProps} field="industry" label="Industry" required placeholder="Manufacturing, retail, IT…" />
                <Select {...fieldProps} field="workExperience" label="Total work experience" required options={workExperienceRanges} placeholder="Choose a range" />
              </>
            )}
            {form.applicantCategory === "Other" && (
              <TextArea {...fieldProps} field="otherStatus" label="Tell us a little about your current situation" required wide />
            )}
          </Step>
        )}

        {step === 2 && (
          <Step headingRef={headingRef} title="Your SAP learning path" subtitle="Tell us what you’re looking to learn.">
            <Select {...fieldProps} field="courseSelection" label="Which programme interests you?" required options={sapCourses} />
            <Select {...fieldProps} field="sapKnowledge" label="Your SAP experience so far" required options={sapKnowledgeLevels} />
            {isExperienced(form.sapKnowledge) && (
              <>
                <TextInput {...fieldProps} field="sapModule" label="Which SAP module?" required placeholder="FI, MM, SD…" />
                <Select {...fieldProps} field="sapExperienceYears" label="Years of SAP experience" required options={sapExperienceRanges} placeholder="Choose a range" />
                <TextArea {...fieldProps} field="sapExperienceDescription" label="Briefly describe your SAP experience" required wide />
              </>
            )}
            <TextArea {...fieldProps} field="learningReason" label="Why do you want to learn SAP?" hint="Optional, but it helps us advise you." wide />
            <Select {...fieldProps} field="trainingMode" label="Preferred training mode" required options={trainingModes} />
            <Select {...fieldProps} field="batchTiming" label="Preferred batch timing" required options={batchTimings} />
          </Step>
        )}

        {step === 3 && (
          <Step headingRef={headingRef} title="How did you find us?" subtitle="It helps us reach more learners like you.">
            <Select {...fieldProps} field="marketingSource" label="How did you hear about MuForge SAP training?" required options={marketingSources} wide />
            {form.marketingSource === "Other" && (
              <TextInput {...fieldProps} field="otherSourceDescription" label="Where did you hear about us?" required wide />
            )}
            {form.marketingSource === "Friends / Family Referral" && (
              <TextInput {...fieldProps} field="referralName" label="Who referred you?" hint="Optional" wide />
            )}
          </Step>
        )}

        {step === 4 && (
          <Step headingRef={headingRef} title="Review your registration" subtitle="Check everything looks right before you submit.">
            <ReviewCard
              title="Personal"
              onEdit={() => goTo(0)}
              rows={[
                ["Name", form.fullName],
                ["Email", form.email],
                ["Mobile", form.phone],
                ["Location", [form.city, form.state].filter(Boolean).join(", ")],
              ]}
            />
            <ReviewCard
              title="Education and work"
              onEdit={() => goTo(1)}
              rows={[
                ["Status", form.applicantCategory],
                ["Education", form.degree || form.highestQualification],
                ["Institution", form.collegeName],
                ["Role", [form.jobTitle, form.companyName].filter(Boolean).join(", ")],
              ]}
            />
            <ReviewCard
              title="SAP learning path"
              onEdit={() => goTo(2)}
              rows={[
                ["Programme", form.courseSelection],
                ["Experience", form.sapKnowledge],
                ["Mode", form.trainingMode],
                ["Timing", form.batchTiming],
              ]}
            />
            <ReviewCard
              title="How you found us"
              onEdit={() => goTo(3)}
              rows={[
                ["Source", form.marketingSource],
                ["Details", form.otherSourceDescription || form.referralName],
              ]}
            />
            <div className="space-y-4 rounded-control bg-surface-2 p-4 sm:col-span-2">
              <Consent
                {...fieldProps}
                field="privacyConsent"
                label={
                  <>
                    I have read the{" "}
                    <Link href="/sap-training/privacy" target="_blank" className="font-semibold text-ember underline underline-offset-4">
                      privacy information
                    </Link>{" "}
                    and agree to MuForge using my details to respond to this registration.
                  </>
                }
              />
              <Consent
                {...fieldProps}
                field="termsConsent"
                label={
                  <>
                    I agree to the{" "}
                    <Link href="/sap-training/terms" target="_blank" className="font-semibold text-ember underline underline-offset-4">
                      registration terms
                    </Link>
                    .
                  </>
                }
              />
            </div>
          </Step>
        )}

        {message && (
          <p role="alert" className="mt-6 flex items-start gap-2 rounded-control border border-danger px-4 py-3 text-sm text-danger">
            <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            {message}
          </p>
        )}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
          {step === 0 ? (
            <Link href="/sap-training" className="secondary-button px-4 py-2.5">
              <ArrowLeft size={16} aria-hidden="true" />
              Back
            </Link>
          ) : (
            <button type="button" className="secondary-button px-4 py-2.5" onClick={() => goTo(step - 1)}>
              <ArrowLeft size={16} aria-hidden="true" />
              Back
            </button>
          )}
          {step < registrationSteps.length - 1 ? (
            <button type="submit" className="primary-button px-4 py-2.5">
              Continue
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="primary-button px-4 py-2.5 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />
                  Submitting…
                </>
              ) : (
                <>
                  <LockKeyhole size={16} aria-hidden="true" />
                  Submit registration
                </>
              )}
            </button>
          )}
        </div>
      </form>

      <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-text-muted">
        <GraduationCap size={15} aria-hidden="true" className="shrink-0" />
        A registration is an enquiry. It is not an admission or a payment.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

type FieldProps = {
  form: SapRegistrationInput;
  errors: Errors;
  update: <K extends SapField>(field: K, value: SapRegistrationInput[K]) => void;
  label: string;
  required?: boolean;
  hint?: string;
  wide?: boolean;
};

function Step({
  title,
  subtitle,
  headingRef,
  children,
}: {
  title: string;
  subtitle: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 ref={headingRef} tabIndex={-1} className="text-h3 font-semibold text-text outline-none">
        {title}
      </h2>
      <p className="mt-1 text-sm text-text-muted">{subtitle}</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Shell({
  field,
  label,
  required,
  hint,
  error,
  wide,
  children,
}: {
  field: SapField;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={`sap-${field}`} className={labelClass}>
        {label}
        {required ? (
          <span aria-hidden="true" className="text-danger">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`sap-${field}-error`} className={errorClass}>
          <CircleAlert size={14} aria-hidden="true" className="shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={`sap-${field}-hint`} className="mt-2 text-xs text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(field: SapField, error?: string, hint?: string) {
  if (error) return `sap-${field}-error`;
  if (hint) return `sap-${field}-hint`;
  return undefined;
}

function TextInput({
  form,
  errors,
  update,
  field,
  label,
  required,
  hint,
  wide,
  mono,
  ...props
}: FieldProps & {
  field: SapField;
  mono?: boolean;
} & Pick<React.InputHTMLAttributes<HTMLInputElement>, "type" | "autoComplete" | "placeholder" | "inputMode" | "maxLength">) {
  const error = errors[field];
  return (
    <Shell field={field} label={label} required={required} hint={hint} error={error} wide={wide}>
      <input
        id={`sap-${field}`}
        name={field}
        value={String(form[field] ?? "")}
        onChange={(event) => update(field, event.target.value as never)}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(field, error, hint)}
        className={`${controlClass} ${mono ? "font-mono" : ""}`}
        {...props}
      />
    </Shell>
  );
}

function Select({
  form,
  errors,
  update,
  field,
  label,
  required,
  hint,
  wide,
  options,
  placeholder,
}: FieldProps & { field: SapField; options: readonly string[]; placeholder?: string }) {
  const error = errors[field];
  return (
    <Shell field={field} label={label} required={required} hint={hint} error={error} wide={wide}>
      <select
        id={`sap-${field}`}
        name={field}
        value={String(form[field] ?? "")}
        onChange={(event) => update(field, event.target.value as never)}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(field, error, hint)}
        className={controlClass}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </Shell>
  );
}

function TextArea({ form, errors, update, field, label, required, hint, wide }: FieldProps & { field: SapField }) {
  const error = errors[field];
  return (
    <Shell field={field} label={label} required={required} hint={hint} error={error} wide={wide}>
      <textarea
        id={`sap-${field}`}
        name={field}
        rows={3}
        maxLength={2000}
        value={String(form[field] ?? "")}
        onChange={(event) => update(field, event.target.value as never)}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(field, error, hint)}
        className={`${controlClass} resize-y`}
      />
    </Shell>
  );
}

function Consent({
  form,
  errors,
  update,
  field,
  label,
}: Omit<FieldProps, "label"> & { field: "privacyConsent" | "termsConsent"; label: ReactNode }) {
  const error = errors[field];
  return (
    <div>
      <div className="flex items-start gap-3 text-sm text-text">
        <input
          id={`sap-${field}`}
          type="checkbox"
          checked={form[field]}
          onChange={(event) => update(field, event.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `sap-${field}-error` : undefined}
          className="mt-0.5 size-4 shrink-0 accent-[var(--ember)]"
        />
        <label htmlFor={`sap-${field}`}>{label}</label>
      </div>
      {error && (
        <p id={`sap-${field}-error`} className={`${errorClass} ml-7`}>
          <CircleAlert size={14} aria-hidden="true" className="shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

function ReviewCard({
  title,
  rows,
  onEdit,
}: {
  title: string;
  rows: [string, string][];
  onEdit: () => void;
}) {
  const filled = rows.filter(([, value]) => value);
  return (
    <div className="rounded-control border border-border p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-2xs font-semibold uppercase text-text">{title}</h3>
        <button
          type="button"
          onClick={onEdit}
          className="rounded-control text-xs font-semibold text-text-muted transition-colors duration-200 hover:text-ember"
        >
          Edit<span className="sr-only"> {title.toLowerCase()}</span>
        </button>
      </div>
      {filled.length ? (
        <dl className="space-y-2">
          {filled.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 text-sm">
              <dt className="text-text-muted">{label}</dt>
              <dd className="min-w-0 break-words text-right font-medium text-text">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-text-muted">No details</p>
      )}
    </div>
  );
}
