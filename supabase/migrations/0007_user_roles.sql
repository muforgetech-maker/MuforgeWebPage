-- What each ERP login is allowed to do.
--
--   admin       everything: money, SAP registrations, company settings,
--               users, backups and the activity log
--   accountant  the money side only: dashboard, invoices, delivery
--               challans, clients, payments, expenses and reports, plus
--               changing their own password
--
-- Every existing user becomes an admin, so nobody loses access. The role is
-- read from this column on every request, so changing it under Settings >
-- Users takes effect immediately, without signing anyone out.
--
-- Run this before deploying the code that uses it: sign-in fails until the
-- column exists.

ALTER TABLE users
  ADD COLUMN role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'accountant'));
