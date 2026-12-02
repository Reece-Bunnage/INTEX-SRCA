-- Stores the fields currently collected by the university application form.
-- Project slugs refer to the current project board in data/university-projects.js.
BEGIN;

CREATE TABLE public.university_application (
  application_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  problem_slug text NOT NULL,
  team_name varchar(120) NOT NULL,
  university varchar(150) NOT NULL,
  program varchar(150) NOT NULL,
  contact_name varchar(100) NOT NULL,
  email varchar(254) NOT NULL,
  team_size integer NOT NULL CHECK (team_size BETWEEN 1 AND 12),
  advisor varchar(100),
  approach text NOT NULL,
  experience text,
  availability varchar(150) NOT NULL,
  milestone_agreement boolean NOT NULL,
  consent_to_contact boolean NOT NULL,
  status text NOT NULL DEFAULT 'Submitted',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX university_application_created_at_idx
  ON public.university_application (created_at DESC);
CREATE INDEX university_application_problem_slug_idx
  ON public.university_application (problem_slug);

COMMIT;
