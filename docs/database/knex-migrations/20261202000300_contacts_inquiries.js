/**
 * 03 Contacts and inquiries: the office CRM (routes/office.js, data/office-demo.js).
 *   contact   email optional (phone-only contacts), case-insensitive unique email,
 *             optional country, newsletter preference, created/updated times
 *   inquiry   follow-up date and note, closed_at, updated_at, allowed values
 *   children  notes, pillars and support rows are deleted with their inquiry
 *
 * Backfill: blank country -> NULL; contact times and newsletter preference from
 * the contact's inquiries (opted in on any submission = opted in).
 *
 * Rollback limits: refuses while phone-only contacts exist (email was NOT NULL);
 * blank countries come back as ''; follow-up dates and notes are lost.
 */
const { run, assertNone } = require('../migration-helpers');

exports.up = async (knex) => {
  await assertNone(knex, `
    SELECT lower(email) FROM public.contact GROUP BY lower(email) HAVING count(*) > 1`,
  'contact emails that differ only by letter case; merge these contacts first');
  await assertNone(knex, `
    SELECT DISTINCT status FROM public.inquiry
     WHERE status NOT IN ('New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed')`,
  'inquiry.status values the app does not use');
  await assertNone(knex, `
    SELECT DISTINCT inquiry_type FROM public.inquiry
     WHERE inquiry_type NOT IN ('donor', 'funder', 'university', 'business', 'volunteer', 'other')`,
  'inquiry.inquiry_type values the app does not use');
  await assertNone(knex, `
    SELECT DISTINCT giving_range FROM public.inquiry
     WHERE giving_range NOT IN ('discuss', 'under-100', '100-499', '500-1999', '2000-9999', '10000-plus')`,
  'inquiry.giving_range values the app does not use');

  await run(knex,
    `ALTER TABLE public.contact
       ALTER COLUMN email DROP NOT NULL,
       ALTER COLUMN country_region DROP NOT NULL,
       ADD COLUMN newsletter_opt_in boolean NOT NULL DEFAULT false,
       ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
       ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now()`,
    "UPDATE public.contact SET country_region = NULL WHERE btrim(country_region) = ''",
    `UPDATE public.contact c
        SET newsletter_opt_in = s.any_opt_in, created_at = s.first_at, updated_at = s.latest_at
       FROM (SELECT contact_id, bool_or(newsletter_opt_in) AS any_opt_in,
                    min(created_at) AS first_at, max(created_at) AS latest_at
               FROM public.inquiry GROUP BY contact_id) s
      WHERE s.contact_id = c.contact_id`,
    'ALTER TABLE public.contact DROP CONSTRAINT contact_email_key',
    'CREATE UNIQUE INDEX contact_email_lower_key ON public.contact (lower(email)) WHERE email IS NOT NULL',
    `ALTER TABLE public.contact
       ADD CONSTRAINT contact_email_or_phone CHECK (email IS NOT NULL OR phone IS NOT NULL),
       ADD CONSTRAINT contact_email_format CHECK (email IS NULL OR email ~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'),
       ADD CONSTRAINT contact_name_not_blank CHECK (btrim(name) <> '')`,
    'CREATE INDEX contact_organization_id_idx ON public.contact (organization_id)',

    `ALTER TABLE public.inquiry
       ADD COLUMN follow_up_on date,
       ADD COLUMN follow_up_note varchar(300),
       ADD COLUMN closed_at timestamptz,
       ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now()`,
    'UPDATE public.inquiry SET updated_at = created_at',
    `ALTER TABLE public.inquiry
       ADD CONSTRAINT inquiry_status_check
         CHECK (status IN ('New', 'Contacted', 'In conversation', 'Partner/Donor', 'Closed')),
       ADD CONSTRAINT inquiry_type_check
         CHECK (inquiry_type IN ('donor', 'funder', 'university', 'business', 'volunteer', 'other')),
       ADD CONSTRAINT inquiry_giving_range_check
         CHECK (giving_range IN ('discuss', 'under-100', '100-499', '500-1999', '2000-9999', '10000-plus')),
       ADD CONSTRAINT inquiry_closed_at_check CHECK (closed_at IS NULL OR status = 'Closed'),
       ADD CONSTRAINT inquiry_message_not_blank CHECK (btrim(message) <> '')`,

    `ALTER TABLE public.inquiry_note
       DROP CONSTRAINT inquiry_note_inquiry_id_fkey,
       ADD CONSTRAINT inquiry_note_inquiry_id_fkey FOREIGN KEY (inquiry_id)
         REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE,
       ADD CONSTRAINT inquiry_note_text_not_blank CHECK (btrim(note_text) <> '')`,
    `ALTER TABLE public.inquiry_pillar
       DROP CONSTRAINT inquiry_pillar_inquiry_id_fkey,
       ADD CONSTRAINT inquiry_pillar_inquiry_id_fkey FOREIGN KEY (inquiry_id)
         REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE`,
    `ALTER TABLE public.inquiry_support
       DROP CONSTRAINT inquiry_support_inquiry_id_fkey,
       ADD CONSTRAINT inquiry_support_inquiry_id_fkey FOREIGN KEY (inquiry_id)
         REFERENCES public.inquiry (inquiry_id) ON DELETE CASCADE`,
    `ALTER TABLE public.inquiry
       DROP CONSTRAINT inquiry_assigned_staff_id_fkey,
       ADD CONSTRAINT inquiry_assigned_staff_id_fkey FOREIGN KEY (assigned_staff_id)
         REFERENCES public.staff_user (staff_id) ON DELETE SET NULL`,

    'CREATE INDEX inquiry_contact_id_idx ON public.inquiry (contact_id)',
    'CREATE INDEX inquiry_created_at_idx ON public.inquiry (created_at DESC)',
    "CREATE INDEX inquiry_open_assignee_idx ON public.inquiry (assigned_staff_id) WHERE status <> 'Closed'",
    "CREATE INDEX inquiry_follow_up_due_idx ON public.inquiry (follow_up_on) WHERE follow_up_on IS NOT NULL AND status <> 'Closed'",
    'CREATE INDEX inquiry_note_inquiry_id_idx ON public.inquiry_note (inquiry_id, created_at DESC)',
    'CREATE INDEX inquiry_pillar_pillar_id_idx ON public.inquiry_pillar (pillar_id)',
    'CREATE INDEX inquiry_support_type_idx ON public.inquiry_support (support_type_id)',
  );
};

