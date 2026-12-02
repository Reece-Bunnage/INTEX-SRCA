/**
 * 06 One consent register for both sources (routes/office.js /office/consent,
 * public/js/work/record-form.js photo questions):
 *   - consent the office records: subject, child/guardian, method, what it covers
 *   - agreement given on the phone for one photo: entry + media
 * Status is derived (withdrawn_at IS NULL = active); no status column.
 * A photo's consent must belong to the same entry as the photo (composite FK).
 *
 * Backfill: existing rows can only be phone photo consents: covers_photo,
 * method 'Recorded on phone', recorded_by = the entry's worker. Rows without a
 * photo stop the migration (their subject and coverage are unknown).
 *
 * Rollback limits: refuses while office-recorded consents (no field entry) exist.
 */
const { run, assertNone } = require('../migration-helpers');

exports.up = async (knex) => {
  await assertNone(knex, 'SELECT consent_id FROM public.consent_record WHERE media_id IS NULL',
    'consent_record rows without a photo; decide their subject and coverage before migrating');
  await assertNone(knex, `
    SELECT c.consent_id FROM public.consent_record c JOIN public.entry_media m ON m.media_id = c.media_id
     WHERE m.entry_id <> c.entry_id`,
  'consent_record rows whose photo belongs to a different field entry');

  await run(knex,
    `ALTER TABLE public.consent_record
       ALTER COLUMN entry_id DROP NOT NULL,
       ADD COLUMN subject_name varchar(120),
       ADD COLUMN subject_is_child boolean NOT NULL DEFAULT false,
       ADD COLUMN method varchar(30),
       ADD COLUMN covers_photo boolean NOT NULL DEFAULT false,
       ADD COLUMN covers_story boolean NOT NULL DEFAULT false,
       ADD COLUMN covers_name boolean NOT NULL DEFAULT false,
       ADD COLUMN notes varchar(500),
       ADD COLUMN recorded_by bigint REFERENCES public.staff_user (staff_id),
       ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
       ADD COLUMN withdrawn_by bigint REFERENCES public.staff_user (staff_id),
       ADD COLUMN withdrawal_reason varchar(300)`,
    `UPDATE public.consent_record c
        SET covers_photo = true, method = 'Recorded on phone',
            subject_is_child = c.is_guardian, recorded_by = e.recorded_by
       FROM public.field_entry e WHERE e.entry_id = c.entry_id`,
    `ALTER TABLE public.consent_record
       ALTER COLUMN method SET NOT NULL,
       ALTER COLUMN recorded_by SET NOT NULL,
       DROP CONSTRAINT consent_record_media_id_fkey,
       ADD CONSTRAINT consent_record_media_entry_fkey FOREIGN KEY (media_id, entry_id)
         REFERENCES public.entry_media (media_id, entry_id),
       ADD CONSTRAINT consent_record_media_needs_entry CHECK (media_id IS NULL OR entry_id IS NOT NULL),
       ADD CONSTRAINT consent_record_media_covers_photo CHECK (media_id IS NULL OR covers_photo),
       ADD CONSTRAINT consent_record_subject_check CHECK (subject_name IS NOT NULL OR media_id IS NOT NULL),
       ADD CONSTRAINT consent_record_covers_check CHECK (covers_photo OR covers_story OR covers_name),
       ADD CONSTRAINT consent_record_child_check CHECK (NOT subject_is_child OR is_guardian),
       ADD CONSTRAINT consent_record_method_check
         CHECK (method IN ('Signed form', 'Verbal, witnessed', 'Online form', 'Other', 'Recorded on phone')),
       ADD CONSTRAINT consent_record_withdrawal_check
         CHECK (withdrawn_at IS NOT NULL OR (withdrawn_by IS NULL AND withdrawal_reason IS NULL)),
       ADD CONSTRAINT consent_record_given_by_not_blank CHECK (btrim(consented_by_name) <> '')`,
    'CREATE INDEX consent_record_entry_id_idx ON public.consent_record (entry_id) WHERE entry_id IS NOT NULL',
    'CREATE INDEX consent_record_media_id_idx ON public.consent_record (media_id) WHERE media_id IS NOT NULL',
  );
};

exports.down = async (knex) => {
  await assertNone(knex, 'SELECT consent_id FROM public.consent_record WHERE entry_id IS NULL',
    'Cannot restore consent_record.entry_id NOT NULL: these consents were recorded by the office');
  await run(knex,
    'DROP INDEX public.consent_record_media_id_idx',
    'DROP INDEX public.consent_record_entry_id_idx',
    `ALTER TABLE public.consent_record
       DROP CONSTRAINT consent_record_given_by_not_blank,
       DROP CONSTRAINT consent_record_withdrawal_check,
       DROP CONSTRAINT consent_record_method_check,
       DROP CONSTRAINT consent_record_child_check,
       DROP CONSTRAINT consent_record_covers_check,
       DROP CONSTRAINT consent_record_subject_check,
       DROP CONSTRAINT consent_record_media_covers_photo,
       DROP CONSTRAINT consent_record_media_needs_entry,
       DROP CONSTRAINT consent_record_media_entry_fkey,
       ADD CONSTRAINT consent_record_media_id_fkey FOREIGN KEY (media_id) REFERENCES public.entry_media (media_id),
       DROP COLUMN withdrawal_reason,
       DROP COLUMN withdrawn_by,
       DROP COLUMN created_at,
       DROP COLUMN recorded_by,
       DROP COLUMN notes,
       DROP COLUMN covers_name,
       DROP COLUMN covers_story,
       DROP COLUMN covers_photo,
       DROP COLUMN method,
       DROP COLUMN subject_is_child,
       DROP COLUMN subject_name,
       ALTER COLUMN entry_id SET NOT NULL`,
  );
};
