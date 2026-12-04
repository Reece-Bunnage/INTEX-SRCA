# SRCA database: all tables and columns

Read directly from AWS database `srca_db` at **2026-12-04T00:27:10.402Z** using a read-only catalog query. No application records or credentials are included.

**29 tables - 253 columns** in the public schema. This is the implemented schema at the time of inspection, not a proposed normalized design.

Migration 018 is confirmed applied: `work_item`, `business_profile`, `metric_type`, `entry_metric`, and `university_application` were removed, along with `field_entry.work_item_id` and its foreign-key relationship.

PK = primary key; FK = foreign key; UQ = unique constraint. Multiple PK columns in a table form one composite primary key. Required means NOT NULL. Identity columns generate their values automatically.

## Table index

1. [audit_event](#audit_event) - 8 columns
2. [consent_record](#consent_record) - 19 columns
3. [contact](#contact) - 7 columns
4. [donor_update](#donor_update) - 11 columns
5. [donor_update_source](#donor_update_source) - 3 columns
6. [entry_media](#entry_media) - 10 columns
7. [field_entry](#field_entry) - 26 columns
8. [inquiry](#inquiry) - 21 columns
9. [inquiry_journey_event](#inquiry_journey_event) - 6 columns
10. [inquiry_note](#inquiry_note) - 5 columns
11. [inquiry_pillar](#inquiry_pillar) - 2 columns
12. [inquiry_support](#inquiry_support) - 2 columns
13. [inquiry_triage](#inquiry_triage) - 23 columns
14. [inquiry_triage_review](#inquiry_triage_review) - 10 columns
15. [organization](#organization) - 3 columns
16. [pillar](#pillar) - 3 columns
17. [site_page_publication](#site_page_publication) - 5 columns
18. [site_page_publication_event](#site_page_publication_event) - 6 columns
19. [site_page_revision](#site_page_revision) - 6 columns
20. [site_photo](#site_photo) - 17 columns
21. [staff_mfa](#staff_mfa) - 5 columns
22. [staff_role](#staff_role) - 2 columns
23. [staff_session](#staff_session) - 5 columns
24. [staff_user](#staff_user) - 11 columns
25. [staff_work_assignment](#staff_work_assignment) - 2 columns
26. [story](#story) - 6 columns
27. [story_revision](#story_revision) - 12 columns
28. [support_type](#support_type) - 2 columns
29. [university_review](#university_review) - 15 columns

## audit_event

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| audit_event_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| staff_id | bigint | Yes | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) | - |
| action | character varying(50) | Yes | - | - |
| record_type | character varying(50) | Yes | - | - |
| record_id | bigint | Yes | - | - |
| created_at | timestamp without time zone | Yes | - | CURRENT_TIMESTAMP |
| summary | character varying(500) | No | - | - |
| details | jsonb | Yes | - | '{}'::jsonb |

Keys and uniqueness:

- PRIMARY KEY (audit_event_id)

## consent_record

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| consent_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| entry_id | bigint | No | FK: FOREIGN KEY (entry_id) REFERENCES field_entry(entry_id) | - |
| media_id | bigint | No | FK: FOREIGN KEY (media_id) REFERENCES entry_media(media_id) | - |
| consented_by_name | character varying(150) | Yes | - | - |
| is_guardian | boolean | Yes | - | - |
| consent_date | date | Yes | - | - |
| withdrawn_at | timestamp without time zone | No | - | - |
| subject_name | character varying(150) | No | - | - |
| subject_is_child | boolean | Yes | - | false |
| guardian_name | character varying(150) | No | - | - |
| method | character varying(30) | No | - | - |
| covers_photo | boolean | Yes | - | false |
| covers_story | boolean | Yes | - | false |
| covers_name | boolean | Yes | - | false |
| notes | character varying(500) | No | - | - |
| recorded_by | bigint | No | FK: FOREIGN KEY (recorded_by) REFERENCES staff_user(staff_id) | - |
| withdrawn_by | bigint | No | FK: FOREIGN KEY (withdrawn_by) REFERENCES staff_user(staff_id) | - |
| withdrawal_reason | character varying(300) | No | - | - |
| created_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (consent_id)

## contact

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| contact_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| organization_id | bigint | No | FK: FOREIGN KEY (organization_id) REFERENCES organization(organization_id) | - |
| name | character varying(150) | Yes | - | - |
| email | character varying(255) | Yes | UQ (composite) | - |
| phone | character varying(30) | No | - | - |
| country_region | character varying(100) | Yes | - | - |
| role_title | character varying(100) | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (contact_id)
- UNIQUE (email)

## donor_update

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| update_id | bigint | Yes | PK | IDENTITY (ALWAYS) |
| title | character varying(150) | Yes | - | - |
| period_start | date | Yes | - | - |
| period_end | date | Yes | - | - |
| body | text | Yes | - | - |
| figures | jsonb | Yes | - | '[]'::jsonb |
| stories | jsonb | Yes | - | '[]'::jsonb |
| created_by | bigint | No | FK: FOREIGN KEY (created_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| created_at | timestamp with time zone | Yes | - | now() |
| updated_by | bigint | No | FK: FOREIGN KEY (updated_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| updated_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (update_id)

## donor_update_source

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| update_id | bigint | Yes | FK: FOREIGN KEY (update_id) REFERENCES donor_update(update_id) ON DELETE CASCADE; PK | - |
| figure_key | character varying(60) | Yes | PK | - |
| entry_id | bigint | Yes | FK: FOREIGN KEY (entry_id) REFERENCES field_entry(entry_id); PK | - |

Keys and uniqueness:

- PRIMARY KEY (update_id, figure_key, entry_id)

## entry_media

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| media_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| entry_id | bigint | Yes | FK: FOREIGN KEY (entry_id) REFERENCES field_entry(entry_id) | - |
| file_path | text | Yes | - | - |
| mime_type | character varying(100) | Yes | - | - |
| alt_text | text | No | - | - |
| uploaded_at | timestamp without time zone | Yes | - | CURRENT_TIMESTAMP |
| client_uuid | uuid | No | UQ (composite) | - |
| jpeg_bytes | bytea | No | - | - |
| metadata | jsonb | Yes | - | '{}'::jsonb |
| removed_at | timestamp with time zone | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (media_id)
- UNIQUE (client_uuid)

## field_entry

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| entry_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| recorded_by | bigint | Yes | FK: FOREIGN KEY (recorded_by) REFERENCES staff_user(staff_id) | - |
| reviewed_by | bigint | No | FK: FOREIGN KEY (reviewed_by) REFERENCES staff_user(staff_id) | - |
| entry_type | character varying(30) | Yes | - | - |
| entry_date | date | Yes | - | - |
| location_description | character varying(200) | Yes | - | - |
| latitude | numeric(9,6) | No | - | - |
| longitude | numeric(9,6) | No | - | - |
| result_summary | text | No | - | - |
| note | text | No | - | - |
| review_status | character varying(20) | Yes | - | - |
| created_at | timestamp without time zone | Yes | - | CURRENT_TIMESTAMP |
| reviewed_at | timestamp without time zone | No | - | - |
| client_uuid | uuid | No | UQ (composite) | - |
| client_revision | uuid | No | - | - |
| details | jsonb | Yes | - | '{}'::jsonb |
| version | integer | Yes | - | 1 |
| location_accuracy | double precision | No | - | - |
| photos_expected | integer | Yes | - | 0 |
| expected_photo_ids | jsonb | Yes | - | '[]'::jsonb |
| review_note | text | No | - | - |
| conflicts | jsonb | Yes | - | '[]'::jsonb |
| sent_at | timestamp with time zone | Yes | - | now() |
| updated_at | timestamp with time zone | Yes | - | now() |
| deleted_at | timestamp with time zone | No | - | - |
| deleted_by | bigint | No | FK: FOREIGN KEY (deleted_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |

Keys and uniqueness:

- PRIMARY KEY (entry_id)
- UNIQUE (client_uuid)

## inquiry

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| inquiry_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| contact_id | bigint | Yes | FK: FOREIGN KEY (contact_id) REFERENCES contact(contact_id) | - |
| assigned_staff_id | bigint | No | FK: FOREIGN KEY (assigned_staff_id) REFERENCES staff_user(staff_id) | - |
| inquiry_type | character varying(30) | Yes | - | - |
| status | character varying(30) | Yes | - | - |
| giving_range | character varying(50) | No | - | - |
| university_program | character varying(150) | No | - | - |
| message | text | Yes | - | - |
| source_page | character varying(255) | Yes | - | - |
| contact_consent | boolean | Yes | - | - |
| newsletter_opt_in | boolean | Yes | - | - |
| created_at | timestamp without time zone | Yes | - | CURRENT_TIMESTAMP |
| university_name | character varying(150) | No | - | - |
| equipment_description | text | No | - | - |
| wants_instructions | boolean | No | - | - |
| follow_up_on | date | No | - | - |
| follow_up_note | character varying(300) | No | - | - |
| journey_stage | character varying(20) | No | - | - |
| journey_version | integer | Yes | - | 0 |
| updated_at | timestamp with time zone | No | - | - |
| closed_at | timestamp with time zone | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (inquiry_id)

## inquiry_journey_event

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| event_id | bigint | Yes | PK | IDENTITY (ALWAYS) |
| inquiry_id | bigint | Yes | FK: FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id) ON DELETE CASCADE | - |
| stage | character varying(20) | Yes | - | - |
| note | text | No | - | - |
| staff_id | bigint | No | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| created_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (event_id)

## inquiry_note

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| note_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| inquiry_id | bigint | Yes | FK: FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id) | - |
| staff_id | bigint | Yes | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) | - |
| note_text | text | Yes | - | - |
| created_at | timestamp without time zone | Yes | - | CURRENT_TIMESTAMP |

Keys and uniqueness:

- PRIMARY KEY (note_id)

## inquiry_pillar

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| inquiry_id | bigint | Yes | FK: FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id); PK | - |
| pillar_id | smallint | Yes | FK: FOREIGN KEY (pillar_id) REFERENCES pillar(pillar_id); PK | - |

Keys and uniqueness:

- PRIMARY KEY (inquiry_id, pillar_id)

## inquiry_support

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| inquiry_id | bigint | Yes | FK: FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id); PK | - |
| support_type_id | smallint | Yes | FK: FOREIGN KEY (support_type_id) REFERENCES support_type(support_type_id); PK | - |

Keys and uniqueness:

- PRIMARY KEY (inquiry_id, support_type_id)

## inquiry_triage

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| inquiry_id | bigint | Yes | FK: FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id) ON DELETE CASCADE; PK | - |
| status | character varying(10) | Yes | - | 'pending'::character varying |
| attempts | integer | Yes | - | 0 |
| model | character varying(60) | No | - | - |
| prompt_version | smallint | No | - | - |
| suggested_type | character varying(30) | No | - | - |
| suggested_pillars | text[] | Yes | - | '{}'::text[] |
| value_tier | character varying(10) | No | - | - |
| value_reason | character varying(300) | No | - | - |
| spam | boolean | No | - | - |
| spam_confidence | numeric(3,2) | No | - | - |
| spam_reason | character varying(300) | No | - | - |
| suggested_owner_id | bigint | No | FK: FOREIGN KEY (suggested_owner_id) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| owner_reason | character varying(300) | No | - | - |
| error | character varying(300) | No | - | - |
| final_type | character varying(30) | No | - | - |
| final_pillars | text[] | No | - | - |
| final_value | character varying(10) | No | - | - |
| final_spam | boolean | No | - | - |
| reviewed_by | bigint | No | FK: FOREIGN KEY (reviewed_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| reviewed_at | timestamp with time zone | No | - | - |
| created_at | timestamp with time zone | Yes | - | now() |
| triaged_at | timestamp with time zone | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (inquiry_id)

## inquiry_triage_review

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| review_id | bigint | Yes | PK | IDENTITY (ALWAYS) |
| inquiry_id | bigint | Yes | FK: FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id) ON DELETE CASCADE | - |
| field | character varying(10) | Yes | - | - |
| suggested | character varying(200) | No | - | - |
| chosen | character varying(200) | No | - | - |
| accepted | boolean | Yes | - | - |
| model | character varying(60) | No | - | - |
| prompt_version | smallint | No | - | - |
| staff_id | bigint | No | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| created_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (review_id)

## organization

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| organization_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| organization_name | character varying(150) | Yes | UQ (composite) | - |
| organization_type | character varying(50) | Yes | UQ (composite) | - |

Keys and uniqueness:

- PRIMARY KEY (organization_id)
- UNIQUE (organization_name, organization_type)

## pillar

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| pillar_id | smallint | Yes | PK | IDENTITY (BY DEFAULT) |
| name | character varying(100) | Yes | UQ (composite) | - |
| description | text | Yes | - | - |

Keys and uniqueness:

- PRIMARY KEY (pillar_id)
- UNIQUE (name)

## site_page_publication

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| page_key | text | Yes | FK: FOREIGN KEY (page_key, published_version) REFERENCES site_page_revision(page_key, version); PK | - |
| published_version | integer | No | FK: FOREIGN KEY (page_key, published_version) REFERENCES site_page_revision(page_key, version) | - |
| generation | integer | Yes | - | 0 |
| published_by | bigint | No | FK: FOREIGN KEY (published_by) REFERENCES staff_user(staff_id) | - |
| published_at | timestamp with time zone | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (page_key)

## site_page_publication_event

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| event_id | bigint | Yes | PK | IDENTITY (ALWAYS) |
| page_key | text | Yes | FK: FOREIGN KEY (page_key, version) REFERENCES site_page_revision(page_key, version) | - |
| version | integer | No | FK: FOREIGN KEY (page_key, version) REFERENCES site_page_revision(page_key, version) | - |
| action | text | Yes | - | - |
| staff_id | bigint | No | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) | - |
| created_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (event_id)

## site_page_revision

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| page_key | text | Yes | PK | - |
| version | integer | Yes | PK | - |
| content | jsonb | Yes | - | - |
| author_staff_id | bigint | No | FK: FOREIGN KEY (author_staff_id) REFERENCES staff_user(staff_id) | - |
| change_note | character varying(200) | No | - | - |
| created_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (page_key, version)

## site_photo

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| site_photo_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| photo_key | text | Yes | UQ (composite) | - |
| caption | character varying(150) | Yes | - | - |
| alt_text | character varying(500) | Yes | - | - |
| notes | character varying(1000) | Yes | - | ''::character varying |
| includes_children | boolean | Yes | - | false |
| approved | boolean | Yes | - | true |
| confirmed_by | character varying(150) | Yes | - | - |
| confirmed_on | date | Yes | - | - |
| guardian_consent | boolean | Yes | - | false |
| guardian_name | character varying(120) | Yes | - | ''::character varying |
| withdrawn_at | timestamp with time zone | No | - | - |
| withdrawn_by | bigint | No | FK: FOREIGN KEY (withdrawn_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| withdrawal_reason | character varying(300) | No | - | - |
| version | integer | Yes | - | 1 |
| updated_by | bigint | No | FK: FOREIGN KEY (updated_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| updated_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (site_photo_id)
- UNIQUE (photo_key)

## staff_mfa

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| staff_id | bigint | Yes | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) ON DELETE CASCADE; PK | - |
| secret_encrypted | text | Yes | - | - |
| confirmed_at | timestamp with time zone | No | - | - |
| last_used_step | bigint | Yes | - | 0 |
| created_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (staff_id)

## staff_role

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| role_id | smallint | Yes | PK | IDENTITY (BY DEFAULT) |
| role_name | character varying(30) | Yes | UQ (composite) | - |

Keys and uniqueness:

- PRIMARY KEY (role_id)
- UNIQUE (role_name)

## staff_session

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| token_hash | bytea | Yes | PK | - |
| staff_id | bigint | Yes | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) ON DELETE CASCADE | - |
| created_at | timestamp with time zone | Yes | - | now() |
| expires_at | timestamp with time zone | Yes | - | - |
| last_seen_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (token_hash)

## staff_user

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| staff_id | bigint | Yes | PK | IDENTITY (BY DEFAULT) |
| role_id | smallint | Yes | FK: FOREIGN KEY (role_id) REFERENCES staff_role(role_id) | - |
| name | character varying(100) | Yes | - | - |
| email | character varying(255) | Yes | UQ (composite) | - |
| password_hash | text | Yes | - | - |
| mfa_enabled | boolean | Yes | - | - |
| active | boolean | Yes | - | - |
| title | character varying(100) | No | - | - |
| created_at | timestamp with time zone | Yes | - | now() |
| last_sign_in_at | timestamp with time zone | No | - | - |
| last_phone_contact_at | timestamp with time zone | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (staff_id)
- UNIQUE (email)

## staff_work_assignment

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| staff_id | bigint | Yes | FK: FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) ON DELETE CASCADE; PK | - |
| entry_type | character varying(30) | Yes | PK | - |

Keys and uniqueness:

- PRIMARY KEY (staff_id, entry_type)

## story

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| story_id | bigint | Yes | FK: FOREIGN KEY (story_id, published_version) REFERENCES story_revision(story_id, version); PK | IDENTITY (ALWAYS) |
| slug | text | Yes | UQ (composite) | - |
| published_version | integer | No | FK: FOREIGN KEY (story_id, published_version) REFERENCES story_revision(story_id, version) | - |
| published_at | timestamp with time zone | No | - | - |
| published_by | bigint | No | FK: FOREIGN KEY (published_by) REFERENCES staff_user(staff_id) | - |
| hidden_reason | text | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (story_id)
- UNIQUE (slug)

## story_revision

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| story_id | bigint | Yes | FK: FOREIGN KEY (story_id) REFERENCES story(story_id); PK | - |
| version | integer | Yes | PK | - |
| title | character varying(150) | Yes | - | - |
| pillar_slug | character varying(30) | Yes | - | - |
| body | text | Yes | - | - |
| person_label | character varying(80) | No | - | - |
| consent_id | bigint | No | FK: FOREIGN KEY (consent_id) REFERENCES consent_record(consent_id) | - |
| photo_key | text | No | - | - |
| change_note | character varying(200) | No | - | - |
| created_by | bigint | No | FK: FOREIGN KEY (created_by) REFERENCES staff_user(staff_id) | - |
| created_at | timestamp with time zone | Yes | - | now() |
| source_note | character varying(300) | No | - | - |

Keys and uniqueness:

- PRIMARY KEY (story_id, version)

## support_type

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| support_type_id | smallint | Yes | PK | IDENTITY (BY DEFAULT) |
| support_name | character varying(80) | Yes | UQ (composite) | - |

Keys and uniqueness:

- PRIMARY KEY (support_type_id)
- UNIQUE (support_name)

## university_review

| Column | PostgreSQL type | Required | Keys / relationships | Default / generated |
| --- | --- | --- | --- | --- |
| review_id | bigint | Yes | PK | IDENTITY (ALWAYS) |
| team_name | character varying(120) | Yes | - | - |
| university | character varying(120) | Yes | - | ''::character varying |
| person | smallint | Yes | - | - |
| problem | smallint | Yes | - | - |
| solution | smallint | Yes | - | - |
| fit | smallint | Yes | - | - |
| sustain | smallint | Yes | - | - |
| src_role | smallint | Yes | - | - |
| notes | character varying(1000) | Yes | - | ''::character varying |
| version | integer | Yes | - | 1 |
| created_by | bigint | No | FK: FOREIGN KEY (created_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| created_at | timestamp with time zone | Yes | - | now() |
| updated_by | bigint | No | FK: FOREIGN KEY (updated_by) REFERENCES staff_user(staff_id) ON DELETE SET NULL | - |
| updated_at | timestamp with time zone | Yes | - | now() |

Keys and uniqueness:

- PRIMARY KEY (review_id)

## Notes for the normalization assignment

- Use the PK/FK relationships above to identify entities and junction tables. Composite keys must be assessed as a whole when checking partial dependencies (2NF).
- JSONB and array columns can contain multiple attributes or repeated values. Their internal structure is not described by SQL column names alone; consult the application forms/code before deciding whether to split them into related tables.
- Revision, audit, and saved-report snapshot tables intentionally retain historical values. Distinguish historical snapshots from accidental duplication when discussing 3NF.
- Unique indexes that are not UNIQUE constraints, application validation rules, and business-level functional dependencies need separate review. This list describes the database structure; it does not by itself prove 3NF.
