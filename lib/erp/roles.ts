/*
 * ERP roles. Shared by the server (which enforces them in requireRole) and
 * the navigation (which only hides what a role cannot open). Hiding a link is
 * never the protection: every admin-only page, Server Action and download
 * checks the role itself.
 */

export const ROLES = ["admin", "accountant"] as const;

export type Role = (typeof ROLES)[number];

export const roleLabels: Record<Role, string> = {
  admin: "Administrator",
  accountant: "Accountant",
};

export const roleDescriptions: Record<Role, string> = {
  admin: "Everything, including SAP registrations, company settings, users and backups.",
  accountant:
    "Money only: invoices, challans, clients, payments, expenses and reports. No SAP registrations or settings.",
};

export function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role === value);
}
