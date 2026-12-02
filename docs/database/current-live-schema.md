# Current Aurora PostgreSQL schema

Catalog-only snapshot captured 2026-12-02T22:29:22.375Z. No application rows were read.

- Database: `srca_db`
- Current connection role: `srca_app`
- Aurora version: `17.9.5`
- PostgreSQL version: `17.9`
- Relations: 23 tables, 0 views, 0 materialized views, 16 sequences, 0 foreign tables.
- Other schema objects: 62 constraints, 34 indexes, 0 enum/domain types, 0 triggers, 0 routines, 0 row security policies.

> This report describes the live database schema and privileges for the role used by the app connection. It contains no credentials or application records.

## Objects

| Schema | Object | Kind | SELECT | INSERT | UPDATE | DELETE | RLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| public | audit_event_audit_event_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | consent_record_consent_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | contact_contact_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | entry_media_media_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | field_entry_entry_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | inquiry_inquiry_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | inquiry_note_note_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | metric_type_metric_type_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | organization_organization_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | pillar_pillar_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | staff_role_role_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | staff_user_staff_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | story_story_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | support_type_support_type_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | university_application_application_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | work_item_work_item_id_seq | sequence | n/a | n/a | n/a | n/a | off |
| public | audit_event | table | false | false | false | false | off |
| public | business_profile | table | false | false | false | false | off |
| public | consent_record | table | false | false | false | false | off |
| public | contact | table | true | true | true | false | off |
| public | entry_media | table | false | false | false | false | off |
| public | entry_metric | table | false | false | false | false | off |
| public | field_entry | table | false | false | false | false | off |
| public | inquiry | table | true | true | false | false | off |
| public | inquiry_note | table | false | false | false | false | off |
| public | inquiry_pillar | table | true | true | false | false | off |
| public | inquiry_support | table | true | true | false | false | off |
| public | metric_type | table | false | false | false | false | off |
| public | organization | table | true | true | true | false | off |
| public | pillar | table | true | false | false | false | off |
| public | site_page_revision | table | false | false | false | false | off |
| public | staff_role | table | false | false | false | false | off |
| public | staff_session | table | false | false | false | false | off |
| public | staff_user | table | false | false | false | false | off |
| public | story | table | false | false | false | false | off |
| public | story_revision | table | false | false | false | false | off |
| public | support_type | table | true | false | false | false | off |
| public | university_application | table | false | false | false | false | off |
| public | work_item | table | false | false | false | false | off |

## Sequence privileges for the app role

| Schema | Sequence | USAGE | SELECT | UPDATE |
| --- | --- | --- | --- | --- |
| public | audit_event_audit_event_id_seq | true | true | false |
| public | consent_record_consent_id_seq | true | true | false |
| public | contact_contact_id_seq | true | true | false |
| public | entry_media_media_id_seq | true | true | false |
| public | field_entry_entry_id_seq | true | true | false |
| public | inquiry_inquiry_id_seq | true | true | false |
| public | inquiry_note_note_id_seq | true | true | false |
| public | metric_type_metric_type_id_seq | true | true | false |
| public | organization_organization_id_seq | true | true | false |
| public | pillar_pillar_id_seq | true | true | false |
| public | staff_role_role_id_seq | true | true | false |
| public | staff_user_staff_id_seq | true | true | false |
| public | story_story_id_seq | false | false | false |
| public | support_type_support_type_id_seq | true | true | false |
| public | university_application_application_id_seq | false | false | false |
| public | work_item_work_item_id_seq | true | true | false |

## Columns, constraints, and indexes

### public.audit_event (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| audit_event_id | bigint | no |  | BY DEFAULT |  |
| staff_id | bigint | no |  |  |  |
| action | character varying(50) | no |  |  |  |
| record_type | character varying(50) | no |  |  |  |
| record_id | bigint | no |  |  |  |
| created_at | timestamp without time zone | no | CURRENT_TIMESTAMP |  |  |

