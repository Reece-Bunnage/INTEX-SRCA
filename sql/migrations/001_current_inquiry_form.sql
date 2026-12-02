BEGIN;

ALTER TABLE public.inquiry
  ADD COLUMN IF NOT EXISTS university_name VARCHAR(150),
  ADD COLUMN IF NOT EXISTS equipment_description TEXT,
  ADD COLUMN IF NOT EXISTS wants_instructions BOOLEAN;

INSERT INTO public.pillar (name, description)
SELECT 'Basic human needs',
       'Support for safe shelter, clean water, sanitation, and emergency relief.'
WHERE NOT EXISTS (
  SELECT 1 FROM public.pillar WHERE name = 'Basic human needs'
);

INSERT INTO public.pillar (name, description)
SELECT 'Not sure yet',
       'The inquiry contact is not yet sure which area they would like to support.'
WHERE NOT EXISTS (
  SELECT 1 FROM public.pillar WHERE name = 'Not sure yet'
);

INSERT INTO public.support_type (support_name)
SELECT labels.support_name
FROM (VALUES
  ('Financial gift'),
  ('Phone or equipment donation'),
  ('Skills, volunteering or mentoring'),
  ('Partnership or project'),
  ('Not sure yet')
) AS labels(support_name)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.support_type existing
  WHERE existing.support_name = labels.support_name
);

COMMIT;

