# SRCA database proposal

**Status:** proposal for review, 2 December 2026. Nothing here has been run against the AWS database.

> **Update, 3 December 2026:** migration 018 drops `work_item`, `business_profile`, `metric_type`, `entry_metric` and `university_application`, and the column `field_entry.work_item_id`. They were empty and the app never used them. The diagrams and tables below still show them as originally proposed.

> **Update, 2 December 2026:** sign-in, sessions, the forms inbox and contacts, the website editor, stories and consent now run on PostgreSQL, using the smaller migrations in `sql/migrations/` (003-007) rather than this proposal. See the "Database" section of the main README. The field app now has a separate implementation in migration `008_field_work_storage.sql` and `data/work-records.js`; see `../field-app.md`. It stores compressed private JPEGs in `entry_media.jpeg_bytes` rather than an external object store. Phone entries may await a work-item link (`work_item_id` is nullable). The email, withdrawal-request and photo-register parts of this proposal are still to do. Migration 008 must be applied as schema owner before deploying the mobile changes.

Everything was tested on a throwaway local PostgreSQL 17 cluster loaded from `srca_schema.sql` (see [Validation](#7-validation)).

| File | What it is |
| --- | --- |
| `README.md` | This document: assessment, gap analysis, design, migration and integration plan |
| [`proposed-schema.sql`](proposed-schema.sql) | Every change as plain SQL in one transaction, one section per migration |
| [`knex-migrations/`](knex-migrations/) | The same changes as 10 Knex migrations with `up`/`down` (inactive folder) |
| [`migration-helpers.js`](migration-helpers.js) | Preflight checks the migrations share |
| [`seeds/010_import_public_content.js`](seeds/010_import_public_content.js) | One-time import of the public site's projects, reports, photos, stories and project board |
| [`inspect-live-schema.sql`](inspect-live-schema.sql) | Read-only checks to run against AWS **before** migrating |
| [`run-inspection.js`](run-inspection.js) | Runs the inspection with the app's own `.env` settings: `node docs/database/run-inspection.js > inspect-output.txt` |
| [`constraint-tests.sql`](constraint-tests.sql) | 72 constraint and behaviour tests (rolled back; local databases only) |

**Decisions recorded (2 December 2026):** children's photos may appear anywhere on the site, including stories, because every photo has a guardian's consent recorded in the register. Withdrawal requests are logged by staff; there is no public form. Public totals come only from program-report figures (currently SR&C's slides) until SR&C decides whether phone records count.

---

## 1. Assessment

1. **Only one workflow uses PostgreSQL today.** The public inquiry form writes `organization`, `contact`, `inquiry`, `inquiry_pillar` and `inquiry_support` ([data/inquiries.js](../../data/inquiries.js)). All staff work (CRM, review, stories, consent, staff accounts, emails, exports) runs on in-memory demo state seeded with fictional data ([data/office-demo.js](../../data/office-demo.js)). University applications are held in memory. Field records live in the phone's IndexedDB and server memory. Public content is JavaScript files.
2. **The snapshot has the right nouns but little workflow state.** The 18 tables cover contacts, inquiries, staff, field entries, media, consent, work items, metrics and audit. They lack follow-ups, phone UUIDs, versions and conflicts, per-photo consent answers, stories and versions, withdrawal requests, an email outbox and project applications.
3. **Several `NOT NULL`s contradict implemented flows.** These are `contact.email` (staff add phone-only contacts), `field_entry.work_item_id` and `location_description` (home visits; GPS without a community name), `consent_record.entry_id` (consent recorded by the office), `work_item.start_date` (businesses not yet open), and `audit_event.staff_id` plus `record_id bigint` (public-form events; UUID record ids).
4. **The schema enforces almost nothing beyond keys.** No `CHECK`s on statuses, types or coordinates; email uniqueness is case-sensitive; there are no indexes on foreign keys; timestamps have no time zone.
5. **Proposal:** 10 migrations, all 18 tables reused, 11 new tables, 3 views, nothing dropped. Every migration checks existing data first and stops with a clear message instead of guessing.
6. **Bugs found in the existing database path** (not fixed; you asked for analysis only):
   - *Lost inquiries* (**fixed 2 December**, commit `818d78c`). The pillar checkboxes aren't required, but `createInDatabase` always called `trx('inquiry_pillar').insert([])`. With an empty list Knex throws `The query is empty`, so the submission failed with a 500 error and was lost. The tests always send a pillar, so they didn't catch it. It now skips that insert when the list is empty.
   - *Contact overwrite* (**fixed 2 December**). `contact … onConflict('email').merge()` overwrote an existing supporter's name, phone, organization, role and country with whatever any visitor submitted using that email, and wiped optional fields left blank. `saveContact` now matches emails ignoring letter case and only fills in blank fields. Once migration 03 adds the `lower(email)` unique index, the database enforces the same rule (example in [6.4](#64-repository-examples)).
   - *Two sources of truth.* Each public inquiry is saved to PostgreSQL *and* to the in-memory office demo with a different id. The office never reads PostgreSQL.
   - *Time-zone shift.* `timestamp without time zone` columns are read by node-postgres as the Node process's local time, so the same row shows different times on a laptop in Utah and a UTC server.
7. **Validated locally, not on AWS.** The SQL file and the Knex migrations produce byte-identical schemas. All 72 constraint tests pass on both. Rolling back all migrations restores the original schema and data. The content import reproduces the site's published numbers (977 / 105 / 450 / 110, as of November 2026).

---

## 2. Workflow inventory: implemented vs planned

"Prototype" means the screen and logic exist on in-memory demo state, so persisting them is a real requirement. "Planned" means only TODOs, README next steps or notes exist.

| Workflow | Today | Status | Evidence |
| --- | --- | --- | --- |
| Public inquiry form | PostgreSQL + in-memory copy | **Implemented** | `routes/inquiries.js` `saveInquiry`; `data/inquiries.js` `createInDatabase` |
| Inquiry list, filters, queues | In memory | Prototype | `routes/office.js` `/office/forms`; `lib/form-inbox.js` |
| Assign, status, follow-up date and note | In memory | Prototype | `office-demo.js` `updateInquiry` |
| Internal notes | In memory | Prototype | `office-demo.js` `addNote` (shown per contact, across inquiries) |
| Staff-added contacts, edit, delete (erasure) | In memory | Prototype | `createContact`, `updateContact`, `deleteContact` |
| Staff accounts, roles, active flag, assigned work kinds, last-admin rule | In memory | Prototype | `/office/staff`; `office-demo.js` `addStaff`, `updateStaff` |
| Sign-in, sessions, MFA, server-side permission checks | Cookie holding a staff id | **Planned** (demo is insecure) | `lib/demo-session.js`, `routes/staff-auth.js` TODOs |
| Phone records: draft, queue, send, retry, duplicate guard | IndexedDB + server memory | Prototype | `public/js/work/store.js`, `sync.js`; `receiveRecordFromPhone` |
| Photo and receipt upload with retry, consent questions | Data URLs in server memory | Prototype | `/work/demo-api/records/:id/photos`; `record-form.js` `consentQuestions` |
| Review: accept, request change, office correction | In memory | Prototype | `/office/checks/:id/*`; `acceptRecord`, `requestChange`, `correctRecord` |
| Conflicting edits (phone edited an old version) | In memory | Prototype | `receiveRecordFromPhone` `baseVersion`; `resolveConflict` |
| Projects, businesses, approved reports, public results, map | JS files | Implemented (static) | `data/impact.js` (says it "becomes a query") |
| Stories: drafts, versions, restore, preview, publish | In memory (public site unchanged) | Prototype | `saveStoryDraft`, `publishStory`, `restoreStoryVersion`, `/preview` |
| Consent register, guardian consent, withdrawal | In memory (public site unchanged) | Prototype | `/office/consent`; `addConsent`, `withdrawConsent` |
| Withdrawal requests: confirm or decline | In memory | Prototype | `handleWithdrawalRequest`. Requests exist only as mock data today; **staff will log them** (decided), from emails as the privacy page says, or from calls |
| Site photo register and photo withdrawal | JS file + in memory | Implemented (static) / prototype | `data/photos.js`; `withdrawSitePhoto` |
| University problems and applications | In memory | **Implemented** (public form loses data on restart) | `data/university-projects.js` |
| Application scoring, approval, milestone funding, progress reports | None | **Planned** | `applications.ejs` TODO; README next steps |
| Email acknowledgments and staff notifications | Demo outbox in memory | Prototype (never sent) | `queueEmail`; `/office/emails` |
| CSV exports | From in-memory state | Prototype | `/office/exports`; TODO: export audit |
| Audit history | In memory | Prototype | `logActivity`, shown on records, inquiries, stories |
| Service worker, background sync | None | **Planned** | `sync.js` TODO |

---

## 3. Gap analysis

Priority: **Now** = needed to persist a workflow that is implemented or prototyped. **Planned** = needed only for a planned feature.

| Feature / workflow | Existing support | Required addition or change | Reason (evidence) | Priority |
| --- | --- | --- | --- | --- |
| Timestamps | `timestamp` without zone | Convert to `timestamptz` (values assumed UTC; migration refuses otherwise) | node-postgres reads them as local time | Now |
| Pillar slugs | `pillar.name` only | `pillar.slug` unique | Routes and forms use slugs (`/our-work/:pillar`, `PILLAR_LABELS`) | Now |
| Roles | `staff_role` (rows unknown) | Seed `field_worker`, `viewer`, `editor`, `admin`; CHECK | `lib/permissions.js` `ROLES` | Now |
| Record kinds | `field_entry.entry_type` free text | `entry_type` lookup table, FK from entries and assignments | `mock/work-records.js` `recordKinds`; used by two tables | Now |
| Contacts | `contact` (email NOT NULL, unique case-sensitively; country NOT NULL) | Email optional + `CHECK (email OR phone)`; unique `lower(email)`; country optional; `newsletter_opt_in`, `created_at`, `updated_at` | `routes/office.js` `contactFields` allows phone-only; `office-demo.js` compares lowercased emails; contact form edits newsletter | Now |
| Public upsert of contacts | Overwrites on email | Fill-blanks-only upsert on `lower(email)` | [Bug 2](#1-assessment) | Now |
| Inquiry follow-ups and closing | none | `follow_up_on`, `follow_up_note`, `closed_at`, `updated_at` | `updateInquiry`; queues "Follow-up due" | Now |
| Inquiry statuses, types, giving ranges | free text | CHECKs with the app's values | `INQUIRY_STATUSES`, `content.inquiryTypes`, `givingRanges` | Now |
| Assignment | `inquiry.assigned_staff_id` | Reuse; `ON DELETE SET NULL`; partial index for open items | "Assigned to me", "Unassigned" queues | Now |
| Internal notes | `inquiry_note` | Reuse; cascade with inquiry; index | `addNote` | Now |
| Erasure (delete contact) | FKs block deletes | Cascade notes, pillars, support and emails from inquiry | `deleteContact` | Now |
| Staff profile | `staff_user` | `title`, `created_at`, `last_sign_in_at`, `last_phone_contact_at`; unique `lower(email)` | `/office/staff` view; `recordsForWorker` updates last contact | Now |
| Assigned field work | none | `staff_work_assignment (staff_id, entry_type)` | `staff.assignedKinds`; `routes/work.js` `kindsFor` | Now |
| Real authentication | `password_hash`, `mfa_enabled` | Session store table, lockout columns, MFA secret and recovery codes | `staff-auth.js` TODOs | **Planned** (before real data) |
| Phone record identity and retries | bigint id only | `client_uuid` unique, `client_revision` | Phone makes the id (`store.js` `newId`); `receiveRecordFromPhone` duplicate check | Now |
| Kind-specific record fields | `result_summary`, `note` | `details jsonb` with size and type CHECKs | `record.details` differs per kind; office corrects any detail key | Now |
| Optimistic versioning | none | `version` | `baseVersion` check; `correctRecord` makes a new version | Now |
| Conflicting edits | none | `field_entry_conflict` (both copies, resolution) | `conflicts[]`, `resolveConflict` | Now |
| Records without a place or community | NOT NULL | `work_item_id` optional for home visits and program reports; location text optional when GPS exists | `recordProblems`: GPS *or* community; home visits have no project | Now |
| GPS accuracy, photos expected, review note, sent and updated times | partial | Add columns | `location.accuracy`, `photosExpected`, `reviewNote`, `sentAt`, `updatedAt` | Now |
| Review decisions | `review_status`, `reviewed_by`, `reviewed_at` | CHECKs: status values; reviewer required once reviewed; note required for change requests | `acceptRecord`, `requestChange` | Now |
| Photos and receipts | `entry_media` | `client_uuid` (retry), `kind`, `shows_person`, `subject_is_child`, `byte_size`, `removed_at` | `receivePhotoFromPhone`; photos removed on the phone | Now |
| Photo consent from the phone | `consent_record` (entry required) | Composite FK `(media_id, entry_id)`; `method`, `recorded_by` | `consentGiven`, `consentBy` per photo | Now |
| Office consent register | `consent_record` (entry required) | Entry optional; `subject_name`, `subject_is_child`, `method`, `covers_photo/story/name`, `notes`, `withdrawn_by`, `withdrawal_reason`; child requires guardian | `/office/consent` form; `publishProblem` checks `covers` | Now |
| Site photo register and withdrawal | none | `site_photo` + `public_site_photo` view | `data/photos.js`; `withdrawSitePhoto` TODO: "must check … before showing" | Now |
| Stories, versions, publishing | none | `story`, `story_version`, `public_story` view | `saveStoryDraft`, `publishStory`, `restoreStoryVersion` | Now |
| Withdrawal requests | none | `withdrawal_request` with `logged_by` staff; email optional (phone requests) | `handleWithdrawalRequest`, consent page; staff log requests (decided) | Now |
| Email notifications | none | `email_outbox` (queued now; delivery columns ready) | `queueEmail`; `/office/emails` | Now (sending planned) |
| Audit history | `audit_event` (staff and bigint id required) | Staff optional; `record_id` text; `summary`; `ip_address`; indexes | `logActivity` (actor null for public form; UUID ids; photo keys) | Now |
| Export audit | none | Uses `audit_event` (`record_type 'export'`) | exports TODO | Now |
| Projects and businesses | `work_item`, `business_profile` | `slug`, `start_note`; `start_date` optional; CHECKs; narrative optional | `impact.js` `businesses[].started: null` | Now |
| Calculated public results | `entry_metric`, `metric_type` | `metric_type.code` and `aggregation`; `approved_result` view over accepted program-report metrics | Results come only from approved entries (brief; `impact.js`); today's figures are from SR&C's slides | Now |
| University problems and applications | none | `project_problem`, `project_milestone`, `project_application` | `data/university-projects.js` (lost on restart) | Now |
| Application scoring and milestone funding | none | Review, decision, payment and report tables | No rubric is defined in the repo | **Planned** |
| Background sync, service worker | n/a | None (browser-side) | `sync.js` TODO | Planned, no schema |

---

## 4. Proposed structure

### 4.1 Relationships and cardinality

- An **organization** has many **contacts**; a contact has zero or one organization.
- A **contact** makes many **inquiries**. An inquiry has many **notes**, many **pillars** (M:N through `inquiry_pillar`), one or more **support types** (M:N through `inquiry_support`) and many **outbox emails**. It is assigned to zero or one **staff user**.
- A **staff role** has many **staff users**. A staff user may add many **entry types** (M:N through `staff_work_assignment`). A staff user records many **field entries** and reviews many.
- A **work item** (project or business) belongs to one **pillar**, has zero or one **business profile**, and has many **field entries**. A field entry has zero or one work item (home visits and organization-wide reports have none).
- A **field entry** has many **media**, many **metrics** (M:N with **metric types** through `entry_metric`), many **conflicts** and many **consent records**.
- A **media** row has zero or more **consent records**, which must belong to the same entry (composite FK).
- A **consent record** may be linked to by many **story versions** and many **site photos**.
- A **story** has many **versions** (1..n). It publishes zero or one of them (FK `(story_id, published_version_no)`).
- A **story version** has one **pillar**, zero or one **consent record** and zero or one **site photo**.
- A **withdrawal request** is logged by one **staff user**, refers to zero or one **story** and zero or one **site photo**, and has many **outbox emails**.
- A **project problem** has many **milestones** and many **applications**.
- An **audit event** has zero or one **staff actor** and refers to its record by `(record_type, record_id)`. This is deliberately not an FK: history must outlive deleted records.

### 4.2 ER diagram

Key columns only. **NEW TABLE** marks a proposed table. In existing tables, **new** marks an added column and **changed** marks a column whose nullability or type changes.

```mermaid
erDiagram
  organization ||--o{ contact : "employs"
  contact ||--o{ inquiry : "makes"
  inquiry ||--o{ inquiry_note : "has"
  inquiry ||--o{ inquiry_pillar : ""
  pillar ||--o{ inquiry_pillar : ""
  inquiry ||--|{ inquiry_support : ""
  support_type ||--o{ inquiry_support : ""
  staff_user |o--o{ inquiry : "assigned"
  staff_user ||--o{ inquiry_note : "writes"
  inquiry |o--o{ email_outbox : "causes"
  withdrawal_request |o--o{ email_outbox : "causes"

  staff_role ||--o{ staff_user : "has"
  staff_user ||--o{ staff_work_assignment : ""
  entry_type ||--o{ staff_work_assignment : ""
  staff_user |o--o{ audit_event : "acts"

  pillar ||--o{ work_item : "groups"
  work_item ||--o| business_profile : "profile"
  work_item |o--o{ field_entry : "reports on"
  entry_type ||--o{ field_entry : "kind"
  staff_user ||--o{ field_entry : "records / reviews"
  field_entry ||--o{ entry_media : "evidence"
  field_entry ||--o{ entry_metric : "measures"
  metric_type ||--o{ entry_metric : ""
  field_entry ||--o{ field_entry_conflict : "conflicts"
  field_entry |o--o{ consent_record : "photo consent"
  entry_media |o--o{ consent_record : "same entry"

  consent_record |o--o{ site_photo : "covers"
  pillar |o--o{ site_photo : "gallery"
  story ||--|{ story_version : "versions"
  story_version |o--o| story : "published"
  pillar ||--o{ story_version : ""
  consent_record |o--o{ story_version : "covers"
  site_photo |o--o{ story_version : "photo"
  staff_user ||--o{ withdrawal_request : "logs"
  story |o--o{ withdrawal_request : "about"
  site_photo |o--o{ withdrawal_request : "about"

  pillar ||--o{ project_problem : ""
  project_problem ||--|{ project_milestone : "milestones"
  project_problem ||--o{ project_application : "applications"

  organization {
    bigint organization_id PK
  }
  contact {
    bigint contact_id PK
    bigint organization_id FK
    varchar email "changed: optional, unique lower()"
    varchar country_region "changed: optional"
    boolean newsletter_opt_in "new"
    timestamptz created_at "new"
  }
  inquiry {
    bigint inquiry_id PK
    bigint contact_id FK
    bigint assigned_staff_id FK
    varchar status "CHECK"
    date follow_up_on "new"
    varchar follow_up_note "new"
    timestamptz closed_at "new"
  }
  inquiry_note {
    bigint note_id PK
  }
  inquiry_pillar {
    bigint inquiry_id PK
  }
  inquiry_support {
    bigint inquiry_id PK
  }
  pillar {
    smallint pillar_id PK
    varchar slug "new, unique"
  }
  support_type {
    smallint support_type_id PK
  }
  staff_role {
    smallint role_id PK
  }
  staff_user {
    bigint staff_id PK
    smallint role_id FK
    varchar title "new"
    timestamptz last_sign_in_at "new"
    timestamptz last_phone_contact_at "new"
  }
  staff_work_assignment {
    bigint staff_id PK "NEW TABLE"
    varchar entry_type PK
  }
  entry_type {
    varchar code PK "NEW TABLE"
  }
  audit_event {
    bigint audit_event_id PK
    bigint staff_id FK "changed: optional"
    varchar record_id "changed: bigint to text"
    text summary "new"
  }
  work_item {
    bigint work_item_id PK
    varchar slug "new, unique"
    date start_date "changed: optional"
    varchar start_note "new"
  }
  business_profile {
    bigint work_item_id PK
  }
  field_entry {
    bigint entry_id PK
    uuid client_uuid "new, unique"
    bigint work_item_id FK "changed: optional"
    integer version "new"
    uuid client_revision "new"
    jsonb details "new"
    smallint photos_expected "new"
  }
  field_entry_conflict {
    bigint conflict_id PK "NEW TABLE"
    bigint entry_id FK
    jsonb office_copy
    jsonb phone_copy
  }
  entry_media {
    bigint media_id PK
    uuid client_uuid "new, unique"
    varchar kind "new: receipt|photo"
    timestamptz removed_at "new"
  }
  entry_metric {
    bigint entry_id PK
  }
  metric_type {
    smallint metric_type_id PK
    varchar code "new, unique"
    varchar aggregation "new: sum|latest"
  }
  consent_record {
    bigint consent_id PK
    bigint entry_id FK "changed: optional"
    bigint media_id FK "same entry"
    varchar subject_name "new"
    boolean covers_story "new (+photo, name)"
    timestamptz withdrawn_at
  }
  site_photo {
    varchar photo_key PK "NEW TABLE"
    bigint consent_id FK
    boolean includes_children
    timestamptz withdrawn_at
  }
  story {
    bigint story_id PK "NEW TABLE"
    varchar slug
    integer published_version_no FK
  }
  story_version {
    bigint story_id PK "NEW TABLE"
    integer version_no PK
    bigint consent_id FK
    varchar photo_key FK
  }
  withdrawal_request {
    bigint request_id PK "NEW TABLE"
    varchar status
  }
  email_outbox {
    bigint email_id PK "NEW TABLE"
    bigint inquiry_id FK
    varchar status
  }
  project_problem {
    bigint problem_id PK "NEW TABLE"
  }
  project_milestone {
    bigint problem_id PK "NEW TABLE"
    smallint position PK
  }
  project_application {
    bigint application_id PK "NEW TABLE"
    bigint problem_id FK
  }
```

Views (not shown): `public_site_photo` and `public_story` (what the public site may show right now), and `approved_result` (program-report figures from accepted entries).

### 4.3 Table specifications

Full DDL is in [`proposed-schema.sql`](proposed-schema.sql). Every constraint and index is named there. All new timestamps are `timestamptz NOT NULL DEFAULT now()` unless noted. Every FK uses `ON UPDATE NO ACTION`: all keys are surrogate identities or immutable slugs and keys, so they never change.

#### New tables

**`entry_type`**: kinds of field record.
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `code` | varchar(30) | PK | CHECK snake_case. Seeds: `school_payment`, `water_station`, `home_visit`, `business_update`, `program_report` |
| `label` | varchar(80) | NOT NULL | unique |

**`staff_work_assignment`**: which record kinds a field worker may add.
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `staff_id` | bigint | PK, FK → `staff_user` | `ON DELETE CASCADE` |
| `entry_type` | varchar(30) | PK, FK → `entry_type` | |

**`field_entry_conflict`**: both copies when a phone edited an older version.
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `conflict_id` | bigint identity | PK | |
| `entry_id` | bigint | NOT NULL, FK → `field_entry` | `ON DELETE CASCADE` |
| `base_version`, `server_version` | integer | NOT NULL | CHECK `0 <= base < server` |
| `client_revision` | uuid | NOT NULL | UNIQUE `(entry_id, client_revision)`: a retried send never creates a second conflict |
| `office_copy`, `phone_copy` | jsonb | NOT NULL | `{details, occurredOn, community}` as the check page shows them |
| `resolution` | varchar(20) | NULL | CHECK `kept_office`, `used_phone` |
| `resolved_by` → `staff_user`, `resolved_at` | | NULL | CHECK: all three resolution columns set together |
Index: `(entry_id) WHERE resolved_at IS NULL` (open conflicts; dashboard count).

**`site_photo`**: the public photo register.
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `photo_key` | varchar(80) | PK | kebab-case; matches the file names in `public/img/photos/` |
| `width`, `height` | smallint | NOT NULL | > 0 |
| `alt_text` | varchar(400) | NOT NULL | not blank |
| `caption` | varchar(200) | NULL | |
| `pillar_id` | smallint | NULL, FK → `pillar` | gallery placement |
| `shows_people` | boolean | NOT NULL DEFAULT true | cautious default until checked |
| `includes_children`, `guardian_consent` | boolean | NOT NULL DEFAULT false | CHECK: children ⇒ guardian consent and shows people |
| `consent_id` | bigint | NULL, FK → `consent_record` | when a per-person record exists |
| `consent_confirmed_by`, `consent_confirmed_on`, `consent_note` | varchar / date / text | NOT NULL, NOT NULL, NULL | the register's current batch confirmations |
| `withdrawn_at`, `withdrawn_by`, `withdrawal_reason` | | NULL | CHECK: who/why only when withdrawn |
Index: `(pillar_id) WHERE withdrawn_at IS NULL`. Slot placement (`home-hero` and so on) stays in code. It's page layout, not data.

**`story`** and **`story_version`**: drafts with full history and one published version.
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `story.story_id` | bigint identity | PK | |
| `story.slug` | varchar(80) | NOT NULL | unique, kebab-case |
| `story.published_version_no` | integer | NULL | FK `(story_id, published_version_no)` → `story_version` |
| `story.published_at`, `published_by` | | NULL | CHECK: set together with the version |
| `story.hidden_reason` | varchar(30) | NULL | CHECK `withdrawal_request` |
| `story_version (story_id, version_no)` | bigint, integer | PK | `ON DELETE CASCADE` from story; version ≥ 1 |
| `title` | varchar(150) | NOT NULL | not blank |
| `pillar_id` | smallint | NOT NULL, FK | |
| `body` | text | NOT NULL | 1–3000 characters; paragraphs separated by a blank line |
| `person_label` | varchar(80) | NULL | drafts may name someone before consent is linked; publishing checks it |
| `consent_id` → `consent_record`, `photo_key` → `site_photo` | | NULL | indexed (withdrawal lookups) |
| `source_note`, `change_note` | varchar | NULL | |
| `is_demo` | boolean | NOT NULL DEFAULT false | |
| `created_by` → `staff_user`, `created_at` | | NOT NULL | |

**`withdrawal_request`**: logged by staff (decided); no public form.
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `request_id` | bigint identity | PK | |
| `requester_name` | varchar(120) | NOT NULL | |
| `requester_email` | varchar(254) | NULL | phone requests may have none; the outcome email is queued only when present |
| `logged_by` | bigint | NOT NULL, FK → `staff_user` | who entered the request |
| `story_id` → `story`, `photo_key` → `site_photo` | | NULL | `ON DELETE SET NULL` |
| `item_description` | varchar(300) | NOT NULL | |
| `details` | text | NULL | |
| `status` | varchar(20) | NOT NULL DEFAULT `open` | CHECK `open`, `withdrawn`, `declined` |
| `outcome_note`, `handled_by`, `handled_at` | | NULL | CHECK: handled ⇔ not open |
Index: `(created_at) WHERE status = 'open'`.

**`email_outbox`**
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `email_id` | bigint identity | PK | |
| `to_address`, `subject`, `body` | varchar(254), varchar(200), text | NOT NULL | acknowledgments never repeat the visitor's message (anti-spam TODO) |
| `kind` | varchar(30) | NOT NULL | CHECK `acknowledgment`, `staff_notification`, `withdrawal_outcome` |
| `inquiry_id` → `inquiry`, `withdrawal_request_id` → `withdrawal_request` | | NULL | `ON DELETE CASCADE` (erasure); at most one set |
| `status` | varchar(10) | NOT NULL DEFAULT `queued` | CHECK `queued`, `sent`, `failed`; `sent` ⇔ `sent_at` |
| `attempts`, `last_error`, `sent_at` | | | for the planned sender |
Indexes: queued `(created_at)`, `(created_at DESC)` for the outbox page, and one per FK. The label "Inquiry from X" and the link are derived from the FK, not stored.

**`project_problem`**, **`project_milestone`**, **`project_application`**
| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `project_problem.problem_id` | bigint identity | PK | `slug` unique |
| `pillar_id`, `title`, `summary`, `background`, `timeline`, `apply_by` | | NOT NULL | |
| `deliverables`, `skills` | text[] | NOT NULL DEFAULT `{}` | ordered display lists, never queried |
| `funding_usd` | numeric(10,2) | NOT NULL | > 0 |
| `status` | varchar(20) | NOT NULL DEFAULT `Open` | CHECK `Open`, `Closed` |
| `is_demo` | boolean | NOT NULL | the three current problems are demo |
| `project_milestone (problem_id, position)` | | PK | cascade with the problem; `release_pct` in (0, 100]. That the percentages sum to 100 is checked in the app (it spans rows). Amounts are derived. |
| `project_application.application_id` | bigint identity | PK | `problem_id` FK (`RESTRICT`) |
| team and contact fields | varchar/text | as the validator | lengths match `lib/validation.js` `LIMITS`; `team_size` 1–12; email format |
| `milestone_agreement`, `contact_consent` | boolean | NOT NULL | CHECK true (the form requires both) |
| `status` | varchar(20) | NOT NULL DEFAULT `Submitted` | CHECK `Submitted` only; scoring adds states later |
Index: `(problem_id, created_at DESC)`.

#### Changed existing tables

| Table | Changes |
| --- | --- |
| `pillar` | + `slug varchar(40) NOT NULL UNIQUE` (backfilled from the four known names) |
| `staff_role` | seed four roles; CHECK names |
| `metric_type` | + `code varchar(40) NOT NULL UNIQUE`, + `aggregation varchar(10) NOT NULL DEFAULT 'sum'` (`sum` or `latest`); `metric_name` unique; six seeded types |
| `contact` | `email` nullable with unique `lower(email)`; CHECK email or phone; email format; `country_region` nullable (`''` → NULL); + `newsletter_opt_in`, `created_at`, `updated_at` (backfilled from inquiries); index `organization_id` |
| `inquiry` | + `follow_up_on date`, `follow_up_note varchar(300)`, `closed_at`, `updated_at`; CHECK status, type, giving range, `closed_at ⇒ Closed`, non-blank message; `assigned_staff_id ON DELETE SET NULL`; indexes `contact_id`, `created_at DESC`, open-by-assignee, follow-up due |
| `inquiry_note`, `inquiry_pillar`, `inquiry_support` | FK to inquiry `ON DELETE CASCADE`; indexes for the reverse lookups |
| `staff_user` | + `title`, `created_at`, `last_sign_in_at`, `last_phone_contact_at`; unique `lower(email)` |
| `field_entry` | + `client_uuid uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()`, `version int NOT NULL DEFAULT 1`, `client_revision uuid`, `details jsonb NOT NULL DEFAULT '{}'`, `location_accuracy_m numeric(8,1)`, `photos_expected smallint`, `review_note`, `sent_at`, `updated_at`; `work_item_id` and `location_description` nullable; FK `entry_type`; 15 CHECKs (below); indexes: review queue, worker's records, accepted per place |
| `entry_media` | + `client_uuid` unique, `kind`, `shows_person`, `subject_is_child`, `byte_size`, `removed_at`; unique `file_path`; unique `(media_id, entry_id)` as the composite-FK target; CHECKs (receipt shows no person, child ⇒ person, JPEG, ≤ 1.2 MB) |
| `entry_metric` | cascade with entry; value ≥ 0; index `metric_type_id` |
| `consent_record` | `entry_id` nullable; + subject, child flag, method, three `covers_*`, notes, `recorded_by NOT NULL`, `created_at`, `withdrawn_by`, `withdrawal_reason`; composite FK `(media_id, entry_id)`; CHECKs (below) |
| `audit_event` | `staff_id` nullable; `record_id` → `varchar(64)`; + `summary`, `ip_address inet`; indexes by record, by time, by staff |
| `work_item` | + `slug` unique, `start_note`; `start_date` nullable; CHECK type and coordinates; index `pillar_id`. `community_name` holds the public location label ("Honiara · site to be confirmed") |
| `business_profile` | narrative nullable; cascade with work item |

### 4.4 Does the schema enforce the rules? (current vs proposed)

| Rule | Current snapshot | Proposed |
| --- | --- | --- |
| Valid statuses and types | Nothing: any string | CHECKs on inquiry status, type and giving range; field review status; entry type (FK); media kind; consent method; story hidden reason; request and outbox status; work item type; role names |
| Review consistency | Nothing | Reviewed ⇒ reviewer and time; change request ⇒ note; conflict resolution all-or-nothing; published story ⇒ version and time; handled request ⇔ not open |
| Coordinates | Any `numeric(9,6)`; latitude without longitude allowed | Ranges on entries and work items; latitude and longitude together; accuracy only with GPS; entry needs GPS or a community name |
| Consent relationships | `media_id` may point at a photo from a *different* entry; consent can't exist without an entry; a child could "consent" for themselves | Composite FK keeps the photo and consent on the same entry; office consent allowed without an entry; child ⇒ guardian; photo consent ⇒ covers photo; must cover something; withdrawal details only when withdrawn |
| Children on the public site | Nothing in the DB | `site_photo`: children ⇒ guardian consent (all current photos have it, so they may appear anywhere, including stories). The `public_story` and `public_site_photo` views re-check consent and withdrawal on every read |
| Retry safety | Nothing | Unique `client_uuid` on entries and media; unique `(entry_id, client_revision)` on conflicts |
| Case-insensitive identity | `contact.email`, `staff_user.email` unique case-sensitively | Unique `lower(email)` |
| Record ownership | `recorded_by` FK only | Still **app-level**: phone updates must filter `recorded_by = signed-in worker` (as `receiveRecordFromPhone` does). Whether the recorder's role may record, and the "last active admin" rule, span tables, so they belong in transactions with row locks ([6.5](#65-transaction-boundaries)) rather than triggers |
| Kind-specific record fields | n/a | Only the rule the server already validates (school payment amount > 0) is a CHECK; the rest stays in app validation (`routes/work.js` TODO) |

### 4.5 Deliberately not added

- **Permission tables.** Roles map to permissions in `lib/permissions.js`. A role table plus a CHECK is enough.
- **A field-entry version-history table.** The app keeps a version *number* and an audit line, not old copies (except in conflicts). Add one only if SR&C wants before/after values for office corrections.
- **Student, school, household or community tables.** These are mock picklists today; no workflow manages them.
- **Stored derived values.** Inquiry category, follow-up state, consent status, "photos received", milestone amounts, the outbox link and label, and public totals are all computed on read.
- **Photo slots, map illustrations, icons and labels.** These are page layout and stay in code.
- **`alsoIn` for photos.** No photo uses it.

---

## 5. Migration

### 5.1 Before migrating (AWS)

**Known from the repository (credential values not read or printed):**
- The local `.env` (git-ignored) sets `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_SSL_CA_FILE`, `DB_SSL_SERVERNAME`. It was copied from Jeremiah's machine. `DB_HOST` is `127.0.0.1` on a non-standard port, which looks like a local tunnel to the database, and `DB_SSL_SERVERNAME` names an RDS cluster endpoint (matching the "Aurora" comment in `data/inquiries.js`). `DB_SSL_CA_FILE` points to Amazon's RDS `global-bundle.pem` in Jeremiah's Downloads folder.
- **Only Jeremiah has database access.** On 2 December the read-only inspection was tried from another machine with this `.env`: the connection was refused because no tunnel was open there. Jeremiah needs to run it.
- `db/knex.js` builds the connection from those variables, with TLS verification when `DB_SSL=true`.
- The snapshot was dumped from PostgreSQL 17.9 (`gen_random_uuid()` is built in from version 13).
- Migrations `sql/migrations/001` and `002` were applied by hand; there is no migration tracking table.

**Unknown, needed before running anything:**
1. The live engine version, and whether the live schema still matches the snapshot. Run [`inspect-live-schema.sql`](inspect-live-schema.sql), which is read-only.
2. How Jeremiah's tunnel is opened (SSH bastion, SSM, or something else), and whether the production app reaches the database the same way.
3. Whether `DB_USER` **owns** the tables. `ALTER TABLE` requires ownership; the dump was taken with `--no-owner`. The inspection prints the owners.
4. Who can take a **manual cluster snapshot** (IAM access to the RDS console or CLI) and the backup retention period.
5. Who else writes to the database. A teammate applied 001 and 002; agree on a time when nobody submits forms during the migration.
6. Where the production app runs (no deployment configuration is in the repo) and which `.env` it uses.

### 5.2 Ordered plan (existing data preserved)

0. **Prepare** (no database changes): add `knexfile.js` and `db/config.js` ([5.3](#53-knex-setup)); move the migrations to `db/migrations/` and the helpers to `db/migration-helpers.js`; add `.env.example` with variable names only.
1. **Inspect** (Jeremiah, with the tunnel open): `node docs/database/run-inspection.js > inspect-output.txt`, which runs [`inspect-live-schema.sql`](inspect-live-schema.sql) in a read-only transaction. Expected results: all section-5 queries return zero rows; the field, media and consent tables are empty; four pillars with the names used in `data/inquiries.js`; `TimeZone = UTC`. Anything else means adjusting the migrations before going further.
2. **Rehearse**: restore the snapshot (or a `pg_dump` of AWS) into a local database and run the whole plan there, including the app and tests.
3. **Snapshot** the AWS cluster.
4. **Migrate one step at a time**: `npx knex migrate:up` ten times, checking after each. Every migration runs in a transaction and starts with its own preflight checks. Order: 01 timestamps → 02 reference data → 03 contacts and inquiries → 04 staff → 05 field entries → 06 consent → 07 photos, stories, withdrawals → 08 outbox and audit → 09 work items and results → 10 university projects.
5. **Create the first admin** (script below), then run the content import seed with `SEED_ADMIN_EMAIL`.
6. **Connect features** in the order in [6.1](#61-order-of-connecting-features), behind the existing function names.

Notes:
- `npx knex migrate:latest` runs all pending migrations **in one transaction**. Observed locally: a failure in 07 rolled back 01–06 too. That's safe, but `migrate:up` is easier to review.
- `migrate:status` and `migrate:list` **create** the `knex_migrations` tables if missing, so they are not read-only.
- `ALTER TABLE` takes exclusive locks. The tables are small, so each step should take well under a second, but run it when nobody is using the forms.

### 5.3 Knex setup

Extract the connection from `db/knex.js` so the app and the CLI share it:

```js
// db/config.js
require('dotenv').config();
const fs = require('node:fs');

const ssl = process.env.DB_SSL === 'true'
  ? {
      rejectUnauthorized: true,
      ...(process.env.DB_SSL_SERVERNAME ? { servername: process.env.DB_SSL_SERVERNAME } : {}),
      ...(process.env.DB_SSL_CA_FILE ? { ca: fs.readFileSync(process.env.DB_SSL_CA_FILE, 'utf8') } : {}),
    }
  : undefined;

module.exports = {
  client: 'pg',
  connection: process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, ssl }
    : { host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), database: process.env.DB_NAME,
        user: process.env.DB_USER, password: process.env.DB_PASSWORD, ssl },
  pool: { min: 0, max: Number(process.env.DB_POOL_MAX || 5) },
};

// db/knex.js
module.exports = require('knex')(require('./config'));

// knexfile.js (repo root)
module.exports = {
  ...require('./db/config'),
  migrations: { directory: './db/migrations', tableName: 'knex_migrations' },
  seeds: { directory: './db/seeds' },
};
```

Two node-postgres behaviours the repositories must handle:
- `bigint` columns come back as **strings** (`'4'`, not `4`). Comparisons like `existing.recorded_by !== workerId` silently fail. Either compare with `String(...)`, or set `require('pg').types.setTypeParser(20, Number)` once in `db/config.js` (safe: ids stay far below 2⁵³).
- `numeric` columns (`latitude`, `metric_value`, `funding_usd`) also come back as strings. Convert them in the repository.

### 5.4 Rollback limitations

Every migration has a `down`. All ten were rolled back and re-applied locally, and the result matched the original schema exactly. Limits:

| Migration | `down` refuses or loses |
| --- | --- |
| 01 timestamps | Lossless |
| 02 reference data | Leaves the seeded role and metric rows in place (other rows may reference them); re-running `up` handles them |
| 03 contacts and inquiries | **Refuses** while phone-only contacts exist; follow-ups are lost; blank countries return as `''` |
| 04 staff | Titles, sign-in times and assignments are lost |
| 05 field entries | **Refuses** while entries lack a work item or location text; details, versions, conflicts and photo flags are lost |
| 06 consent | **Refuses** while office-recorded consents exist; consent details are lost |
| 07 photos, stories, withdrawals | Drops the tables (stories and their history are lost) |
| 08 outbox and audit | **Refuses** while audit rows have no actor or a non-numeric id; the outbox is lost |
| 09 work items | **Refuses** while a work item has no start date |
| 10 university projects | Drops applications: **export them first** |

After real use, restoring the pre-migration cluster snapshot is the dependable rollback; `down` is for rehearsals.

### 5.5 Seed and reference data

- **In the migrations** (every environment needs them): four roles, five entry types, six metric types (`children_in_school`, `wash_stations`, `people_served` as `sum`; `local_employees`, `business_employees`, `costs_covered_pct` as `latest`), and pillar slugs.
- **Already in `sql/migrations/001` and `002`**: pillars and support types. The inspection confirms they exist.
- **One-time import** ([`seeds/010_import_public_content.js`](seeds/010_import_public_content.js)): 5 work items with 3 business profiles; the 3 approved program reports as accepted `program_report` entries with metrics (deterministic ids, so re-runs skip them); 29 register photos; the 5 public stories published as version 1; the 3 demo project problems with 9 milestones. It never reads `data/mock/`. Fictional data belongs only in a local development seed guarded by `NODE_ENV !== 'production'`.
- **First admin**: no staff rows exist yet, and the seed needs an author. Use a one-off script that prompts for the password, hashes it with Node's built-in `crypto.scrypt` (no new dependency), and inserts with `mfa_enabled = false`. Never commit or print the password.

---

## 6. Connecting the application

### 6.1 Order of connecting features

1. **Tooling and rehearsal** (5.2 steps 0–2). Fix bugs 1 and 2 in `data/inquiries.js` first: they affect live data today.
2. **Real sign-in and server-side permissions.** Every write records a staff FK, and the office will show real personal data. The cookie in `lib/demo-session.js` lets anyone become an admin by editing it. Add a session store (for example `connect-pg-simple`'s own table), password verification, and the existing `can()` checks against the session user.
3. **University applications.** A public form is losing data on every restart; the change is small.
4. **CRM**: contacts, inquiries, notes, assignment, follow-ups, staff-added contacts, erasure, with the outbox and audit written in the same transactions. This removes the double write in `routes/inquiries.js` `saveInquiry`.
5. **Staff accounts and assigned work.**
6. **Public content from the database**: work items, `approved_result`, `public_site_photo`, `public_story`. Public pages then reflect withdrawals immediately.
7. **Consent register, site-photo withdrawal, stories (draft, version, publish), withdrawal requests.**
8. **Field records**: sync API, private evidence storage, review, corrections, conflicts. This is the largest piece and depends on the storage decision in [6.6](#66-photo-and-receipt-storage).
9. **Exports** from the database, with an audit row per export.
10. **Planned**: email sender, MFA, application scoring and milestones, service worker.

### 6.2 Files and functions that must change

| File | Change |
| --- | --- |
| `db/knex.js`, new `db/config.js`, new `knexfile.js` | Shared config ([5.3](#53-knex-setup)) |
| `data/inquiries.js` | Fill-blanks upsert; skip empty pillar insert; write outbox, audit and newsletter in the transaction; becomes the CRM repository (`listInquiries` with filters, `getInquiry`, `updateInquiry`, `addNote`, `createContact`, `updateContact`, `deleteContact`, `listContacts`) |
| `data/office-demo.js` | Shrinks feature by feature, then is deleted. Its functions become async repositories with the **same names and return shapes** (`describeInquiry`, `describeRecord`, `describeStory` stay as mappers) |
| `routes/office.js`, `routes/work.js`, `routes/staff-auth.js`, `routes/inquiries.js` | `await` the repository calls (Express 5 already forwards async errors); validate UUID params before querying; pass the version the reviewer saw into accept and request-change |
| `lib/demo-session.js` | Replaced by a real session (planned step 2); `requireStaff` keeps its interface |
| `lib/form-inbox.js` | `categoryFor`, `inQueue` can stay in JS, or become `WHERE` clauses for server-side filtering and paging |
| `data/impact.js` | Export `projects`, `businesses`, `approvedEntries` (for the import); then `getHeadlineResults`, `getPlaces`, `getBusinesses` read `work_item` and `approved_result`. Illustration paths stay in code, keyed by slug |
| `data/photos.js` | `getPhoto`, `getPillarPhotos` read `public_site_photo`; `slots` stays in code |
| `routes/pages.js` `pillarPageData` | Stories from `public_story` instead of `content.stories` |
| `data/university-projects.js` | `createApplication`, `listApplications`, `listProblems`, `findProblem` use the three tables; milestone amounts stay derived |
| `routes/office.js` `EXPORTS` | `rows()` become queries; insert an audit row before streaming |
| `public/js/work/sync.js` | Point `API` at the real endpoint; no payload change needed |
| `public/js/work/store.js` | Per-worker storage and clearing at sign-out (existing TODO) |
| `views/staff/office/check.ejs` | Gate the details list (student names, amounts, exact GPS) by `records.evidence`. Today viewers see them; only the photos are gated |
| `views/staff/office/consent.ejs` + route | Merge "guardian name" and "given by" into one field: for a child, the person giving consent *is* the guardian (`is_guardian = true`). Add a **"Log a withdrawal request"** form (name, optional email, the story or photo, details) that sets `logged_by` |
| `data/office-demo.js` `handleWithdrawalRequest` | Queue the outcome email only when the request has an email address |
| `data/office-demo.js` `publishProblem` | Remove the "photos showing children are never published" rule (children's photos are allowed; the register requires a guardian's consent) |
| `test/*.js` | Repository tests against a disposable local database (`TEST_DATABASE_URL`); keep the HTTP tests |

### 6.3 Mapping current fields to columns

**Staff** (`mock/staff.js`) → `staff_user`: `id → staff_id`, `name → name`, `email → email`, `role → role_id` (via `staff_role.role_name`), `title → title`, `active → active`, `lastSignIn → last_sign_in_at`, `lastPhoneContact → last_phone_contact_at`, `assignedKinds[] → staff_work_assignment rows`. The password is entered at account creation and stored as `password_hash`.

**Contacts and inquiries** (`mock/supporters.js`, public form `toInquiryRecord`)
| Current field | Column |
| --- | --- |
| `contact.name/email/phone/role/country` | `contact.name/email/phone/role_title/country_region` |
| `contact.organization` (text) | `organization.organization_name` → `contact.organization_id` |
| `contact.newsletter` | `contact.newsletter_opt_in` (current preference); each submission's tick also goes in `inquiry.newsletter_opt_in` |
| `contact.createdAt` | `contact.created_at` |
| `inquiry.inquiryType/status/givingRange/message/sourcePage` | `inquiry.inquiry_type/status/giving_range/message/source_page` |
| `inquiry.university/program` | `inquiry.university_name/university_program` |
| `inquiry.equipmentDescription/wantsInstructions` | `inquiry.equipment_description/wants_instructions` |
| `inquiry.supportType` | `inquiry_support` row (label via `SUPPORT_LABELS`) |
| `inquiry.pillars[]` | `inquiry_pillar` rows (via `pillar.slug`) |
| `inquiry.assignedTo` | `inquiry.assigned_staff_id` |
| `inquiry.followUpOn/followUpNote` | `inquiry.follow_up_on/follow_up_note` |
| `inquiry.closedAt/updatedAt/createdAt` | `inquiry.closed_at/updated_at/created_at` |
| `consentToContact` | `inquiry.contact_consent` (staff-added: `false`) |
| `note.inquiryId/authorId/body/createdAt` | `inquiry_note.inquiry_id/staff_id/note_text/created_at` (the note's `contactId` is derived through the inquiry) |
| Derived (not stored) | `followUpState`, category, `assignee`, labels, `otherInquiries` |

**Field records** (`mock/work-records.js`, phone payload in `sync.js`)
| Current field | Column |
| --- | --- |
| `id` (phone UUID) | `field_entry.client_uuid` (`entry_id` stays internal) |
| `workerId` | `recorded_by` |
| `kind` | `entry_type` |
| `details{}` | `details` jsonb: `student, school, amount, currency, paidFor` / `household, stage, peopleServed, notes` / `household, needs[], notes` / `business, employees, sales, salesCurrency, notes` (the phone sends `salesCurrency`; the mock uses `currency`) |
| `details.business` (a name) | `work_item_id` for business updates. Send the work item's slug from the phone instead of the name |
| school payments, water stations | `work_item_id` = the `school-fees` / `wash-stations` project |
| `occurredOn` | `entry_date` |
| `community` | `location_description` |
| `location.lat/lon/accuracy` | `latitude/longitude/location_accuracy_m` |
| `status` | `review_status` |
| `version`, `revision`, `baseVersion` | `version`, `client_revision`; `baseVersion` is compared, not stored |
| `reviewNote`, `reviewedBy`, `reviewedAt` | `review_note`, `reviewed_by`, `reviewed_at` |
| `photosExpected`, `sentAt`, `updatedAt` | `photos_expected`, `sent_at`, `updated_at` |
| `conflicts[]` | `field_entry_conflict` rows (`officeCopy → office_copy` …, `resolution/resolvedBy/resolvedAt`) |
| `photos[].id/kind/showsPerson/subjectIsChild` | `entry_media.client_uuid/kind/shows_person/subject_is_child` |
| `photos[].src` (data URL) | file in private storage; `entry_media.file_path` = its key; `byte_size`, `mime_type` |
| `photos[].consentGiven/consentBy` | a `consent_record` row (`media_id`, `entry_id`, `consented_by_name`, `is_guardian = subjectIsChild`, `covers_photo`, method `Recorded on phone`) only when consent was given; no row = private to the office |
| Derived | `title`, `photosReceived`, `openConflicts`, `hasOpenConflict` |

**Consent, stories, requests, emails, activity** (`mock/content.js`, `office-demo.js`)
| Current field | Column |
| --- | --- |
| `consent.subjectName/subjectIsChild/givenBy/method/notes/givenOn` | `subject_name/subject_is_child/consented_by_name/method/notes/consent_date` |
| `consent.guardianName` | merged into `consented_by_name` with `is_guardian = true` |
| `consent.covers.photo/story/name` | `covers_photo/covers_story/covers_name` |
| `consent.recordedBy`, `createdAt` | `recorded_by`, `created_at` |
| `consent.status` | derived: `withdrawn_at IS NULL` |
| `consent.withdrawnAt/withdrawnBy/withdrawalReason` | `withdrawn_at/withdrawn_by/withdrawal_reason` |
| `story.slug/publishedVersionNo/publishedAt/publishedBy/hiddenReason` | `story.*` (`'withdrawal'` → `'withdrawal_request'`) |
| `version.versionNo/title/pillar/body/personLabel/consentId/isDemo/changeNote/createdBy/createdAt` | `story_version.*` (pillar via slug) |
| `version.photo{src, alt, showsPeople, showsChildren}` | `story_version.photo_key` → `site_photo` (flags live on the photo) |
| public `content.stories[].body[]`, `photoKey`, `source` | `body` joined with blank lines, `photo_key`, `source_note` |
| `withdrawalRequest.name/email/storyId/itemDescription/details/status/outcomeNote/handledBy/handledAt` | `withdrawal_request.requester_name/requester_email/story_id/item_description/details/status/outcome_note/handled_by/handled_at`, plus `logged_by` (the staff member who entered it) |
| `photoWithdrawals[key]` | `site_photo.withdrawn_at/withdrawn_by/withdrawal_reason` |
| `photos.js` entry `name/width/height/alt/caption/pillar/includesChildren` | `site_photo.photo_key/width/height/alt_text/caption/pillar_id/includes_children` |
| `photos.js consent.status/confirmedBy/confirmedOn/guardianConsent/note` | `withdrawn_at IS NULL`/`consent_confirmed_by/consent_confirmed_on/guardian_consent/consent_note` |
| `email.to/subject/body/kind/createdAt` | `email_outbox.to_address/subject/body/kind/created_at` (`'Acknowledgment'` → `acknowledgment` …) |
| `email.relatedLabel/relatedHref` | derived from `inquiry_id` / `withdrawal_request_id` |
| `activity.userId/entityType/entityId/summary/createdAt` | `audit_event.staff_id/record_type/record_id/summary/created_at` (`'record'` → `'field_entry'`); `action` = a short code (`status_changed`, `assigned`, `note_added`, `accepted` …) |

**Public content** (`data/impact.js`, `data/university-projects.js`)
| Current field | Column |
| --- | --- |
| `place.slug/kind/pillar/name/coords` | `work_item.slug/item_type/pillar_id/name/latitude,longitude` |
| `place.location` | `work_item.community_name` |
| `place.summary` / `whatItDoes` | `work_item.description` |
| `business.started/startNote` | `work_item.start_date/start_note` (+ a `business_profile` row) |
| `place.photo`, `image`, `imageAlt` | stay in code (slot and illustration keyed by slug) |
| `approvedEntries[].id/place/date` | `program_report` entry: `client_uuid = md5(id)::uuid`, `work_item_id`, `entry_date`, accepted |
| `approvedEntries[].metric/count/peopleServed` | `entry_metric` rows (`children_in_school`, `wash_stations`, `local_employees`, `people_served`) |
| problem `slug/pillar/title/summary/background/deliverables/skills/funding/timeline/applyBy/status` | `project_problem.*` (`funding_usd`, `apply_by`) |
| `milestones[].title/release` | `project_milestone.title/release_pct` (`position` = order) |
| application fields (`toApplicationRecord`) | `project_application.*` (`problem` slug → `problem_id`; `consentToContact` → `contact_consent`) |

### 6.4 Repository examples

**Public inquiry: one transaction, fill-blanks upsert, no empty insert, outbox and audit together**
```js
async function createInquiry(data) {
  return db.transaction(async (trx) => {
    const organizationId = await upsertOrganization(trx, data); // unchanged logic
    const { rows: [contact] } = await trx.raw(`
      INSERT INTO contact (organization_id, name, email, phone, country_region, role_title, newsletter_opt_in)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT ((lower(email))) WHERE email IS NOT NULL DO UPDATE SET
        organization_id   = coalesce(contact.organization_id, EXCLUDED.organization_id),
        phone             = coalesce(contact.phone, EXCLUDED.phone),
        country_region    = coalesce(contact.country_region, EXCLUDED.country_region),
        role_title        = coalesce(contact.role_title, EXCLUDED.role_title),
        newsletter_opt_in = contact.newsletter_opt_in OR EXCLUDED.newsletter_opt_in,
        updated_at        = now()
      RETURNING contact_id`,
      [organizationId, data.name, data.email, data.phone, data.country, data.role, data.newsletter]);

    const [inquiry] = await trx('inquiry').insert({ contact_id: contact.contact_id, status: 'New', /* … */ })
      .returning(['inquiry_id', 'created_at']);
    const pillarIds = await idsBySlug(trx, 'pillar', data.pillars);
    if (pillarIds.length) await trx('inquiry_pillar').insert(pillarIds.map((pillar_id) => ({ inquiry_id: inquiry.inquiry_id, pillar_id })));
    await trx('inquiry_support').insert({ inquiry_id: inquiry.inquiry_id, support_type_id: await supportTypeId(trx, data.supportType) });

    const reviewers = await activeStaffWithRoles(trx, ['editor', 'admin']);
    await trx('email_outbox').insert([
      { kind: 'acknowledgment', to_address: data.email, inquiry_id: inquiry.inquiry_id, ...acknowledgment(data) },
      ...reviewers.map((person) => ({ kind: 'staff_notification', to_address: person.email, inquiry_id: inquiry.inquiry_id, ...newInquiryNotice(data, inquiry) })),
    ]);
    await trx('audit_event').insert({ staff_id: null, action: 'received', record_type: 'inquiry',
      record_id: String(inquiry.inquiry_id), summary: `Received from the public form on ${data.sourcePage}` });
    return inquiry;
  });
}
```

**Phone record: retry-safe create, ownership, duplicate, conflict, update**
```js
async function receiveRecordFromPhone(workerId, payload) {
  return db.transaction(async (trx) => {
    const fields = await toEntryColumns(trx, payload); // entry_type, details, entry_date, location…, work_item_id
    await trx('staff_user').where({ staff_id: workerId }).update({ last_phone_contact_at: trx.fn.now() });

    const [created] = await trx('field_entry')
      .insert({ ...fields, client_uuid: payload.id, recorded_by: workerId, review_status: 'submitted',
                client_revision: payload.revision, sent_at: trx.fn.now() })
      .onConflict('client_uuid').ignore()             // two simultaneous retries: one wins, one falls through
      .returning('*');
    if (created) return done(trx, workerId, created, 'created', 'Sent from phone');

    const existing = await trx('field_entry').where({ client_uuid: payload.id }).forUpdate().first();
    if (String(existing.recorded_by) !== String(workerId)) return { result: 'forbidden' };
    if (payload.revision && existing.client_revision === payload.revision) return { result: 'duplicate', record: phoneCopy(existing) };

    if (Number(payload.baseVersion) !== existing.version) {
      await trx('field_entry_conflict').insert({
        entry_id: existing.entry_id, base_version: Number(payload.baseVersion), server_version: existing.version,
        client_revision: payload.revision, office_copy: copyOf(existing), phone_copy: copyOf(fields),
      }).onConflict(['entry_id', 'client_revision']).ignore();
      await trx('field_entry').where({ entry_id: existing.entry_id }).update({ client_revision: payload.revision });
      return done(trx, workerId, existing, 'conflict', 'Phone sent changes to an older version. Both copies kept for the office.');
    }

    const [updated] = await trx('field_entry').where({ entry_id: existing.entry_id })
      .update({ ...fields, version: existing.version + 1, client_revision: payload.revision,
                review_status: 'submitted', review_note: null, sent_at: trx.fn.now(), updated_at: trx.fn.now() })
      .returning('*');
    if (Array.isArray(payload.photoIds)) {                 // photos removed or retaken on the phone
      await trx('entry_media').where({ entry_id: existing.entry_id }).whereNull('removed_at')
        .whereNotIn('client_uuid', payload.photoIds.filter(isUuid)).update({ removed_at: trx.fn.now() });
    }
    return done(trx, workerId, updated, 'updated', 'Changed on the phone and sent again');
  });
}
```

**Headline results (sums for running totals, latest-per-place for snapshots)**. Tested; a newer employee report replaces the old one instead of adding to it.
```sql
WITH latest AS (
  SELECT DISTINCT ON (metric_code, work_item_id) metric_code, work_item_id, metric_value, entry_date
    FROM approved_result WHERE aggregation = 'latest'
   ORDER BY metric_code, work_item_id, entry_date DESC, entry_id DESC)
SELECT metric_code, sum(metric_value) AS value, max(entry_date) AS as_of FROM latest GROUP BY metric_code
UNION ALL
SELECT metric_code, sum(metric_value), max(entry_date) FROM approved_result WHERE aggregation = 'sum' GROUP BY metric_code;
```

**Publishing a story (the consent row is locked so it can't be withdrawn mid-publish)**
```js
async function publishStory(actorId, storyId) {
  return db.transaction(async (trx) => {
    const story = await trx('story').where({ story_id: storyId }).forUpdate().first();
    if (!story) return { error: 'Story not found.' };
    const latest = await trx('story_version').where({ story_id: storyId }).orderBy('version_no', 'desc').first();
    const consent = latest.consent_id && await trx('consent_record').where({ consent_id: latest.consent_id }).forShare().first();
    const photo = latest.photo_key && await trx('site_photo').where({ photo_key: latest.photo_key }).forShare().first();
    const problem = publishProblem(story, latest, consent, photo);   // today's rules, unchanged
    if (problem) return { error: problem };
    await trx('story').where({ story_id: storyId })
      .update({ published_version_no: latest.version_no, published_at: trx.fn.now(), published_by: actorId });
    await audit(trx, actorId, 'published', 'story', storyId, `Published version ${latest.version_no}`);
    return { story: await describeStory(trx, storyId) };
  });
}
```

**Last active admin (race-safe)**
```js
await db.transaction(async (trx) => {
  const admins = await trx('staff_user as s').join('staff_role as r', 'r.role_id', 's.role_id')
    .where({ 'r.role_name': 'admin', 's.active': true }).forUpdate('s').select('s.staff_id');
  const demotesAdmin = admins.some((a) => String(a.staff_id) === String(id)) && (changes.role !== 'admin' || changes.active === false);
  if (demotesAdmin && admins.length === 1) return { error: 'last-admin' };
  /* update, staff_work_assignment replace, audit */
});
```

### 6.5 Transaction boundaries

Each line must succeed or fail as a whole:

| Action | In one transaction |
| --- | --- |
| Public inquiry | organization, contact upsert, inquiry, pillars, support, acknowledgment and staff emails, audit |
| Update inquiry | lock the inquiry row; status, `closed_at`, assignment, follow-up; assignment email; one audit row per change |
| Add note | note, `inquiry.updated_at`, audit |
| Staff-added contact | contact, its "Added by staff" inquiry, audit |
| Erase contact | delete inquiries (cascades notes, pillars, support, emails), delete contact, audit row **without personal details** |
| Staff create or update | lock active admins (last-admin rule); user; replace work assignments; audit |
| Phone record | insert-or-lock, ownership, duplicate check, conflict row, update, removed photos, last phone contact, audit |
| Photo upload | *storage write first, outside the transaction*; then `entry_media` (`ON CONFLICT (client_uuid) DO NOTHING`) and the photo's `consent_record` |
| Accept or request change | `UPDATE … WHERE entry_id = ? AND version = ?` (the version the reviewer saw), audit; 0 rows = someone changed it, show the record again |
| Office correction | details, `version + 1`, audit |
| Resolve conflict | lock entry and conflict; apply the phone copy if chosen (`version + 1`, `submitted`); mark resolved; audit |
| Save story draft | lock or insert the story; next `version_no`; audit |
| Publish or unpublish | lock the story, share-lock consent and photo, check, update, audit |
| Withdraw consent | consent, audit for it and each affected story (public views hide them immediately) |
| Log withdrawal request | request (with `logged_by`), audit |
| Handle withdrawal request | lock the request `WHERE status = 'open'`; story `hidden_reason`; withdraw the linked consent; request outcome; outcome email if there is an address; audit |
| Withdraw site photo | photo columns, audit |
| CSV export | audit row (who, which export, when), then stream the file |

### 6.6 Photo and receipt storage

- **Private evidence (field photos and receipts)** stays private. `entry_media` is never public. The row stores an *opaque key*, not a URL: for example `evidence/<entry client_uuid>/<photo client_uuid>.jpg`. Because the key is deterministic, a retried upload overwrites the same object instead of creating a stray copy. The flow: validate the JPEG and size, write the object, then insert the row in a transaction. If the insert fails, the next retry reuses the key. A periodic cleanup can remove objects with no row.
- **Serving evidence**: an authenticated route such as `/office/evidence/:mediaUuid` behind `requireStaff('records.evidence')`. It validates the UUID, looks up `file_path` where `removed_at IS NULL`, and streams the file with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. Never use `express.static` for evidence. The phone already re-encodes photos, which strips location metadata (`record-form.js`). Re-encoding on the server would also need an image library at runtime (`sharp` is currently a dev dependency only).
- **Public media** is the `site_photo` register. Files are made by `npm run photos` from `photos/originals/` into `public/img/photos/`, which is static and public. The database decides *whether* a photo may show (`public_site_photo`), so withdrawing a photo takes effect immediately. The file stays on disk until someone removes it from the repo.
- **Promoting a field photo to the public site** isn't implemented. It would need consent covering photos (`consent_record` for that media), an explicit staff action that copies a re-encoded version into the public set, and a `site_photo` row linked to that consent.
- **Where evidence is stored** is not configured anywhere in the repo (today it is data URLs in server memory). A code comment mentions Amazon S3 as an example only. The schema doesn't depend on the choice. Before building step 8, decide on the store, its access policy (no public access), encryption, retention period and backups.

---

## 7. Validation

### 7.1 What was run (local throwaway PostgreSQL 17.11, never AWS)

| Check | Result |
| --- | --- |
| Snapshot schema plus fixture rows written the way `data/inquiries.js` writes them, plus `sql/migrations/001` and `002`, then `proposed-schema.sql` | Applied cleanly |
| Preflight: non-UTC session; emails differing only by case | Both stopped the migration and rolled back everything |
| `constraint-tests.sql` (72 cases: backfills, uniqueness, every CHECK and FK, erasure cascade, retries, conflicts, results view, consent withdrawal hiding stories and photos at once, staff-logged requests, a children photo shown in a story) | 72/72 on the SQL-built database and on the Knex-built database; repeatable |
| Read-only inspection against AWS | **Not run**: no tunnel on this machine (connection refused). Jeremiah runs `run-inspection.js` |
| Knex `migrate:latest` vs the SQL file | `pg_dump --schema-only` outputs identical |
| `migrate:rollback --all` | Schema identical to the original; data restored (blank countries, timestamps) |
| Rollback, then `migrate:latest` again | Clean (after fixing a metric-seed collision this test found) |
| Content import seed, run twice | Idempotent; `approved_result` gives 977 / 105 / 450 / 110 as of 2026-11-30, matching the site |
| `inspect-live-schema.sql` against the snapshot copy | Runs in a read-only transaction; reports the expected counts |

### 7.2 Checks to run when adopting

- **Existing workflows**: `npm test` (55 tests) after each step, plus a DB-backed run of the inquiry tests against the rehearsal database. Add a test that submits an inquiry with **no pillar** (bug 1). Check that the office inbox shows inquiries from the database and that `/office/supporters/:id` still works.
- **FK and uniqueness enforcement**: run `constraint-tests.sql` on the rehearsal database after migrating. Then rerun `inspect-live-schema.sql` sections 2 and 5 on AWS after each step.
- **Permission and private-data boundaries**: a viewer gets 403 on `/office/evidence/*` and doesn't see student names, amounts or GPS on `/office/checks/:id`. A worker can't read or overwrite another worker's record (`forbidden`). CSV exports exclude evidence. Public pages read only `public_*` views and `work_item` coordinates, never `field_entry` GPS. Audit summaries contain staff names only, never supporter names, so erasure doesn't require editing history.
- **Consent withdrawal and publishing**: withdraw a consent and the story disappears from `/our-work/:pillar` on the next request; withdraw a photo and it disappears from galleries and stories. Publishing is refused when consent is missing, withdrawn or doesn't cover the story, name or photo. Run a concurrent withdraw-and-publish (two sessions) to confirm the lock.
- **Retry-safe offline sync**: send the same record twice (same revision) → `duplicate`, one row. Send two creates in parallel → one row. Edit on the phone after an office correction → `conflict`, one conflict row even after retries. Upload the same photo twice → one row and one object. Turn "Next photo upload fails" on, then off → the photo arrives once.
- **Existing records**: the inspection output shows what each preflight will check. Rehearse on a copy of AWS, compare row counts before and after (no rows lost), and spot-check that `contact.created_at` matches the first inquiry.

---

## 8. Open questions for SR&C and the team

Resolved on 2 December: children's photos are allowed (all have consent), and staff log withdrawal requests.

1. **Do phone records count in public totals?** Not decided; some current figures are real and come from SR&C's slides. Until SR&C decides, `approved_result` counts only figures typed into program reports, so phone records can't double-count work already in the slide totals. If SR&C wants them counted later, add rows to the view, for example one station per accepted `water_station` record whose stage is "Finished and working", with its `peopleServed`. Agree first on which period the slides cover, so the same stations aren't counted twice. School-fee payments shouldn't feed "children kept in school", because payments aren't unique students (README).
2. **Newsletter.** The proposal treats a tick on any form as opted in, and unsubscribing as a staff edit. Is that SR&C's intent?
3. **`organization_type`** is set to the inquiry type (`donor`, `university` …), so one organization can appear twice under different types. Should it describe the organization instead?
4. **Retention.** How long should evidence photos, emails and audit history be kept? This affects storage and the erasure process.
5. **Application rubric.** Scoring, approval and milestone payments need criteria before tables are designed.
6. **`shows_people`** defaults to true for every imported photo. Someone should confirm each one.
