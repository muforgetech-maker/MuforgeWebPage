// The local database: Supabase running in Docker, with every migration in
// supabase/migrations applied.
//
//   npm run db:local:start   start it (first run downloads the images) and
//                            write its connection details to .env.local-db
//   npm run db:local:stop    stop it; data is kept for next time
//   npm run db:local:reset   wipe local data and re-apply every migration
//
// Needs Docker Desktop running and the Supabase CLI (`npm i -g supabase`).
// Nothing here touches the live database.

import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { LOCAL_ENV_FILE, ROOT } from "./db-target.mjs";

// Only what the site needs: Postgres, Storage (receipts and invoice
// documents), the API gateway in front of it, and Studio to browse the data.
const EXCLUDED = "realtime,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor";

// A shell finds the CLI on PATH on Windows (supabase.cmd) as well as macOS
// and Linux. The arguments are this file's own constants, never user input.
function supabase(args, options = {}) {
  const result = spawnSync(`supabase ${args.join(" ")}`, { cwd: ROOT, shell: true, encoding: "utf8", ...options });
  if (result.error) {
    console.error("Could not run the Supabase CLI. Install it with `npm i -g supabase`.");
    process.exit(1);
  }
  return result;
}

function writeLocalEnv() {
  const status = supabase(["status", "-o", "json"], { stdio: ["ignore", "pipe", "inherit"] });
  if (status.status !== 0) process.exit(status.status ?? 1);
  const json = status.stdout.slice(status.stdout.indexOf("{"), status.stdout.lastIndexOf("}") + 1);
  const values = JSON.parse(json);
  const serviceKey = values.SERVICE_ROLE_KEY ?? values.SECRET_KEY;
  writeFileSync(
    LOCAL_ENV_FILE,
    [
      "# Written by `npm run db:local:start`. Points the site at the local Supabase",
      "# stack in Docker. Used only by `npm run dev:local` and `npm run db:check:local`;",
      "# plain `npm run dev` keeps using the live database in .env.local.",
      "# These are the CLI's fixed local-only credentials, not live secrets.",
      `DATABASE_URL=${values.DB_URL}`,
      `SUPABASE_URL=${values.API_URL}`,
      `SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`,
      `SUPABASE_STUDIO_URL=${values.STUDIO_URL}`,
      "",
    ].join("\n"),
  );
  console.log(`\nLocal database ready.`);
  console.log(`  Browse the data (Supabase Studio): ${values.STUDIO_URL}`);
  console.log(`  Run the site against it:           npm run dev:local`);
  console.log(`  Check it:                          npm run db:check:local\n`);
}

const command = process.argv[2];
if (command === "start") {
  const started = supabase(["start", "-x", EXCLUDED], { stdio: "inherit" });
  if (started.status !== 0) process.exit(started.status ?? 1);
  writeLocalEnv();
} else if (command === "stop") {
  process.exit(supabase(["stop"], { stdio: "inherit" }).status ?? 1);
} else if (command === "reset") {
  const reset = supabase(["db", "reset", "--local"], { stdio: "inherit" });
  process.exit(reset.status ?? 1);
} else {
  console.error("Usage: node scripts/db-local.mjs start|stop|reset");
  process.exit(1);
}
