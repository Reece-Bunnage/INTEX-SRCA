-- Constraint and behaviour tests for docs/database/proposed-schema.sql.
-- Run ONLY on a disposable local database that has the snapshot schema, the
-- fixture rows and the proposal applied. Everything runs in one transaction
-- and is rolled back. Prints one row per case: PASS or FAIL.
BEGIN;
SET client_min_messages = warning;

CREATE TEMP TABLE result (n serial, name text, outcome text);

-- expect_ok: statement must succeed. expect_fail: must fail naming `token`
-- (a constraint name or error text). Each runs in its own subtransaction.
CREATE FUNCTION pg_temp.expect_ok(name text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO result (name, outcome) VALUES (name, 'PASS');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO result (name, outcome) VALUES (name, 'FAIL: ' || SQLERRM);
  END;
END $$;

CREATE FUNCTION pg_temp.expect_fail(name text, stmt text, token text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO result (name, outcome) VALUES (name, 'FAIL: statement succeeded');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO result (name, outcome)
    VALUES (name, CASE WHEN SQLERRM ILIKE '%' || token || '%' THEN 'PASS' ELSE 'FAIL: ' || SQLERRM END);
  END;
END $$;

CREATE FUNCTION pg_temp.expect_true(name text, cond boolean) RETURNS void LANGUAGE sql AS $$
  INSERT INTO result (name, outcome) VALUES (name, CASE WHEN cond THEN 'PASS' ELSE 'FAIL' END);
$$;

DO $tests$
BEGIN
-- ---------------------------------------------------------------- backfills
PERFORM pg_temp.expect_true('backfill: blank country becomes NULL',
  (SELECT country_region IS NULL FROM contact WHERE email = 'donor@example.org'));
PERFORM pg_temp.expect_true('backfill: newsletter = opted in on any submission',
  (SELECT newsletter_opt_in FROM contact WHERE email = 'donor@example.org'));
PERFORM pg_temp.expect_true('backfill: contact.created_at = first inquiry (UTC kept)',
  (SELECT created_at = '2026-12-01 18:00:00+00' FROM contact WHERE email = 'donor@example.org'));
PERFORM pg_temp.expect_true('backfill: pillar slugs',
  (SELECT array_agg(slug ORDER BY slug) = ARRAY['basic-needs','education','job-creation','not-sure']::varchar[] FROM pillar));
PERFORM pg_temp.expect_true('seed: four staff roles', (SELECT count(*) = 4 FROM staff_role));

-- ---------------------------------------------------------------- staff
PERFORM pg_temp.expect_ok('staff: admin can be created',
  $q$INSERT INTO staff_user (role_id, name, email, password_hash, mfa_enabled, active)
     SELECT role_id, 'Test Admin', 'Admin@Example.org', 'x', false, true FROM staff_role WHERE role_name = 'admin'$q$);
PERFORM pg_temp.expect_ok('staff: field worker can be created',
  $q$INSERT INTO staff_user (role_id, name, email, password_hash, mfa_enabled, active)
     SELECT role_id, 'Test Worker', 'worker@example.org', 'x', false, true FROM staff_role WHERE role_name = 'field_worker'$q$);
PERFORM pg_temp.expect_fail('staff: email unique ignoring case',
  $q$INSERT INTO staff_user (role_id, name, email, password_hash, mfa_enabled, active)
     SELECT role_id, 'Dup', 'admin@example.org', 'x', false, true FROM staff_role WHERE role_name = 'viewer'$q$,
  'staff_user_email_lower_key');
PERFORM pg_temp.expect_fail('staff: unknown work kind refused',
  $q$INSERT INTO staff_work_assignment SELECT staff_id, 'gardening' FROM staff_user WHERE email = 'worker@example.org'$q$,
  'staff_work_assignment_entry_type_fkey');
PERFORM pg_temp.expect_ok('staff: assigned work kinds',
  $q$INSERT INTO staff_work_assignment SELECT staff_id, unnest(ARRAY['school_payment','water_station'])
     FROM staff_user WHERE email = 'worker@example.org'$q$);

-- ---------------------------------------------------------------- contacts and inquiries
PERFORM pg_temp.expect_fail('contact: email unique ignoring case',
  $q$INSERT INTO contact (name, email) VALUES ('Dup', 'DONOR@example.org')$q$, 'contact_email_lower_key');
PERFORM pg_temp.expect_fail('contact: needs email or phone',
  $q$INSERT INTO contact (name) VALUES ('Nobody')$q$, 'contact_email_or_phone');
PERFORM pg_temp.expect_ok('contact: staff may add a phone-only contact',
  $q$INSERT INTO contact (name, phone) VALUES ('Phone Only', '+677 555 0100')$q$);
PERFORM pg_temp.expect_ok('contact: public upsert matches on lower(email) and fills blanks only',
  $q$INSERT INTO contact (name, email, phone, country_region) VALUES ('Someone Else', 'Donor@Example.org', '+1 555 0199', 'Utah')
     ON CONFLICT ((lower(email))) WHERE email IS NOT NULL
     DO UPDATE SET phone = coalesce(contact.phone, EXCLUDED.phone),
                   country_region = coalesce(contact.country_region, EXCLUDED.country_region),
                   updated_at = now()$q$);
PERFORM pg_temp.expect_true('contact: upsert kept the original name, filled the blank phone',
  (SELECT name = 'Test Donor' AND phone = '+1 555 0199' FROM contact WHERE lower(email) = 'donor@example.org'));
PERFORM pg_temp.expect_fail('inquiry: unknown status refused',
  $q$UPDATE inquiry SET status = 'Pending' WHERE inquiry_id = 1$q$, 'inquiry_status_check');
PERFORM pg_temp.expect_fail('inquiry: closed_at only when Closed',
  $q$UPDATE inquiry SET closed_at = now() WHERE inquiry_id = 1$q$, 'inquiry_closed_at_check');
PERFORM pg_temp.expect_ok('inquiry: assign, follow up and note',
  $q$WITH s AS (SELECT staff_id FROM staff_user WHERE email = 'Admin@Example.org')
     , u AS (UPDATE inquiry SET assigned_staff_id = (SELECT staff_id FROM s), follow_up_on = current_date,
                status = 'Contacted', updated_at = now() WHERE inquiry_id = 1 RETURNING inquiry_id)
     INSERT INTO inquiry_note (inquiry_id, staff_id, note_text) SELECT 1, staff_id, 'Called back.' FROM s$q$);
PERFORM pg_temp.expect_ok('outbox: acknowledgment linked to its inquiry',
  $q$INSERT INTO email_outbox (to_address, subject, body, kind, inquiry_id)
     VALUES ('donor@example.org', 'Thank you for contacting SR&C', 'Hello', 'acknowledgment', 1)$q$);
PERFORM pg_temp.expect_fail('outbox: sent needs sent_at',
  $q$UPDATE email_outbox SET status = 'sent' WHERE inquiry_id = 1$q$, 'email_outbox_sent_check');
PERFORM pg_temp.expect_fail('staff deactivation does not cascade; staff with history cannot be deleted',
  $q$DELETE FROM staff_user WHERE email = 'Admin@Example.org'$q$, 'inquiry_note_staff_id_fkey');
PERFORM pg_temp.expect_ok('erasure: deleting a contact''s inquiries removes notes, pillars, support, emails',
  $q$DELETE FROM inquiry WHERE contact_id = (SELECT contact_id FROM contact WHERE lower(email) = 'donor@example.org')$q$);
PERFORM pg_temp.expect_true('erasure: no orphan child rows',
  (SELECT count(*) = 0 FROM inquiry_note WHERE inquiry_id IN (1, 3))
  AND (SELECT count(*) = 0 FROM inquiry_pillar WHERE inquiry_id IN (1, 3))
  AND (SELECT count(*) = 0 FROM email_outbox WHERE inquiry_id IN (1, 3)));
PERFORM pg_temp.expect_ok('erasure: the contact itself can then be deleted',
  $q$DELETE FROM contact WHERE lower(email) = 'donor@example.org'$q$);

-- ---------------------------------------------------------------- work items and field entries
PERFORM pg_temp.expect_ok('work item: a business that has not opened has no start date',
  $q$INSERT INTO work_item (pillar_id, item_type, slug, name, description, community_name, latitude, longitude, start_date, start_note, active)
     SELECT pillar_id, 'business', 'cafe-shave-ice', 'Café / shave ice shop', 'Pilot 1.', 'Honiara · site to be confirmed', -9.43, 159.97, NULL, 'Not yet open', true
       FROM pillar WHERE slug = 'job-creation'$q$);
PERFORM pg_temp.expect_ok('work item: project',
  $q$INSERT INTO work_item (pillar_id, item_type, slug, name, description, community_name, latitude, longitude, active)
     SELECT pillar_id, 'project', 'wash-stations', 'WASH stations', 'Tank, toilet, shower and sink.', 'Members’ homes', -9.45, 160.0, true
       FROM pillar WHERE slug = 'basic-needs'$q$);
PERFORM pg_temp.expect_fail('work item: latitude range',
  $q$UPDATE work_item SET latitude = 95 WHERE slug = 'wash-stations'$q$, 'work_item_latitude_range');

-- A phone record, sent with its UUID.
PERFORM pg_temp.expect_ok('field entry: phone record with GPS and no community',
  $q$INSERT INTO field_entry (client_uuid, work_item_id, recorded_by, entry_type, entry_date, latitude, longitude, location_accuracy_m,
                              details, review_status, client_revision, photos_expected, sent_at)
     SELECT '6f1c2a40-0004-4c1a-9b10-000000000004', w.work_item_id, s.staff_id, 'water_station', current_date, -9.45, 160.01, 15,
            '{"household":"Family of Peter S.","stage":"Finished and working","peopleServed":7}', 'submitted',
            '11111111-1111-4111-8111-111111111111', 1, now()
       FROM work_item w, staff_user s WHERE w.slug = 'wash-stations' AND s.email = 'worker@example.org'$q$);
PERFORM pg_temp.expect_fail('field entry: retry with the same UUID cannot duplicate',
  $q$INSERT INTO field_entry (client_uuid, work_item_id, recorded_by, entry_type, entry_date, location_description, review_status)
     SELECT '6f1c2a40-0004-4c1a-9b10-000000000004', NULL, staff_id, 'home_visit', current_date, 'Riverbank', 'submitted'
       FROM staff_user WHERE email = 'worker@example.org'$q$, 'field_entry_client_uuid_key');
PERFORM pg_temp.expect_fail('field entry: school payment needs an amount above zero',
  $q$INSERT INTO field_entry (work_item_id, recorded_by, entry_type, entry_date, location_description, details, review_status)
     SELECT w.work_item_id, s.staff_id, 'school_payment', current_date, 'Hill Road', '{"amount":"450"}', 'submitted'
       FROM work_item w, staff_user s WHERE w.slug = 'wash-stations' AND s.email = 'worker@example.org'$q$,
  'field_entry_school_amount_check');
PERFORM pg_temp.expect_fail('field entry: needs GPS or a community name',
  $q$INSERT INTO field_entry (recorded_by, entry_type, entry_date, review_status)
     SELECT staff_id, 'home_visit', current_date, 'submitted' FROM staff_user WHERE email = 'worker@example.org'$q$,
  'field_entry_place_check');
PERFORM pg_temp.expect_fail('field entry: only one of latitude/longitude',
  $q$UPDATE field_entry SET longitude = NULL WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$,
  'field_entry_coordinates_pair');
PERFORM pg_temp.expect_fail('field entry: water station needs a place (work item)',
  $q$INSERT INTO field_entry (recorded_by, entry_type, entry_date, location_description, review_status)
     SELECT staff_id, 'water_station', current_date, 'Lagoon Side', 'submitted' FROM staff_user WHERE email = 'worker@example.org'$q$,
  'field_entry_work_item_check');
PERFORM pg_temp.expect_fail('review: change request needs a note',
  $q$UPDATE field_entry SET review_status = 'changes_requested', reviewed_by = (SELECT staff_id FROM staff_user WHERE email = 'Admin@Example.org'),
            reviewed_at = now() WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$,
  'field_entry_review_note_check');
PERFORM pg_temp.expect_fail('review: accepted needs reviewer and time',
  $q$UPDATE field_entry SET review_status = 'accepted' WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$,
  'field_entry_reviewed_check');

-- Photos and consent.
PERFORM pg_temp.expect_ok('media: phone photo of an adult',
  $q$INSERT INTO entry_media (client_uuid, entry_id, file_path, mime_type, kind, shows_person, subject_is_child, byte_size)
     SELECT '22222222-2222-4222-8222-222222222222', entry_id, 'evidence/6f1c2a40-0004/22222222.jpg', 'image/jpeg', 'photo', true, false, 150000
       FROM field_entry WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$);
PERFORM pg_temp.expect_fail('media: photo retry with the same UUID cannot duplicate',
  $q$INSERT INTO entry_media (client_uuid, entry_id, file_path, mime_type)
     SELECT '22222222-2222-4222-8222-222222222222', entry_id, 'evidence/other.jpg', 'image/jpeg'
       FROM field_entry WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$, 'entry_media_client_uuid_key');
PERFORM pg_temp.expect_fail('media: a receipt never shows a person',
  $q$INSERT INTO entry_media (entry_id, file_path, mime_type, kind, shows_person)
     SELECT entry_id, 'evidence/r.jpg', 'image/jpeg', 'receipt', true FROM field_entry
      WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$, 'entry_media_receipt_check');
PERFORM pg_temp.expect_ok('consent: phone agreement for that photo',
  $q$INSERT INTO consent_record (entry_id, media_id, consented_by_name, is_guardian, consent_date, method, covers_photo, recorded_by)
     SELECT m.entry_id, m.media_id, 'Peter S.', false, current_date, 'Recorded on phone', true, e.recorded_by
       FROM entry_media m JOIN field_entry e USING (entry_id) WHERE m.client_uuid = '22222222-2222-4222-8222-222222222222'$q$);
PERFORM pg_temp.expect_ok('field entry: a second (home visit) entry',
  $q$INSERT INTO field_entry (client_uuid, recorded_by, entry_type, entry_date, location_description, review_status)
     SELECT '6f1c2a40-0003-4c1a-9b10-000000000003', staff_id, 'home_visit', current_date, 'Riverbank', 'submitted'
       FROM staff_user WHERE email = 'worker@example.org'$q$);
PERFORM pg_temp.expect_fail('consent: photo must belong to the same entry',
  $q$INSERT INTO consent_record (entry_id, media_id, consented_by_name, is_guardian, consent_date, method, covers_photo, recorded_by)
     SELECT (SELECT entry_id FROM field_entry WHERE client_uuid = '6f1c2a40-0003-4c1a-9b10-000000000003'),
            m.media_id, 'Someone', false, current_date, 'Recorded on phone', true, (SELECT staff_id FROM staff_user WHERE email = 'worker@example.org')
       FROM entry_media m WHERE m.client_uuid = '22222222-2222-4222-8222-222222222222'$q$,
  'consent_record_media_entry_fkey');
PERFORM pg_temp.expect_fail('consent: photo consent needs its entry',
  $q$INSERT INTO consent_record (media_id, consented_by_name, is_guardian, consent_date, method, covers_photo, recorded_by)
     SELECT media_id, 'Someone', false, current_date, 'Recorded on phone', true, (SELECT staff_id FROM staff_user WHERE email = 'worker@example.org')
       FROM entry_media WHERE client_uuid = '22222222-2222-4222-8222-222222222222'$q$,
  'consent_record_media_needs_entry');
PERFORM pg_temp.expect_fail('consent: a child needs a guardian''s consent',
  $q$INSERT INTO consent_record (subject_name, subject_is_child, consented_by_name, is_guardian, consent_date, method, covers_story, recorded_by)
     SELECT 'Ben S.', true, 'Ben S.', false, current_date, 'Signed form', true, staff_id FROM staff_user WHERE email = 'Admin@Example.org'$q$,
  'consent_record_child_check');
PERFORM pg_temp.expect_fail('consent: must cover something',
  $q$INSERT INTO consent_record (subject_name, consented_by_name, is_guardian, consent_date, method, recorded_by)
     SELECT 'Agnes N.', 'Agnes N.', false, current_date, 'Signed form', staff_id FROM staff_user WHERE email = 'Admin@Example.org'$q$,
  'consent_record_covers_check');
PERFORM pg_temp.expect_ok('consent: office-recorded consent (no field entry)',
  $q$INSERT INTO consent_record (subject_name, consented_by_name, is_guardian, consent_date, method, covers_photo, covers_story, covers_name, recorded_by)
     SELECT 'Agnes N.', 'Agnes N.', false, current_date, 'Signed form', true, true, true, staff_id FROM staff_user WHERE email = 'Admin@Example.org'$q$);

-- Conflicts and retries.
PERFORM pg_temp.expect_ok('conflict: both copies kept',
  $q$INSERT INTO field_entry_conflict (entry_id, base_version, server_version, client_revision, office_copy, phone_copy)
     SELECT entry_id, 1, 2, '33333333-3333-4333-8333-333333333333', '{"details":{}}', '{"details":{}}'
       FROM field_entry WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$);
PERFORM pg_temp.expect_fail('conflict: a retried revision is not a second conflict',
  $q$INSERT INTO field_entry_conflict (entry_id, base_version, server_version, client_revision, office_copy, phone_copy)
     SELECT entry_id, 1, 2, '33333333-3333-4333-8333-333333333333', '{}', '{}'
       FROM field_entry WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$, 'field_entry_conflict_revision_key');
PERFORM pg_temp.expect_fail('conflict: resolution needs who and when',
  $q$UPDATE field_entry_conflict SET resolution = 'used_phone'$q$, 'field_entry_conflict_resolved_check');

-- Results: accepted entries only.
PERFORM pg_temp.expect_true('results: nothing counts before acceptance',
  (SELECT count(*) = 0 FROM approved_result));
PERFORM pg_temp.expect_ok('review: accept the water station',
  $q$UPDATE field_entry SET review_status = 'accepted', reviewed_by = (SELECT staff_id FROM staff_user WHERE email = 'Admin@Example.org'),
            reviewed_at = now() WHERE client_uuid = '6f1c2a40-0004-4c1a-9b10-000000000004'$q$);
PERFORM pg_temp.expect_ok('program report with typed metrics (no GPS, no place)',
  $q$WITH e AS (
       INSERT INTO field_entry (recorded_by, reviewed_by, entry_type, entry_date, review_status, reviewed_at, result_summary)
       SELECT staff_id, staff_id, 'program_report', '2026-11-30', 'accepted', now(), 'PR-2026-11-03' FROM staff_user WHERE email = 'Admin@Example.org'
       RETURNING entry_id)
     INSERT INTO entry_metric (entry_id, metric_type_id, metric_value)
     SELECT e.entry_id, mt.metric_type_id, 110 FROM e, metric_type mt WHERE mt.code = 'local_employees'$q$);
PERFORM pg_temp.expect_true('results: only typed program-report metrics count (accepted phone record does not)',
  (SELECT jsonb_object_agg(metric_code, total) = '{"local_employees": 110}'::jsonb
     FROM (SELECT metric_code, sum(metric_value) AS total FROM approved_result GROUP BY metric_code) t));

-- ---------------------------------------------------------------- photos, stories, withdrawal
PERFORM pg_temp.expect_fail('site photo: children need a guardian''s consent',
  $q$INSERT INTO site_photo (photo_key, width, height, alt_text, includes_children, consent_confirmed_by, consent_confirmed_on)
     VALUES ('children-tree', 960, 1280, 'Children climbing a tree.', true, 'Project team', '2026-12-01')$q$, 'site_photo_children_check');
PERFORM pg_temp.expect_ok('site photo: register entries',
  $q$INSERT INTO site_photo (photo_key, width, height, alt_text, shows_people, includes_children, guardian_consent, consent_confirmed_by, consent_confirmed_on)
     VALUES ('water-tank-installed', 1280, 960, 'A new water tank on a block base.', false, false, false, 'SR&C', '2026-12-01'),
            ('children-boat-beach', 1280, 960, 'Children by a boat.', true, true, true, 'SR&C (Box folder)', '2026-12-01')$q$);
PERFORM pg_temp.expect_ok('story: draft v1, v2; publish v1',
  $q$WITH s AS (INSERT INTO story (slug) VALUES ('agnes-water-at-home') RETURNING story_id),
          a AS (SELECT staff_id FROM staff_user WHERE email = 'Admin@Example.org'),
          c AS (SELECT consent_id FROM consent_record WHERE subject_name = 'Agnes N.'),
          v AS (INSERT INTO story_version (story_id, version_no, title, pillar_id, body, person_label, consent_id, photo_key, created_by)
                SELECT s.story_id, n, 'Water at home', p.pillar_id, 'Agnes used to carry water.', 'Agnes, Honiara', c.consent_id, 'water-tank-installed', a.staff_id
                  FROM s, a, c, pillar p, generate_series(1, 2) n WHERE p.slug = 'basic-needs' RETURNING story_id)
     SELECT 1$q$);
PERFORM pg_temp.expect_ok('story: publish version 1',
  $q$UPDATE story SET published_version_no = 1, published_at = now(),
            published_by = (SELECT staff_id FROM staff_user WHERE email = 'Admin@Example.org') WHERE slug = 'agnes-water-at-home'$q$);
PERFORM pg_temp.expect_fail('story: cannot publish a version that does not exist',
  $q$UPDATE story SET published_version_no = 9 WHERE slug = 'agnes-water-at-home'$q$, 'story_published_version_fkey');
PERFORM pg_temp.expect_true('public story: visible with photo while consent is active',
  (SELECT photo_key = 'water-tank-installed' FROM public_story WHERE slug = 'agnes-water-at-home'));
PERFORM pg_temp.expect_ok('site photo: withdraw it',
  $q$UPDATE site_photo SET withdrawn_at = now(), withdrawal_reason = 'Asked by phone' WHERE photo_key = 'water-tank-installed'$q$);
PERFORM pg_temp.expect_true('public story: photo dropped at once, story stays',
  (SELECT photo_key IS NULL FROM public_story WHERE slug = 'agnes-water-at-home'));
PERFORM pg_temp.expect_ok('consent: withdraw Agnes''s consent',
  $q$UPDATE consent_record SET withdrawn_at = now(), withdrawal_reason = 'Asked to remove story' WHERE subject_name = 'Agnes N.'$q$);
PERFORM pg_temp.expect_true('public story: hidden at once after consent withdrawal',
  (SELECT count(*) = 0 FROM public_story WHERE slug = 'agnes-water-at-home'));
PERFORM pg_temp.expect_fail('withdrawal request: handled needs who and when',
  $q$INSERT INTO withdrawal_request (requester_name, requester_email, logged_by, item_description, status)
     SELECT 'Moses T.', 'moses.t@example.org', staff_id, 'Crew photo', 'withdrawn' FROM staff_user WHERE email = 'Admin@Example.org'$q$,
  'withdrawal_request_handled_check');
PERFORM pg_temp.expect_fail('withdrawal request: staff member who logged it is required',
  $q$INSERT INTO withdrawal_request (requester_name, item_description) VALUES ('Moses T.', 'Crew photo')$q$, 'logged_by');
PERFORM pg_temp.expect_ok('withdrawal request: staff log a phone request without an email',
  $q$INSERT INTO withdrawal_request (requester_name, logged_by, photo_key, item_description, details)
     SELECT 'Moses T.', staff_id, 'children-boat-beach', 'Crew photo on Our Work', 'Asked by phone' FROM staff_user WHERE email = 'Admin@Example.org'$q$);
PERFORM pg_temp.expect_ok('story: a children photo with guardian consent',
  $q$WITH s AS (INSERT INTO story (slug) VALUES ('school-fees') RETURNING story_id),
          v AS (INSERT INTO story_version (story_id, version_no, title, pillar_id, body, photo_key, created_by)
                SELECT s.story_id, 1, 'In school', p.pillar_id, 'Fees paid.', 'children-boat-beach', a.staff_id
                  FROM s, pillar p, staff_user a WHERE p.slug = 'education' AND a.email = 'Admin@Example.org' RETURNING story_id)
     SELECT 1$q$);
PERFORM pg_temp.expect_ok('story: publish it',
  $q$UPDATE story SET published_version_no = 1, published_at = now() WHERE slug = 'school-fees'$q$);
PERFORM pg_temp.expect_true('public story: children photo shown (register has guardian consent)',
  (SELECT photo_key = 'children-boat-beach' FROM public_story WHERE slug = 'school-fees'));

-- ---------------------------------------------------------------- audit and university projects
PERFORM pg_temp.expect_ok('audit: system event with a UUID record id and no staff actor',
  $q$INSERT INTO audit_event (staff_id, action, record_type, record_id, summary)
     VALUES (NULL, 'received', 'field_entry', '6f1c2a40-0004-4c1a-9b10-000000000004', 'Sent from phone')$q$);
PERFORM pg_temp.expect_ok('university: problem, milestones and an application',
  $q$WITH p AS (INSERT INTO project_problem (slug, pillar_id, title, summary, background, funding_usd, timeline, apply_by, is_demo)
                SELECT 'small-business-bookkeeping', pillar_id, 'Bookkeeping toolkit', 'Simple tools.', 'Background.', 2000, 'One semester', '2027-02-15', true
                  FROM pillar WHERE slug = 'job-creation' RETURNING problem_id),
          m AS (INSERT INTO project_milestone SELECT problem_id, x.pos, x.t, x.pct FROM p,
                (VALUES (1, 'Plan approved', 30), (2, 'Prototype tested', 40), (3, 'Final handoff', 30)) x(pos, t, pct))
     INSERT INTO project_application (problem_id, team_name, university, program, contact_name, email, team_size, approach, availability, milestone_agreement, contact_consent)
     SELECT problem_id, 'Team A', 'Example State University', 'Business', 'Tom B.', 'tom@university.example.edu', 4, 'We will pilot it.', 'Spring', true, true FROM p$q$);
PERFORM pg_temp.expect_fail('university: team size 1 to 12',
  $q$INSERT INTO project_application (problem_id, team_name, university, program, contact_name, email, team_size, approach, availability, milestone_agreement, contact_consent)
     SELECT problem_id, 'Team B', 'U', 'P', 'C', 'c@example.edu', 13, 'x', 'y', true, true FROM project_problem$q$,
  'project_application_team_size_check');
PERFORM pg_temp.expect_fail('university: consent is required',
  $q$INSERT INTO project_application (problem_id, team_name, university, program, contact_name, email, team_size, approach, availability, milestone_agreement, contact_consent)
     SELECT problem_id, 'Team C', 'U', 'P', 'C', 'c@example.edu', 3, 'x', 'y', true, false FROM project_problem$q$,
  'project_application_consent_check');

END $tests$;

SELECT n, outcome, name FROM result ORDER BY n;
SELECT count(*) FILTER (WHERE outcome = 'PASS') AS passed, count(*) FILTER (WHERE outcome <> 'PASS') AS failed FROM result;
ROLLBACK;
