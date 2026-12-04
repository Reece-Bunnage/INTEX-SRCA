-- Published stories quote the website's results as {{key}} placeholders
-- (data/impact.js fillFigures) instead of typed numbers, so a story can't
-- disagree with the results card above it on the same pillar page.
--
--   school-fees-977   977 children            -> {{children-in-school}}
--   wash-105          105 stations, 450 people -> {{wash-stations}}, {{people-served}}
--   job-first         110 local people        -> {{local-employees}}
--
-- DEPLOY THE APP FIRST. Code from before this change prints the placeholders
-- as written.
--
-- Each story gets a new version, published, with the old one kept, so staff
-- can restore it from the story's history. A story is changed only if its
-- published version is its newest and still has the wording imported from
-- data/content.js; anything staff have edited is left alone. Safe to re-run.
-- The app account (srca_app) can apply it: it already inserts story versions.
BEGIN;

CREATE TEMP TABLE story_figure_edit (
  slug text PRIMARY KEY,
  title_from text, title_to text,
  body1_from text, body1_to text,
  body2_from text, body2_to text
) ON COMMIT DROP;

INSERT INTO story_figure_edit VALUES
  ('school-fees-977',
   '977 children in school this year.', '{{children-in-school}} children in school this year.',
   'This year SR&C kept 977 children and youth in school', 'This year SR&C kept {{children-in-school}} children and youth in school',
   '', ''),
  ('wash-105',
   'Safe water and sanitation at 105 homes.', 'Safe water and sanitation at {{wash-stations}} homes.',
   'SR&C has built 105 WASH stations', 'SR&C has built {{wash-stations}} WASH stations',
   'together they give more than 450 people safe water', 'together they give {{people-served}} people safe water'),
  ('job-first',
   'A job first, then a business.', 'A job first, then a business.',
   'Today it employs 110 local people,', 'Today it employs {{local-employees}} local people,',
   '', '');

INSERT INTO public.story_revision
  (story_id, version, title, pillar_slug, body, person_label, consent_id, photo_key, source_note, change_note)
SELECT r.story_id, r.version + 1,
       e.title_to, r.pillar_slug,
       replace(replace(r.body, e.body1_from, e.body1_to), e.body2_from, e.body2_to),
       r.person_label, r.consent_id, r.photo_key,
       'From SR&C’s Company Profile. Figures are SR&C’s latest approved results.',
       'Figures now follow the approved results (migration 019)'
FROM public.story s
JOIN story_figure_edit e ON e.slug = s.slug
JOIN public.story_revision r ON r.story_id = s.story_id AND r.version = s.published_version
WHERE s.hidden_reason IS NULL
  AND r.version = (SELECT max(version) FROM public.story_revision x WHERE x.story_id = s.story_id)
  AND r.title = e.title_from
  AND strpos(r.body, e.body1_from) > 0
  AND (e.body2_from = '' OR strpos(r.body, e.body2_from) > 0);

UPDATE public.story s
SET published_version = r.version, published_at = now()
FROM public.story_revision r
WHERE r.story_id = s.story_id
  AND r.version > s.published_version
  AND r.change_note = 'Figures now follow the approved results (migration 019)';

COMMIT;
