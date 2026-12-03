-- University projects: scores staff give to Anyone, Anywhere challenge
-- pitches (admin site, University projects; data/project-scores.js).
--
-- project_score  one row per scored team: who they are, the 1-4 score for
--                each rubric part (scores, keyed by the rubric in
--                data/university-projects.js), the total, notes, and who
--                scored it and when.
--
-- Only adds things; safe to run twice.

BEGIN;

CREATE TABLE IF NOT EXISTS public.project_score (
  score_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_name varchar(120) NOT NULL CHECK (btrim(team_name) <> ''),
  university varchar(120),
  scores jsonb NOT NULL,
  total smallint NOT NULL CHECK (total >= 0),
  notes varchar(1000),
  scored_by bigint REFERENCES public.staff_user(staff_id) ON DELETE SET NULL,
  scored_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.project_score TO srca_app;
GRANT USAGE, SELECT ON SEQUENCE public.project_score_score_id_seq TO srca_app;

COMMIT;
