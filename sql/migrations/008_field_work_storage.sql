-- Durable mobile work records and private evidence. Apply as schema owner.
-- Existing entries are retained; a phone entry may await a work-item link.
BEGIN;
-- Migration 018 drops work_item_id, so skip this when it's gone (this file can be run again).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'field_entry' AND column_name = 'work_item_id') THEN
    ALTER TABLE public.field_entry ALTER COLUMN work_item_id DROP NOT NULL;
  END IF;
END
$$;
ALTER TABLE public.field_entry
  ADD COLUMN IF NOT EXISTS client_uuid uuid UNIQUE,
  ADD COLUMN IF NOT EXISTS client_revision uuid,
  ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD COLUMN IF NOT EXISTS location_accuracy double precision,
  ADD COLUMN IF NOT EXISTS photos_expected integer NOT NULL DEFAULT 0 CHECK (photos_expected BETWEEN 0 AND 3),
  ADD COLUMN IF NOT EXISTS expected_photo_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS review_note text,
  ADD COLUMN IF NOT EXISTS conflicts jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS field_entry_worker_idx ON public.field_entry(recorded_by);
CREATE INDEX IF NOT EXISTS field_entry_review_idx ON public.field_entry(review_status);
ALTER TABLE public.entry_media
  ADD COLUMN IF NOT EXISTS client_uuid uuid UNIQUE,
  ADD COLUMN IF NOT EXISTS jpeg_bytes bytea CHECK (octet_length(jpeg_bytes) <= 1200000),
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS removed_at timestamptz;
CREATE INDEX IF NOT EXISTS entry_media_entry_idx ON public.entry_media(entry_id);
GRANT SELECT, INSERT, UPDATE ON public.field_entry, public.entry_media TO srca_app;
GRANT USAGE, SELECT ON SEQUENCE public.field_entry_entry_id_seq, public.entry_media_media_id_seq TO srca_app;
COMMIT;