Constraints:
- **FOREIGN KEY audit_event_staff_id_fkey** - `FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **PRIMARY KEY audit_event_pkey** - `PRIMARY KEY (audit_event_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX audit_event_pkey ON public.audit_event USING btree (audit_event_id)`

### public.business_profile (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| work_item_id | bigint | no |  |  |  |
| self_sustainability_progress | text | no |  |  |  |

Constraints:
- **FOREIGN KEY business_profile_work_item_id_fkey** - `FOREIGN KEY (work_item_id) REFERENCES work_item(work_item_id)` (validated: true; deferrable: false)
- **PRIMARY KEY business_profile_pkey** - `PRIMARY KEY (work_item_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX business_profile_pkey ON public.business_profile USING btree (work_item_id)`

### public.consent_record (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| consent_id | bigint | no |  | BY DEFAULT |  |
| entry_id | bigint | no |  |  |  |
| media_id | bigint | yes |  |  |  |
| consented_by_name | character varying(150) | no |  |  |  |
| is_guardian | boolean | no |  |  |  |
| consent_date | date | no |  |  |  |
| withdrawn_at | timestamp without time zone | yes |  |  |  |

Constraints:
- **FOREIGN KEY consent_record_entry_id_fkey** - `FOREIGN KEY (entry_id) REFERENCES field_entry(entry_id)` (validated: true; deferrable: false)
- **FOREIGN KEY consent_record_media_id_fkey** - `FOREIGN KEY (media_id) REFERENCES entry_media(media_id)` (validated: true; deferrable: false)
- **PRIMARY KEY consent_record_pkey** - `PRIMARY KEY (consent_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX consent_record_pkey ON public.consent_record USING btree (consent_id)`

### public.contact (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| contact_id | bigint | no |  | BY DEFAULT |  |
| organization_id | bigint | yes |  |  |  |
| name | character varying(150) | no |  |  |  |
| email | character varying(255) | no |  |  |  |
| phone | character varying(30) | yes |  |  |  |
| country_region | character varying(100) | no |  |  |  |
| role_title | character varying(100) | yes |  |  |  |

Constraints:
- **FOREIGN KEY contact_organization_id_fkey** - `FOREIGN KEY (organization_id) REFERENCES organization(organization_id)` (validated: true; deferrable: false)
- **PRIMARY KEY contact_pkey** - `PRIMARY KEY (contact_id)` (validated: true; deferrable: false)
- **UNIQUE contact_email_key** - `UNIQUE (email)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX contact_email_key ON public.contact USING btree (email)`
- `CREATE UNIQUE INDEX contact_pkey ON public.contact USING btree (contact_id)`

### public.entry_media (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| media_id | bigint | no |  | BY DEFAULT |  |
| entry_id | bigint | no |  |  |  |
| file_path | text | no |  |  |  |
| mime_type | character varying(100) | no |  |  |  |
| alt_text | text | yes |  |  |  |
| uploaded_at | timestamp without time zone | no | CURRENT_TIMESTAMP |  |  |

Constraints:
- **FOREIGN KEY entry_media_entry_id_fkey** - `FOREIGN KEY (entry_id) REFERENCES field_entry(entry_id)` (validated: true; deferrable: false)
- **PRIMARY KEY entry_media_pkey** - `PRIMARY KEY (media_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX entry_media_pkey ON public.entry_media USING btree (media_id)`

### public.entry_metric (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| entry_id | bigint | no |  |  |  |
| metric_type_id | smallint | no |  |  |  |
| metric_value | numeric(12,2) | no |  |  |  |

Constraints:
- **FOREIGN KEY entry_metric_entry_id_fkey** - `FOREIGN KEY (entry_id) REFERENCES field_entry(entry_id)` (validated: true; deferrable: false)
- **FOREIGN KEY entry_metric_metric_type_id_fkey** - `FOREIGN KEY (metric_type_id) REFERENCES metric_type(metric_type_id)` (validated: true; deferrable: false)
- **PRIMARY KEY entry_metric_pkey** - `PRIMARY KEY (entry_id, metric_type_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX entry_metric_pkey ON public.entry_metric USING btree (entry_id, metric_type_id)`

### public.field_entry (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| entry_id | bigint | no |  | BY DEFAULT |  |
| work_item_id | bigint | no |  |  |  |
| recorded_by | bigint | no |  |  |  |
| reviewed_by | bigint | yes |  |  |  |
| entry_type | character varying(30) | no |  |  |  |
| entry_date | date | no |  |  |  |
| location_description | character varying(200) | no |  |  |  |
| latitude | numeric(9,6) | yes |  |  |  |
| longitude | numeric(9,6) | yes |  |  |  |
| result_summary | text | yes |  |  |  |
| note | text | yes |  |  |  |
| review_status | character varying(20) | no |  |  |  |
| created_at | timestamp without time zone | no | CURRENT_TIMESTAMP |  |  |
| reviewed_at | timestamp without time zone | yes |  |  |  |

Constraints:
- **FOREIGN KEY field_entry_recorded_by_fkey** - `FOREIGN KEY (recorded_by) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **FOREIGN KEY field_entry_reviewed_by_fkey** - `FOREIGN KEY (reviewed_by) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **FOREIGN KEY field_entry_work_item_id_fkey** - `FOREIGN KEY (work_item_id) REFERENCES work_item(work_item_id)` (validated: true; deferrable: false)
- **PRIMARY KEY field_entry_pkey** - `PRIMARY KEY (entry_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX field_entry_pkey ON public.field_entry USING btree (entry_id)`

### public.inquiry (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| inquiry_id | bigint | no |  | BY DEFAULT |  |
| contact_id | bigint | no |  |  |  |
| assigned_staff_id | bigint | yes |  |  |  |
| inquiry_type | character varying(30) | no |  |  |  |
| status | character varying(30) | no |  |  |  |
| giving_range | character varying(50) | yes |  |  |  |
| university_program | character varying(150) | yes |  |  |  |
| message | text | no |  |  |  |
| source_page | character varying(255) | no |  |  |  |
| contact_consent | boolean | no |  |  |  |
| newsletter_opt_in | boolean | no |  |  |  |
| created_at | timestamp without time zone | no | CURRENT_TIMESTAMP |  |  |
| university_name | character varying(150) | yes |  |  |  |
| equipment_description | text | yes |  |  |  |
| wants_instructions | boolean | yes |  |  |  |
| follow_up_on | date | yes |  |  |  |
| follow_up_note | character varying(300) | yes |  |  |  |

Constraints:
- **FOREIGN KEY inquiry_assigned_staff_id_fkey** - `FOREIGN KEY (assigned_staff_id) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **FOREIGN KEY inquiry_contact_id_fkey** - `FOREIGN KEY (contact_id) REFERENCES contact(contact_id)` (validated: true; deferrable: false)
- **PRIMARY KEY inquiry_pkey** - `PRIMARY KEY (inquiry_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX inquiry_pkey ON public.inquiry USING btree (inquiry_id)`

### public.inquiry_note (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| note_id | bigint | no |  | BY DEFAULT |  |
| inquiry_id | bigint | no |  |  |  |
| staff_id | bigint | no |  |  |  |
| note_text | text | no |  |  |  |
| created_at | timestamp without time zone | no | CURRENT_TIMESTAMP |  |  |

Constraints:
- **FOREIGN KEY inquiry_note_inquiry_id_fkey** - `FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id)` (validated: true; deferrable: false)
- **FOREIGN KEY inquiry_note_staff_id_fkey** - `FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **PRIMARY KEY inquiry_note_pkey** - `PRIMARY KEY (note_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX inquiry_note_pkey ON public.inquiry_note USING btree (note_id)`

### public.inquiry_pillar (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| inquiry_id | bigint | no |  |  |  |
| pillar_id | smallint | no |  |  |  |

Constraints:
- **FOREIGN KEY inquiry_pillar_inquiry_id_fkey** - `FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id)` (validated: true; deferrable: false)
- **FOREIGN KEY inquiry_pillar_pillar_id_fkey** - `FOREIGN KEY (pillar_id) REFERENCES pillar(pillar_id)` (validated: true; deferrable: false)
- **PRIMARY KEY inquiry_pillar_pkey** - `PRIMARY KEY (inquiry_id, pillar_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX inquiry_pillar_pkey ON public.inquiry_pillar USING btree (inquiry_id, pillar_id)`

### public.inquiry_support (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| inquiry_id | bigint | no |  |  |  |
| support_type_id | smallint | no |  |  |  |

Constraints:
- **FOREIGN KEY inquiry_support_inquiry_id_fkey** - `FOREIGN KEY (inquiry_id) REFERENCES inquiry(inquiry_id)` (validated: true; deferrable: false)
- **FOREIGN KEY inquiry_support_support_type_id_fkey** - `FOREIGN KEY (support_type_id) REFERENCES support_type(support_type_id)` (validated: true; deferrable: false)
- **PRIMARY KEY inquiry_support_pkey** - `PRIMARY KEY (inquiry_id, support_type_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX inquiry_support_pkey ON public.inquiry_support USING btree (inquiry_id, support_type_id)`

### public.metric_type (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| metric_type_id | smallint | no |  | BY DEFAULT |  |
| metric_name | character varying(80) | no |  |  |  |
| unit | character varying(30) | no |  |  |  |

Constraints:
- **PRIMARY KEY metric_type_pkey** - `PRIMARY KEY (metric_type_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX metric_type_pkey ON public.metric_type USING btree (metric_type_id)`

### public.organization (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| organization_id | bigint | no |  | BY DEFAULT |  |
| organization_name | character varying(150) | no |  |  |  |
| organization_type | character varying(50) | no |  |  |  |

Constraints:
- **PRIMARY KEY organization_pkey** - `PRIMARY KEY (organization_id)` (validated: true; deferrable: false)
- **UNIQUE organization_organization_name_organization_type_key** - `UNIQUE (organization_name, organization_type)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX organization_organization_name_organization_type_key ON public.organization USING btree (organization_name, organization_type)`
- `CREATE UNIQUE INDEX organization_pkey ON public.organization USING btree (organization_id)`

### public.pillar (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| pillar_id | smallint | no |  | BY DEFAULT |  |
| name | character varying(100) | no |  |  |  |
| description | text | no |  |  |  |

Constraints:
- **PRIMARY KEY pillar_pkey** - `PRIMARY KEY (pillar_id)` (validated: true; deferrable: false)
- **UNIQUE pillar_name_key** - `UNIQUE (name)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX pillar_name_key ON public.pillar USING btree (name)`
- `CREATE UNIQUE INDEX pillar_pkey ON public.pillar USING btree (pillar_id)`

### public.site_page_revision (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| page_key | text | no |  |  |  |
| version | integer | no |  |  |  |
| content | jsonb | no |  |  |  |
| author_staff_id | bigint | yes |  |  |  |
| change_note | character varying(200) | yes |  |  |  |
| created_at | timestamp with time zone | no | now() |  |  |

Constraints:
- **CHECK site_page_revision_version_check** - `CHECK (version > 0)` (validated: true; deferrable: false)
- **FOREIGN KEY site_page_revision_author_staff_id_fkey** - `FOREIGN KEY (author_staff_id) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **PRIMARY KEY site_page_revision_pkey** - `PRIMARY KEY (page_key, version)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX site_page_revision_pkey ON public.site_page_revision USING btree (page_key, version)`

### public.staff_role (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| role_id | smallint | no |  | BY DEFAULT |  |
| role_name | character varying(30) | no |  |  |  |

Constraints:
- **PRIMARY KEY staff_role_pkey** - `PRIMARY KEY (role_id)` (validated: true; deferrable: false)
- **UNIQUE staff_role_role_name_key** - `UNIQUE (role_name)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX staff_role_pkey ON public.staff_role USING btree (role_id)`
- `CREATE UNIQUE INDEX staff_role_role_name_key ON public.staff_role USING btree (role_name)`

### public.staff_session (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| token_hash | bytea | no |  |  |  |
| staff_id | bigint | no |  |  |  |
| created_at | timestamp with time zone | no | now() |  |  |
| expires_at | timestamp with time zone | no |  |  |  |
| last_seen_at | timestamp with time zone | no | now() |  |  |

Constraints:
- **CHECK staff_session_check** - `CHECK (expires_at > created_at)` (validated: true; deferrable: false)
- **FOREIGN KEY staff_session_staff_id_fkey** - `FOREIGN KEY (staff_id) REFERENCES staff_user(staff_id) ON DELETE CASCADE` (validated: true; deferrable: false)
- **PRIMARY KEY staff_session_pkey** - `PRIMARY KEY (token_hash)` (validated: true; deferrable: false)

Indexes:
- `CREATE INDEX staff_session_expires_at_idx ON public.staff_session USING btree (expires_at)`
- `CREATE UNIQUE INDEX staff_session_pkey ON public.staff_session USING btree (token_hash)`
- `CREATE INDEX staff_session_staff_id_idx ON public.staff_session USING btree (staff_id)`

### public.staff_user (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| staff_id | bigint | no |  | BY DEFAULT |  |
| role_id | smallint | no |  |  |  |
| name | character varying(100) | no |  |  |  |
| email | character varying(255) | no |  |  |  |
| password_hash | text | no |  |  |  |
| mfa_enabled | boolean | no |  |  |  |
| active | boolean | no |  |  |  |

Constraints:
- **FOREIGN KEY staff_user_role_id_fkey** - `FOREIGN KEY (role_id) REFERENCES staff_role(role_id)` (validated: true; deferrable: false)
- **PRIMARY KEY staff_user_pkey** - `PRIMARY KEY (staff_id)` (validated: true; deferrable: false)
- **UNIQUE staff_user_email_key** - `UNIQUE (email)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX staff_user_email_key ON public.staff_user USING btree (email)`
- `CREATE UNIQUE INDEX staff_user_pkey ON public.staff_user USING btree (staff_id)`

### public.story (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| story_id | bigint | no |  | ALWAYS |  |
| slug | text | no |  |  |  |
| published_version | integer | yes |  |  |  |
| published_at | timestamp with time zone | yes |  |  |  |
| published_by | bigint | yes |  |  |  |
| hidden_reason | text | yes |  |  |  |

Constraints:
- **FOREIGN KEY story_published_by_fkey** - `FOREIGN KEY (published_by) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **FOREIGN KEY story_published_revision_fk** - `FOREIGN KEY (story_id, published_version) REFERENCES story_revision(story_id, version)` (validated: true; deferrable: false)
- **PRIMARY KEY story_pkey** - `PRIMARY KEY (story_id)` (validated: true; deferrable: false)
- **UNIQUE story_slug_key** - `UNIQUE (slug)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX story_pkey ON public.story USING btree (story_id)`
- `CREATE UNIQUE INDEX story_slug_key ON public.story USING btree (slug)`

### public.story_revision (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| story_id | bigint | no |  |  |  |
| version | integer | no |  |  |  |
| title | character varying(150) | no |  |  |  |
| pillar_slug | character varying(30) | no |  |  |  |
| body | text | no |  |  |  |
| person_label | character varying(80) | yes |  |  |  |
| consent_id | bigint | yes |  |  |  |
| photo_key | text | yes |  |  |  |
| change_note | character varying(200) | yes |  |  |  |
| created_by | bigint | yes |  |  |  |
| created_at | timestamp with time zone | no | now() |  |  |

Constraints:
- **CHECK story_revision_version_check** - `CHECK (version > 0)` (validated: true; deferrable: false)
- **FOREIGN KEY story_revision_consent_id_fkey** - `FOREIGN KEY (consent_id) REFERENCES consent_record(consent_id)` (validated: true; deferrable: false)
- **FOREIGN KEY story_revision_created_by_fkey** - `FOREIGN KEY (created_by) REFERENCES staff_user(staff_id)` (validated: true; deferrable: false)
- **FOREIGN KEY story_revision_story_id_fkey** - `FOREIGN KEY (story_id) REFERENCES story(story_id)` (validated: true; deferrable: false)
- **PRIMARY KEY story_revision_pkey** - `PRIMARY KEY (story_id, version)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX story_revision_pkey ON public.story_revision USING btree (story_id, version)`

### public.support_type (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| support_type_id | smallint | no |  | BY DEFAULT |  |
| support_name | character varying(80) | no |  |  |  |

Constraints:
- **PRIMARY KEY support_type_pkey** - `PRIMARY KEY (support_type_id)` (validated: true; deferrable: false)
- **UNIQUE support_type_support_name_key** - `UNIQUE (support_name)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX support_type_pkey ON public.support_type USING btree (support_type_id)`
- `CREATE UNIQUE INDEX support_type_support_name_key ON public.support_type USING btree (support_name)`

### public.university_application (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| application_id | bigint | no |  | ALWAYS |  |
| problem_slug | text | no |  |  |  |
| team_name | character varying(120) | no |  |  |  |
| university | character varying(150) | no |  |  |  |
| program | character varying(150) | no |  |  |  |
| contact_name | character varying(100) | no |  |  |  |
| email | character varying(254) | no |  |  |  |
| team_size | integer | no |  |  |  |
| advisor | character varying(100) | yes |  |  |  |
| approach | text | no |  |  |  |
| experience | text | yes |  |  |  |
| availability | character varying(150) | no |  |  |  |
| milestone_agreement | boolean | no |  |  |  |
| consent_to_contact | boolean | no |  |  |  |
| status | text | no | 'Submitted'::text |  |  |
| created_at | timestamp with time zone | no | now() |  |  |

Constraints:
- **CHECK university_application_team_size_check** - `CHECK (team_size >= 1 AND team_size <= 12)` (validated: true; deferrable: false)
- **PRIMARY KEY university_application_pkey** - `PRIMARY KEY (application_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE INDEX university_application_created_at_idx ON public.university_application USING btree (created_at DESC)`
- `CREATE UNIQUE INDEX university_application_pkey ON public.university_application USING btree (application_id)`
- `CREATE INDEX university_application_problem_slug_idx ON public.university_application USING btree (problem_slug)`

### public.work_item (table)

| Column | Type | Nullable | Default | Identity/generated | Comment |
| --- | --- | --- | --- | --- | --- |
| work_item_id | bigint | no |  | BY DEFAULT |  |
| pillar_id | smallint | no |  |  |  |
| item_type | character varying(20) | no |  |  |  |
| name | character varying(150) | no |  |  |  |
| description | text | no |  |  |  |
| community_name | character varying(150) | no |  |  |  |
| latitude | numeric(9,6) | no |  |  |  |
| longitude | numeric(9,6) | no |  |  |  |
| start_date | date | no |  |  |  |
| active | boolean | no |  |  |  |

Constraints:
- **FOREIGN KEY work_item_pillar_id_fkey** - `FOREIGN KEY (pillar_id) REFERENCES pillar(pillar_id)` (validated: true; deferrable: false)
- **PRIMARY KEY work_item_pkey** - `PRIMARY KEY (work_item_id)` (validated: true; deferrable: false)

Indexes:
- `CREATE UNIQUE INDEX work_item_pkey ON public.work_item USING btree (work_item_id)`

## Enum and domain types

None.

## Triggers

None.

## Functions and procedures

None.

## Row security policies

None.

