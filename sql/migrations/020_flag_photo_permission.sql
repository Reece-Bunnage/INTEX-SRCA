-- Adds the Solomon Islands page's flag photo (women dressed in the colours of
-- the flag) to Photo permission, approved. From SR&C's Box folder; use
-- confirmed 3 December 2026. No children are shown.
--
-- After this runs, the photo shows on /solomon-islands, and staff can edit or
-- remove it in the office under Photo permission like every other photo.
-- Safe to re-run: an existing record for this photo is left alone.
BEGIN;
INSERT INTO public.site_photo (photo_key, caption, alt_text, includes_children, approved,
  confirmed_by, confirmed_on, guardian_consent, guardian_name, notes)
VALUES ('flag-day-women', 'Dressed in the colours of the flag.',
  'A group of smiling women dressed in the blue, green and yellow of the Solomon Islands flag, with flowers in their hair.',
  false, true, 'SR&C, via the project team (Box folder)', '2026-12-03', false, '',
  'Record who consented in SR&C’s consent log.')
ON CONFLICT (photo_key) DO NOTHING;
COMMIT;
