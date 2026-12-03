-- Apply as schema owner before deploying the admin audit page.
BEGIN;
ALTER TABLE public.audit_event
  ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS audit_event_time_idx
  ON public.audit_event (created_at DESC, audit_event_id DESC);
CREATE INDEX IF NOT EXISTS audit_event_staff_time_idx
  ON public.audit_event (staff_id, created_at DESC);
-- Audit history is append-only for the application role.
REVOKE UPDATE, DELETE ON public.audit_event FROM srca_app;
GRANT SELECT, INSERT ON public.audit_event TO srca_app;
COMMIT;
