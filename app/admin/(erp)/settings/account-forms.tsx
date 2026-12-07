"use client";

import { LoaderCircle, ShieldCheck } from "lucide-react";
import { addUser, changeMyPassword, changeUserRole, resetUserPassword } from "@/app/admin/_actions/settings";
import { FormMessage, SelectField, TextField } from "@/components/erp/fields";
import { useActionForm } from "@/components/erp/use-action-form";
import { roleDescriptions, roleLabels, type Role } from "@/lib/erp/roles";

// Narrowest access first: the safer choice sits at the top.
const ROLE_ORDER: Role[] = ["accountant", "sap_teacher", "admin"];

export function AddUserForm({ minLength }: { minLength: number }) {
  const { state, pending, formProps, errorFor } = useActionForm(addUser, { resetOnSuccess: true });
  return (
    <form {...formProps} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <TextField label="Name" name="name" autoComplete="off" error={errorFor("name")} />
      <TextField label="Email" name="email" type="email" autoComplete="off" error={errorFor("email")} />
      <SelectField
        label="Access"
        name="role"
        defaultValue="accountant"
        error={errorFor("role")}
        hint="Accountants see money only; SAP teachers see SAP training only. Neither can open settings."
        wrapperClassName="sm:col-span-2"
      >
        {ROLE_ORDER.map((role) => (
          <option key={role} value={role}>
            {roleLabels[role]}: {roleDescriptions[role]}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Temporary password"
        name="password"
        type="password"
        autoComplete="new-password"
        error={errorFor("password")}
        hint={`At least ${minLength} characters. They can change it under My password.`}
        wrapperClassName="sm:col-span-2"
      />
      <div>
        <button type="submit" className="erp-button" disabled={pending}>
          {pending && <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />}
          Add user
        </button>
      </div>
    </form>
  );
}

/** Changes what another user can access. */
export function ChangeRoleForm({ userId, name, role }: { userId: number; name: string; role: Role }) {
  const { state, pending, formProps } = useActionForm(changeUserRole.bind(null, userId));
  return (
    <form {...formProps} className="flex flex-wrap items-start gap-2">
      <label htmlFor={`role-${userId}`} className="sr-only">
        Access for {name}
      </label>
      <select id={`role-${userId}`} name="role" defaultValue={role} className="erp-control w-auto py-1.5">
        {ROLE_ORDER.map((option) => (
          <option key={option} value={option}>
            {roleLabels[option]}
          </option>
        ))}
      </select>
      <button type="submit" className="erp-button-secondary py-1.5" disabled={pending}>
        <ShieldCheck size={15} aria-hidden="true" />
        {pending ? "Saving…" : "Change access"}
      </button>
      {state.status === "error" && (
        <p role="alert" className="erp-error basis-full">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function ResetPasswordForm({ userId, name }: { userId: number; name: string }) {
  const { state, pending, formProps, errorFor } = useActionForm(resetUserPassword.bind(null, userId), {
    resetOnSuccess: true,
  });
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium text-text-muted hover:text-text">
        Reset password
      </summary>
      <form {...formProps} className="mt-3 grid gap-3">
        <FormMessage state={state} />
        <TextField
          id={`reset-${userId}`}
          label={`New password for ${name}`}
          name="password"
          type="password"
          autoComplete="new-password"
          error={errorFor("password")}
        />
        <div>
          <button type="submit" className="erp-button-secondary" disabled={pending}>
            {pending && <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />}
            Set password
          </button>
        </div>
      </form>
    </details>
  );
}

export function ChangePasswordForm({ minLength }: { minLength: number }) {
  const { state, pending, formProps, errorFor } = useActionForm(changeMyPassword, { resetOnSuccess: true });
  return (
    <form {...formProps} className="grid max-w-md gap-4">
      <FormMessage state={state} />
      <TextField
        label="Current password"
        name="current"
        type="password"
        autoComplete="current-password"
        error={errorFor("current")}
      />
      <TextField
        label="New password"
        name="next"
        type="password"
        autoComplete="new-password"
        error={errorFor("next")}
        hint={`At least ${minLength} characters. A short phrase is easier to remember than symbols.`}
      />
      <TextField
        label="Repeat new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        error={errorFor("confirm")}
      />
      <div>
        <button type="submit" className="erp-button" disabled={pending}>
          {pending && <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />}
          Change password
        </button>
      </div>
    </form>
  );
}
