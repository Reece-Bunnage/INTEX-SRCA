-- Versioned public pages, business profiles and program-result snapshots.
-- Apply as schema owner before deploying the matching application.
-- Existing public content is retained until staff explicitly publish changes.
BEGIN;
CREATE TABLE IF NOT EXISTS public.site_page_publication (
  page_key text PRIMARY KEY,
  published_version integer,
  generation integer NOT NULL DEFAULT 0 CHECK (generation >= 0),
  published_by bigint REFERENCES public.staff_user(staff_id),
  published_at timestamptz,
  FOREIGN KEY (page_key, published_version)
    REFERENCES public.site_page_revision(page_key, version)
);
CREATE TABLE IF NOT EXISTS public.site_page_publication_event (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_key text NOT NULL,
  version integer,
  action text NOT NULL CHECK (action IN ('published', 'unpublished')),
  staff_id bigint REFERENCES public.staff_user(staff_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (page_key, version) REFERENCES public.site_page_revision(page_key, version)
);
CREATE INDEX IF NOT EXISTS site_publication_event_key_idx
  ON public.site_page_publication_event(page_key, event_id);
GRANT SELECT, INSERT, UPDATE ON public.site_page_publication TO srca_app;
GRANT SELECT, INSERT ON public.site_page_publication_event TO srca_app;
GRANT USAGE, SELECT ON SEQUENCE public.site_page_publication_event_event_id_seq TO srca_app;
COMMIT;
