BEGIN;

INSERT INTO public.support_type (support_name)
SELECT 'Funding proposal'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.support_type
  WHERE support_name = 'Funding proposal'
);

COMMIT;
