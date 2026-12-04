-- Admins can delete reports that were already checked. Apply as schema owner
-- before deploying the delete button.
--
-- A deleted report keeps its row, marked deleted, instead of being removed:
-- phones resend any record the office no longer lists, so the row is what
-- tells a phone to drop its copy instead of sending it back. It also keeps
-- consent, metric and donor-update links valid and leaves the audit trail
-- whole. Its photos are erased (jpeg_bytes set to NULL) when it is deleted.
BEGIN;
ALTER TABLE public.field_entry
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS field_entry_deleted_worker_idx
  ON public.field_entry (recorded_by) WHERE deleted_at IS NOT NULL;
COMMIT;