exports.down = async (knex) => {
  await assertNone(knex, 'SELECT contact_id FROM public.contact WHERE email IS NULL',
    'Cannot restore contact.email NOT NULL: these contacts have only a phone number');
  await run(knex,
    'DROP INDEX public.inquiry_support_type_idx',
    'DROP INDEX public.inquiry_pillar_pillar_id_idx',
    'DROP INDEX public.inquiry_note_inquiry_id_idx',
    'DROP INDEX public.inquiry_follow_up_due_idx',
    'DROP INDEX public.inquiry_open_assignee_idx',
    'DROP INDEX public.inquiry_created_at_idx',
    'DROP INDEX public.inquiry_contact_id_idx',
    `ALTER TABLE public.inquiry
       DROP CONSTRAINT inquiry_assigned_staff_id_fkey,
       ADD CONSTRAINT inquiry_assigned_staff_id_fkey FOREIGN KEY (assigned_staff_id) REFERENCES public.staff_user (staff_id)`,
    `ALTER TABLE public.inquiry_support
       DROP CONSTRAINT inquiry_support_inquiry_id_fkey,
       ADD CONSTRAINT inquiry_support_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES public.inquiry (inquiry_id)`,
    `ALTER TABLE public.inquiry_pillar
       DROP CONSTRAINT inquiry_pillar_inquiry_id_fkey,
       ADD CONSTRAINT inquiry_pillar_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES public.inquiry (inquiry_id)`,
    `ALTER TABLE public.inquiry_note
       DROP CONSTRAINT inquiry_note_text_not_blank,
       DROP CONSTRAINT inquiry_note_inquiry_id_fkey,
       ADD CONSTRAINT inquiry_note_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES public.inquiry (inquiry_id)`,
    `ALTER TABLE public.inquiry
       DROP CONSTRAINT inquiry_message_not_blank,
       DROP CONSTRAINT inquiry_closed_at_check,
       DROP CONSTRAINT inquiry_giving_range_check,
       DROP CONSTRAINT inquiry_type_check,
       DROP CONSTRAINT inquiry_status_check,
       DROP COLUMN updated_at,
       DROP COLUMN closed_at,
       DROP COLUMN follow_up_note,
       DROP COLUMN follow_up_on`,
    'DROP INDEX public.contact_organization_id_idx',
    `ALTER TABLE public.contact
       DROP CONSTRAINT contact_name_not_blank,
       DROP CONSTRAINT contact_email_format,
       DROP CONSTRAINT contact_email_or_phone`,
    'DROP INDEX public.contact_email_lower_key',
    "UPDATE public.contact SET country_region = '' WHERE country_region IS NULL",
    `ALTER TABLE public.contact
       DROP COLUMN updated_at,
       DROP COLUMN created_at,
       DROP COLUMN newsletter_opt_in,
       ALTER COLUMN country_region SET NOT NULL,
       ALTER COLUMN email SET NOT NULL,
       ADD CONSTRAINT contact_email_key UNIQUE (email)`,
  );
};
