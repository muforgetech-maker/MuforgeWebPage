-- The SAP trainer role.
--
--   sap_trainer  SAP training only: SAP Batches and SAP Registrations
--                (seats, student details, follow-up status and notes,
--                adding and moving students between batches), plus changing
--                their own password. No money pages, no settings, and they
--                cannot delete registrations or batches or export the
--                applicant list.
--
-- Adds a value to the role check from 0007; existing users are unchanged.
-- Run it before giving anyone the role: until then, saving a user as an SAP
-- trainer fails.

ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'accountant', 'sap_trainer'));
