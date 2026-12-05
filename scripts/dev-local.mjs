// `npm run dev:local`: the dev server against the local Supabase stack.
//
// Next.js still loads .env.local (Resend, the first admin login); the values
// in .env.local-db are set as real environment variables, which take
// precedence over .env files, so only the database and storage are swapped.

import { spawn } from "node:child_process";
import { LOCAL_ENV_FILE, readEnvFile, ROOT } from "./db-target.mjs";

const local = readEnvFile(LOCAL_ENV_FILE);
if (!local?.DATABASE_URL) {
  console.error("The local database is not set up yet. Run `npm run db:local:start` first.");
  process.exit(1);
}

console.log(`Using the LOCAL database (${new URL(local.DATABASE_URL).host}).`);
if (local.SUPABASE_STUDIO_URL) console.log(`Browse its data at ${local.SUPABASE_STUDIO_URL}`);

// Extra flags pass through, e.g. `npm run dev:local -- -p 3001`.
const child = spawn(["npx next dev", ...process.argv.slice(2)].join(" "), {
  cwd: ROOT,
  shell: true,
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: local.DATABASE_URL,
    SUPABASE_URL: local.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: local.SUPABASE_SERVICE_ROLE_KEY,
  },
});
child.on("exit", (code) => process.exit(code ?? 0));
