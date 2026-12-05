// Which database a script talks to, and how to connect to it.
//
//   live  -> DATABASE_URL in .env.local (the hosted Supabase project)
//   local -> .env.local-db, written by `npm run db:local:start` (Supabase in Docker)
//
// Kept in plain JavaScript so it runs with `node` alone, outside Next.js.

import { existsSync, readFileSync } from "node:fs";
import { rootCertificates } from "node:tls";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const LOCAL_ENV_FILE = join(ROOT, ".env.local-db");

/** Parses KEY=value lines; ignores comments and blank lines; strips quotes. */
export function readEnvFile(path) {
  if (!existsSync(path)) return null;
  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    values[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return values;
}

/** Environment for a target: .env.local, with .env.local-db on top for local. */
export function targetEnv(target) {
  const base = readEnvFile(join(ROOT, ".env.local")) ?? {};
  if (target === "live") return base;
  const local = readEnvFile(LOCAL_ENV_FILE);
  if (!local) {
    throw new Error("The local database is not set up yet. Run `npm run db:local:start` first.");
  }
  return { ...base, ...local };
}

function isLocalHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/** Same TLS rules as lib/erp/db.ts: none on this machine, verified otherwise. */
export function sslFor(connectionString) {
  if (isLocalHost(new URL(connectionString).hostname)) return false;
  const caSource = readFileSync(join(ROOT, "lib/erp/supabase-ca.ts"), "utf8");
  const ca = caSource.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)?.[0];
  return { ca: ca ? [ca, ...rootCertificates] : [...rootCertificates], rejectUnauthorized: true };
}

/** Host and Supabase project, never the password. */
export function describe(connectionString) {
  const url = new URL(connectionString);
  const ref = url.username.includes(".") ? url.username.split(".").pop() : "";
  return {
    host: `${url.hostname}:${url.port || 5432}`,
    project: ref || (isLocalHost(url.hostname) ? "local Docker stack" : "unknown"),
    isLocal: isLocalHost(url.hostname),
  };
}

/** The Storage API origin, worked out the same way as lib/erp/storage.ts. */
export function storageOrigin(env) {
  const configured = env.SUPABASE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  const user = new URL(env.DATABASE_URL).username;
  const ref = user.includes(".") ? user.split(".").pop() : "";
  return ref ? `https://${ref}.supabase.co` : null;
}
