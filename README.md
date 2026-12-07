# MuForge Website

MuForge's website is built with Next.js App Router, React, TypeScript, and Tailwind CSS.

## Run locally

1. Install dependencies with `npm install`.
2. Configure the Resend email settings below.
3. Start the website with `npm run dev`.
4. Open [http://localhost:3000](http://localhost:3000).

## Enquiry email setup (Resend)

The contact form sends submissions through the server-side `app/api/enquiry` route. Email delivery is not active until a Resend account, API key, and verified sender domain are configured.

1. Create a Resend account and add a domain you control under **Domains**.
2. Add the DNS records Resend provides at your domain registrar. Wait until Resend marks the domain as verified.
3. Create an API key with permission to send emails.
4. Copy `.env.example` to `.env.local` in the project root.
5. Replace `re_your_resend_api_key` with your API key. Set `RESEND_FROM_EMAIL` to an address on your verified domain, for example `MuForge Website <enquiries@yourdomain.com>`.
6. Save `.env.local` and restart `npm run dev`.
7. Submit a test enquiry. The recipient is `muforgetech@gmail.com`; replies go to the visitor's email address.

Never commit `.env.local` or expose `RESEND_API_KEY` in a browser variable. `.env*` files are excluded by `.gitignore`. Configure the same two server environment variables in your hosting provider before deploying. Without valid credentials and a verified sender domain, the form shows an error rather than a false success.

## ERP (`/admin`)

A private back office for MuForge's money: clients, GST invoices, payments, expenses and reports. It lives at [http://localhost:3000/admin](http://localhost:3000/admin) and is not linked from the public site. It is excluded from `robots.txt`, and every response carries `X-Robots-Tag: noindex`.

### First sign-in

1. Create the database first (see **Database** below) and put its `DATABASE_URL` in `.env.local`. Nothing under `/admin` works without it.
2. Add `ERP_ADMIN_EMAIL`, `ERP_ADMIN_PASSWORD` (at least 10 characters) and optionally `ERP_ADMIN_NAME` to `.env.local`. See `.env.example`.
3. Restart `npm run dev`, open `/admin` and sign in with those details. The first login creates the account.
4. Remove `ERP_ADMIN_PASSWORD` from `.env.local`. It is ignored once any user exists. Add colleagues under **Settings → Users**.
5. Fill in **Settings → Company & invoices**: address, GSTIN (if registered), PAN, bank and UPI details. These print on every invoice.

### What it does

- **Delivery challans.** Paperwork for goods that move before they are billed — job work, supply on approval, a handover ahead of the invoice. Challans run in their own consecutive series per financial year (`DC/2026-27/0001`), separate from invoices, and carry what Rule 55 asks for: the reason for the movement, both parties' GSTINs, HSN/SAC, quantities, the taxable value, the tax rate and amount, and space for the consignee's signature. Each line has a GST rate, and the challan shows the tax the way an invoice does (CGST + SGST within the business's own state, IGST to other states, nothing if the business is not GST registered), with the same rounding, so it agrees with the invoice to the paisa. Use 0% for job work or goods sent on approval. A challan is still not a tax invoice: the tax is charged on the invoice, and only invoices count in the GST reports. **Create invoice** turns an issued challan into a draft invoice carrying the same lines and GST rates, and records which invoice it became so the same consignment cannot be billed twice. Challans created before tax was added keep their original figures.
- **Invoices.** Drafts are free to edit or delete. Issuing assigns the next number in an unbroken series per financial year (`MF/2026-27/0001`, restarting each April). Tax is CGST + SGST for clients in your state and IGST for everyone else, calculated per rate. Totals are rounded to the rupee and printed in words. An issued invoice freezes the client and company details it was sent with. It can be corrected until a payment is recorded, and voided (keeping its number) if raised in error. **Print / PDF** prints an A4 invoice; choose "Save as PDF" in the print dialog. Supporting **documents** (the client's purchase order, a work order, proof of delivery) can be attached while the invoice is being created, or added later from its page. They are kept privately with the invoice and never printed on it.
- **Payments.** Record full or part payments against issued invoices. "TDS deducted" settles the withheld portion without counting as cash received.
- **Expenses.** Categorised spending, with the GST portion recorded as input tax. Each expense can carry receipts — JPG, PNG, WEBP or PDF, up to 10 MB each — attached in the New Expense form or added later.
- **Reports.** Sales, collections, spending and net cash by month; a GST summary (output vs input tax) to work from for GSTR-1/3B; receivables by age; top clients. CSV exports of the invoice register, payments and expenses.
- **SAP registrations.** Applicants register for SAP FICO / SAP MM training on the public site at `/sap-training/register`, a five-step form (personal, education and work, SAP course, how they heard, review) whose questions change with their answers. A draft is kept in the visitor's browser until they submit. Each registration gets a number in a yearly series (`MF-SAP-2026-0001`); one registration is allowed per email address, and each network address may try five times a minute. The admissions team works through them under **SAP Registrations**: search and filter, a follow-up status and internal notes per applicant, WhatsApp/call/email shortcuts, print to PDF, delete, a CSV export of the filtered list, and analytics on where applicants heard about MuForge. The privacy and terms pages the form links to are `/sap-training/privacy` and `/sap-training/terms`; have them reviewed before taking real registrations. This replaces the separate MuForge SAP Academy app and its Supabase Auth login: every ERP user can see SAP registrations.
- **Roles.** Each login is an **administrator** (everything) or an **accountant** (the money side only: dashboard, invoices, challans, clients, payments, expenses, reports and CSV exports of them, plus their own password). Accountants do not see SAP Registrations or Settings, and cannot open them by URL either: every admin-only page, Server Action and download calls `requireRole("admin")` (`lib/erp/auth.ts`), which sends anyone else to the dashboard. Choose the access level when adding a user under **Settings → Users**, and change it there with **Make accountant / Make administrator**; it takes effect on their next page load. The last active administrator cannot be deactivated or made an accountant.
- **Users and audit.** Each person has their own login. Deactivating a user signs them out immediately. Every change is recorded under **Settings → Backup & activity**.

### Security

Passwords are hashed with scrypt. Sessions are random tokens stored hashed in the database, sent as an `HttpOnly`, `SameSite=Lax` cookie scoped to `/admin` (and `Secure` in production, so serve the site over HTTPS). Sessions last 12 hours. Five failed logins for an email (or 30 from one IP) lock further attempts for 15 minutes. `proxy.ts` only redirects signed-out visitors; every page, Server Action and export re-checks the session itself.

### Database

All ERP data lives in a Supabase Postgres database. There is no file on disk, which is what lets the whole site — public pages and ERP together — run as one Vercel deployment.

**Setting it up**

1. Create a project at [supabase.com](https://supabase.com). Pick the region nearest your users; `ap-south-1` (Mumbai) for India.
2. Run every file in `supabase/migrations/` against it, in number order (`0001`, `0002`, …), either by pasting each into the dashboard's SQL editor or with `supabase db push`. `0001` creates the tables and seeds the company profile; the later files add to it.

   **Upgrading an existing database:** run only the migrations it has not had yet, *before* deploying the code that needs them. Each file says what it changes at the top. For example, `0004_challan_tax.sql` adds tax to delivery challans, and the challan pages fail until it has been run; `0005_invoice_documents.sql` adds invoice documents and browser uploads, and invoice pages and file uploads fail until it has been run; `0006_sap_registrations.sql` adds SAP training registrations, and the public registration form and the SAP Registrations pages fail until it has been run; `0007_user_roles.sql` adds administrator and accountant roles (existing users become administrators), and signing in fails until it has been run. `0008_sap_batches.sql` adds SAP training batches, and the SAP Batches and SAP Registrations pages fail until it has been run; `0009_sap_trainer_role.sql` adds the SAP trainer role, and adding or switching a user to it fails until it has been run.
3. In the dashboard choose **Connect → Transaction pooler** and copy that URI (port 6543). Put it in `.env.local` as `DATABASE_URL`, and add the same variable to the Vercel project.

Use the **transaction pooler**, not the direct connection. Serverless instances are created and destroyed constantly; the pooler is what keeps that from opening thousands of Postgres connections.

`DATABASE_URL` contains the database password. It is a server-only variable: never prefix it with `NEXT_PUBLIC_`, and never commit `.env.local`.

**Checking a database.** `npm run db:check` connects to the live database in `.env.local` and reports, without changing anything: which migrations are applied, whether row-level security is on everywhere, whether the private storage bucket exists, how many admin logins there are, whether the Storage API accepts `SUPABASE_SERVICE_ROLE_KEY`, and how many rows each table holds. It exits non-zero if anything needs fixing. Run it after applying a migration. When you add a migration, add a line for it to `MIGRATIONS` in `scripts/db-check.mjs`.

**A local database.** For trying changes without touching real data, the same schema runs on your machine in Docker. It needs Docker Desktop and the Supabase CLI (`npm i -g supabase`).

| Command | What it does |
| --- | --- |
| `npm run db:local:start` | Starts Supabase in Docker, applies every migration, and writes its connection details to `.env.local-db` (git-ignored). The first run downloads the images. |
| `npm run dev:local` | The dev server against the local database. Plain `npm run dev` still uses the live one. |
| `npm run db:check:local` | The same check, against the local database. |
| `npm run db:local:reset` | Wipes local data and re-applies every migration from scratch. |
| `npm run db:local:stop` | Stops the containers. Data is kept for the next start. |

Browse the local data in Supabase Studio at <http://127.0.0.1:54323>; browse the live data in the Supabase dashboard's Table Editor. On the first local sign-in at `/admin`, `ERP_ADMIN_EMAIL` and `ERP_ADMIN_PASSWORD` from `.env.local` create the admin account, as they did for the live database. Local settings are in `supabase/config.toml`.

### File storage

Invoice documents and expense receipts go to a Supabase Storage bucket called `expense-attachments` (created by `0002_challans_and_attachments.sql`), under `invoices/` and `expenses/` paths. The bucket is **private**: nothing is served from Supabase directly. Every download goes through `/admin/attachments/<invoice|expense>/<id>`, which checks the session first and returns the file with `Content-Disposition: attachment`, `nosniff` and a sandbox CSP, since these bytes were uploaded by a person and are served from the ERP's own origin. SVG is deliberately not an accepted type.

**Uploads go straight from the browser to Storage**, not through the app. A file sent through a Server Action would hit Next.js's 1 MB request limit, and Vercel's 4.5 MB function limit, so an ordinary phone photo would fail. Instead:

1. When a form with files is submitted, the server checks the session and each file's type and size, then issues a signed upload URL per file. The URL is valid for two hours and only for a path the server chose. It records each path in `pending_uploads`.
2. The browser uploads each file to its URL.
3. The save that follows claims those paths. It accepts only paths issued to the same person for the same kind of record, asks Storage what was actually stored, and refuses anything that is not an allowed type and size. Files that do not make it are reported on the page; the invoice or expense is saved regardless.

Uploads that are never claimed (a form abandoned after its files went up) are deleted, files and all, after a day. Deleting a draft invoice or an expense deletes its files too.

This needs `SUPABASE_SERVICE_ROLE_KEY` in the environment (Supabase dashboard → Project settings → API). That key bypasses row-level security, so treat it exactly like the database password: server-side only, never `NEXT_PUBLIC_`.

**Backups.** Supabase takes its own, and **Settings → Backup & activity → Download backup** gives you a JSON copy — one array of rows per table, read inside a single transaction so the tables agree with each other. Take one weekly and keep it somewhere else.

**Dialect.** Queries are written with `?` and `@named` placeholders, which `lib/erp/db.ts` rewrites to `$1..$n`. Dates and timestamps are stored as text (`YYYY-MM-DD` and ISO-8601 UTC) and flags as integer 0/1, matching what the forms submit. Every camelCase column alias is quoted, because Postgres folds unquoted identifiers to lower case. All SQL is confined to `lib/erp/data/`.

### Where the code is

| Path | Purpose |
| --- | --- |
| `app/(site)/` | The public website (moved into a route group; URLs are unchanged) |
| `app/(site)/sap-training/register/` | Public SAP registration form and its Server Action |
| `lib/sap/registration.ts` | SAP registration questions and validation, shared by the form and the server |
| `app/admin/login/` | Sign-in page |
| `app/admin/(erp)/` | ERP pages: dashboard, invoices, clients, payments, expenses, reports, settings |
| `app/admin/_actions/` | Server Actions (all mutations) |
| `app/admin/export/`, `app/admin/backup/` | CSV and database downloads |
| `lib/erp/` | Auth, database, GST rules, money and invoice maths |
| `lib/erp/data/` | Data access layer: every SQL query |
| `components/erp/` | Shared ERP UI, including the printable invoice document |

GST slabs offered on invoice lines are in `lib/erp/gst.ts` (`gstRatesBp`). Edit that list if your supplies need another rate.

## Checks

Run `npm run lint` and `npm run build` to check the source and production build.
