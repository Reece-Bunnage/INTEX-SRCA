-- Add storage for the current office prototype's inquiry follow-ups,
-- page revisions, and story drafts. Apply once as a schema owner.
BEGIN;

ALTER TABLE public.inquiry
  ADD COLUMN follow_up_on date,
  ADD COLUMN follow_up_note varchar(300);

CREATE TABLE public.site_page_revision (
  page_key text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  content jsonb NOT NULL,
  author_staff_id bigint REFERENCES public.staff_user(staff_id),
  change_note varchar(200),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (page_key, version)
);

CREATE TABLE public.story (
  story_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  published_version integer,
  published_at timestamptz,
  published_by bigint REFERENCES public.staff_user(staff_id),
  hidden_reason text
);

CREATE TABLE public.story_revision (
  story_id bigint NOT NULL REFERENCES public.story(story_id),
  version integer NOT NULL CHECK (version > 0),
  title varchar(150) NOT NULL,
  pillar_slug varchar(30) NOT NULL,
  body text NOT NULL,
  person_label varchar(80),
  consent_id bigint REFERENCES public.consent_record(consent_id),
  photo_key text,
  change_note varchar(200),
  created_by bigint REFERENCES public.staff_user(staff_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, version)
);

ALTER TABLE public.story
  ADD CONSTRAINT story_published_revision_fk
  FOREIGN KEY (story_id, published_version)
  REFERENCES public.story_revision(story_id, version);

COMMIT;
