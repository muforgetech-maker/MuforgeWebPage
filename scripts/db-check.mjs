// Read-only health check of a MuForge database.
//
//   npm run db:check         the live database (.env.local)
//   npm run db:check:local   the local Supabase stack (.env.local-db)
//
// Confirms every migration in supabase/migrations has been applied, that
// row-level security is on, that the private storage bucket exists, and
// lists how many rows each table holds. It never writes anything.
// Exit code 1 means something needs fixing.

import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, ROOT, sslFor, storageOrigin, targetEnv } from "./db-target.mjs";

const require = createRequire(join(ROOT, "package.json"));
const { Client } = require("pg");

const target = process.argv.includes("--local") ? "local" : "live";
const problems = [];
const warnings = [];
const ok = (text) => console.log(`  ✓ ${text}`);
const bad = (text) => {
  problems.push(text);
  console.log(`  ✗ ${text}`);
};
const warn = (text) => {
  warnings.push(text);
  console.log(`  ! ${text}`);
};

// What each migration leaves behind. A migration counts as applied when all
// of its objects exist. Add a line here with each new migration.
const MIGRATIONS = [
  {
    file: "0001_erp_schema.sql",
    tables: ["users", "sessions", "login_failures", "settings", "clients", "invoice_sequences",
      "invoices", "invoice_items", "payments", "expenses", "audit_log"],
    functions: ["erp_now"],
  },
  {
    file: "0002_challans_and_attachments.sql",
    tables: ["challan_sequences", "delivery_challans", "delivery_challan_items", "expense_attachments"],
    columns: [["settings", "challan_prefix"]],
    bucket: "expense-attachments",
  },
  {
    file: "0003_document_branding.sql",
    columns: [["settings", "strapline"], ["settings", "footer_line"]],
  },
  {
    file: "0004_challan_tax.sql",
    columns: [["delivery_challan_items", "tax_rate_bp"], ["delivery_challans", "total_paise"]],
  },
  {
    file: "0005_invoice_documents.sql",
    tables: ["invoice_attachments", "pending_uploads"],
  },
  {
    file: "0006_sap_registrations.sql",
    tables: ["sap_registration_sequences", "sap_applicants", "sap_registration_attempts"],
    columns: [["sap_applicants", "admin_notes"], ["sap_applicants", "enrollment_status"]],
  },
  {
    file: "0007_user_roles.sql",
    columns: [["users", "role"]],
  },
  {
    file: "0008_sap_batches.sql",
    tables: ["sap_batches"],
    columns: [["sap_applicants", "batch_id"]],
  },
  {
    file: "0009_sap_teacher_role.sql",
    checks: [["users_role_check", "sap_teacher"]],
  },
];

