-- Two-step sign-in (MFA) with an authenticator app.
--
-- staff_user.mfa_enabled (already in the schema) says whether a staff member
-- must enter a code after their password or Google sign-in. This table holds
-- their authenticator secret, encrypted by the app (AES-256-GCM, key in
-- MFA_ENCRYPTION_KEY), so a copy of the table alone can't produce codes.
--
--   confirmed_at    null until they scan the QR code and enter a first code
--   last_used_step  the 30-second step of the last code accepted, so a code
--                   can't be used twice
--
-- A new table rather than new staff_user columns, because the account that
-- runs migrations doesn't own staff_user. Only adds things; safe to run twice.

BEGIN;

CREATE TABLE IF NOT EXISTS public.staff_mfa (
  staff_id bigint PRIMARY KEY REFERENCES public.staff_user(staff_id) ON DELETE CASCADE,
  secret_encrypted text NOT NULL,
  confirmed_at timestamptz,
  last_used_step bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_mfa TO srca_app;

COMMIT;
