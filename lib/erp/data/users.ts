import "server-only";
import { destroyAllSessions } from "@/lib/erp/auth";
import { all, audit, insert, one, run, transaction } from "@/lib/erp/db";
import { hashPassword, verifyPassword } from "@/lib/erp/password";
import { roleLabels, type Role } from "@/lib/erp/roles";

export class UserError extends Error {}

export type UserRow = {
  id: number;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

export async function listUsers(): Promise<UserRow[]> {
  return (await all<Omit<UserRow, "active"> & { active: number }>(
    `SELECT id, email, name, role, active, created_at AS "createdAt", last_login_at AS "lastLoginAt"
       FROM users ORDER BY active DESC, role, lower(name)`,
  )).map((row) => ({ ...row, active: row.active === 1 }));
}

export async function createUser(
  actorId: number,
  input: { name: string; email: string; password: string; role: Role },
) {
  if (await one("SELECT 1 AS found FROM users WHERE email = ?", input.email)) {
    throw new UserError("A user with that email already exists.");
  }
  const passwordHash = await hashPassword(input.password);
  return await transaction(async () => {
    const id = await insert(
      "INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)",
      input.email,
      input.name,
      passwordHash,
      input.role,
    );
    await audit(actorId, "create", "user", id, `${input.email} (${roleLabels[input.role]})`);
    return id;
  });
}

/**
 * Someone must always be able to manage users, so the last active
 * administrator can be neither deactivated nor made an accountant.
 * Call inside the transaction that makes the change.
 */
async function assertAnotherActiveAdmin(userId: number) {
  const target = await one<{ role: string; active: number }>("SELECT role, active FROM users WHERE id = ?", userId);
  if (!target || target.role !== "admin" || target.active !== 1) return;
  const others = await one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM users WHERE active = 1 AND role = 'admin' AND id <> ?",
    userId,
  );
  if ((others?.n ?? 0) === 0) throw new UserError("At least one active administrator must remain.");
}

export async function setUserActive(actorId: number, userId: number, active: boolean) {
  if (actorId === userId && !active) throw new UserError("You can’t deactivate your own account.");
  await transaction(async () => {
    if (!active) await assertAnotherActiveAdmin(userId);
    await run("UPDATE users SET active = ? WHERE id = ?", active ? 1 : 0, userId);
    if (!active) await destroyAllSessions(userId);
    await audit(actorId, active ? "activate" : "deactivate", "user", userId);
  });
}

/** Changes what a user may do. Takes effect on their next page load. */
export async function setUserRole(actorId: number, userId: number, role: Role) {
  if (actorId === userId) throw new UserError("You can’t change your own access.");
  await transaction(async () => {
    if (role !== "admin") await assertAnotherActiveAdmin(userId);
    const { changes } = await run("UPDATE users SET role = ? WHERE id = ?", role, userId);
    if (!changes) throw new UserError("That user no longer exists.");
    await audit(actorId, "change-role", "user", userId, roleLabels[role]);
  });
}

/** Sets a user's password and signs them out everywhere. */
export async function resetPassword(actorId: number, userId: number, password: string) {
  const passwordHash = await hashPassword(password);
  await transaction(async () => {
    await run("UPDATE users SET password_hash = ? WHERE id = ?", passwordHash, userId);
    await destroyAllSessions(userId);
    await audit(actorId, "reset-password", "user", userId);
  });
}

/** Changes the signed-in user's own password after checking the current one. */
export async function changeOwnPassword(userId: number, current: string, next: string) {
  const row = await one<{ hash: string }>("SELECT password_hash AS hash FROM users WHERE id = ?", userId);
  if (!row || !(await verifyPassword(current, row.hash))) {
    throw new UserError("Your current password is incorrect.");
  }
  await resetPassword(userId, userId, next);
}
