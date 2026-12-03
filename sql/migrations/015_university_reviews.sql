-- Saved admin reviews of the university challenge's emailed pitches.
BEGIN;
CREATE TABLE public.university_review (
  review_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_name varchar(120) NOT NULL CHECK (btrim(team_name) <> ''),
  university varchar(120) NOT NULL DEFAULT '',
  person smallint NOT NULL CHECK (person BETWEEN 1 AND 4),
  problem smallint NOT NULL CHECK (problem BETWEEN 1 AND 4),
  solution smallint NOT NULL CHECK (solution BETWEEN 1 AND 4),
  fit smallint NOT NULL CHECK (fit BETWEEN 1 AND 4),
  sustain smallint NOT NULL CHECK (sustain BETWEEN 1 AND 4),
  src_role smallint NOT NULL CHECK (src_role BETWEEN 1 AND 4),
  notes varchar(1000) NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX university_review_updated_idx ON public.university_review (updated_at DESC, review_id DESC);
GRANT SELECT, INSERT, UPDATE ON public.university_review TO srca_app;
GRANT USAGE, SELECT ON SEQUENCE public.university_review_review_id_seq TO srca_app;
COMMIT;
