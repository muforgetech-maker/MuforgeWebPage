/*
 * ERP roles. Shared by the server (which enforces them in requireRole and
 * requireAdmin) and the navigation (which only hides what a role cannot
 * open). Hiding a link is never the protection: every page, Server Action and
 * download checks the role itself.
 */

export const ROLES = ["admin", "accountant", "sap_trainer"] as const;

export type Role = (typeof ROLES)[number];

/** Roles that work on the money side: invoices, challans, clients, payments, expenses, reports. */
export const MONEY_ROLES = ["admin", "accountant"] as const satisfies readonly Role[];

/** Roles that work with SAP training: registrations and batches. */
export const SAP_ROLES = ["admin", "sap_trainer"] as const satisfies readonly Role[];

export const roleLabels: Record<Role, string> = {
  admin: "Administrator",
  accountant: "Accountant",
  sap_trainer: "SAP Trainer",
};

export const roleDescriptions: Record<Role, string> = {
  admin: "Everything, including SAP registrations, company settings, users and backups.",
  accountant:
    "Money only: invoices, challans, clients, payments, expenses and reports. No SAP registrations or settings.",
  sap_trainer:
    "SAP training only: batches and seats, student details, follow-up status and notes. No money or settings.",
};

/** Where each role lands after signing in, or when it opens a page it can't use. */
export function homeFor(role: Role) {
  return role === "sap_trainer" ? "/admin/sap-batches" : "/admin";
}

export function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role === value);
}