let env;
try {
  env = targetEnv(target);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (!env.DATABASE_URL) {
  console.error("DATABASE_URL is not set in .env.local.");
  process.exit(1);
}

const where = describe(env.DATABASE_URL);
console.log(`\nMuForge database check: ${target.toUpperCase()}`);
console.log(`  ${where.host}  (project: ${where.project})\n`);

const client = new Client({ connectionString: env.DATABASE_URL, ssl: sslFor(env.DATABASE_URL), connectionTimeoutMillis: 15_000 });
try {
  await client.connect();
} catch (error) {
  console.error(`Could not connect: ${error.message}`);
  if (target === "local") console.error("Is Docker running? Start the stack with `npm run db:local:start`.");
  process.exit(1);
}
const q = async (text, values = []) => (await client.query(text, values)).rows;

try {
  const [{ server_version: version }] = await q("SHOW server_version");
  console.log(`Connected (PostgreSQL ${version.split(" ")[0]})\n`);

  const tables = new Set((await q(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  )).map((r) => r.table_name));
  const columns = new Set((await q(
    `SELECT table_name || '.' || column_name AS c FROM information_schema.columns WHERE table_schema = 'public'`,
  )).map((r) => r.c));
  const functions = new Set((await q(
    `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'`,
  )).map((r) => r.proname));
  const checks = new Map((await q(
    `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE contype = 'c' AND connamespace = 'public'::regnamespace`,
  )).map((r) => [r.conname, r.def]));
  const hasStorage = (await q(`SELECT to_regclass('storage.buckets') IS NOT NULL AS ok`))[0].ok;
  const buckets = hasStorage ? await q(`SELECT id, public FROM storage.buckets`) : [];

  console.log("Migrations");
  let applied = 0;
  for (const migration of MIGRATIONS) {
    const missing = [
      ...(migration.tables ?? []).filter((t) => !tables.has(t)).map((t) => `table ${t}`),
      ...(migration.columns ?? []).filter(([t, c]) => !columns.has(`${t}.${c}`)).map(([t, c]) => `column ${t}.${c}`),
      ...(migration.functions ?? []).filter((f) => !functions.has(f)).map((f) => `function ${f}()`),
      ...(migration.checks ?? []).filter(([n, text]) => !checks.get(n)?.includes(text)).map(([n, text]) => `${text} in ${n}`),
      ...(migration.bucket && !buckets.some((b) => b.id === migration.bucket) ? [`storage bucket ${migration.bucket}`] : []),
    ];
    if (missing.length === 0) {
      applied++;
      ok(migration.file);
    } else {
      bad(`${migration.file} not applied (missing ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ", …" : ""})`);
    }
  }

  console.log("\nSecurity");
  const rls = await q(
    `SELECT c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname`,
  );
  const open = rls.filter((r) => !r.relrowsecurity).map((r) => r.relname);
  if (open.length) bad(`Row-level security is OFF on: ${open.join(", ")}`);
  else ok(`Row-level security on for all ${rls.length} tables (the public API can read nothing)`);

  const bucket = buckets.find((b) => b.id === "expense-attachments");
  if (bucket?.public) bad("Storage bucket expense-attachments is PUBLIC; it must be private");
  else if (bucket) ok("Storage bucket expense-attachments exists and is private");

  if (tables.has("users")) {
    const [{ active, total }] = await q(
      `SELECT count(*) FILTER (WHERE active = 1)::int AS active, count(*)::int AS total FROM users`,
    );
    if (active > 0) ok(`${active} active login${active === 1 ? "" : "s"}${total > active ? ` (${total - active} deactivated)` : ""}`);
    else if (env.ERP_ADMIN_EMAIL && env.ERP_ADMIN_PASSWORD) {
      warn(`No logins yet. The first sign-in at /admin with ERP_ADMIN_EMAIL creates one.`);
    } else bad("No logins, and ERP_ADMIN_EMAIL / ERP_ADMIN_PASSWORD are not set to create the first one");

    if (columns.has("users.role") && total > 0) {
      const roles = await q(
        `SELECT role, count(*) FILTER (WHERE active = 1)::int AS active, count(*)::int AS total
           FROM users GROUP BY role ORDER BY role`,
      );
      for (const r of roles) {
        console.log(`      ${r.role.padEnd(12)} ${r.active} active${r.total > r.active ? `, ${r.total - r.active} deactivated` : ""}`);
      }
      if (!roles.some((r) => r.role === "admin" && r.active > 0)) {
        bad("No active administrator: nobody can manage users or settings");
      }
    }
  }

  // Uploads (invoice documents, expense receipts) need the service role key.
  console.log("\nFile storage");
  const origin = storageOrigin(env);
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    warn("SUPABASE_SERVICE_ROLE_KEY is not set, so invoice documents and receipts cannot be uploaded or opened" +
      (target === "live" ? " from this machine. Add it to .env.local (Supabase > Project settings > API keys)." : "."));
  } else if (origin) {
    try {
      const response = await fetch(`${origin}/storage/v1/bucket/expense-attachments`, {
        headers: { authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY },
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) ok(`Storage API reachable with the service role key (${origin})`);
      else bad(`Storage API refused the service role key (HTTP ${response.status}); check SUPABASE_SERVICE_ROLE_KEY`);
    } catch (error) {
      bad(`Could not reach the Storage API at ${origin}: ${error.message}`);
    }
  }

  console.log("\nRows per table");
  const names = [...tables].sort();
  const counts = await Promise.all(
    names.map(async (name) => [name, (await q(`SELECT count(*)::int AS n FROM public."${name.replace(/"/g, '""')}"`))[0].n]),
  );
  const width = Math.max(...names.map((n) => n.length));
  for (const [name, n] of counts) console.log(`  ${name.padEnd(width)}  ${String(n).padStart(6)}`);

  console.log(
    `\n${problems.length ? `✗ ${problems.length} problem${problems.length === 1 ? "" : "s"}` : "✓ Database is set up correctly"}` +
      ` (${applied}/${MIGRATIONS.length} migrations` +
      `${warnings.length ? `, ${warnings.length} warning${warnings.length === 1 ? "" : "s"}` : ""}).\n`,
  );
} finally {
  await client.end();
}
process.exit(problems.length ? 1 : 0);
