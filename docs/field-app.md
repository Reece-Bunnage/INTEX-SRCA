# Field work app

The mobile app is `/work`, an installable Express/EJS web app with JavaScript
modules in `public/js/work/`. Staff sign in with their database accounts. The
app saves drafts and compressed photos to IndexedDB first, then syncs them
while it is open and connected.

## Database setup and rollout

Apply migrations 001?007 first, then run
[`008_field_work_storage.sql`](../sql/migrations/008_field_work_storage.sql)
as the schema owner **before deploying this version**. The Beanstalk workflow
does not run SQL migrations. This migration has been tested against an
isolated local PostgreSQL 17 database; it has not been applied to production
by this code change.

```powershell
psql <schema-owner-connection> -v ON_ERROR_STOP=1 -f sql/migrations/008_field_work_storage.sql
```

The migration retains existing entries, adds sync metadata to `field_entry`
and private evidence storage to `entry_media`, and grants the limited
`srca_app` role the needed access. It can be run again safely. Phone entries
can be submitted before the office links a `work_item`, so that FK is now
nullable. Existing linked entries retain their links. (Migration 018 later
dropped `work_item` and `field_entry.work_item_id`: no entry was ever linked.) Legacy entries without
a phone UUID are not treated as mobile records or included in phone lists.

Records, review decisions, corrections, conflicts, and audit entries persist
across application restarts. Photos are stored as bounded JPEG bytes in
PostgreSQL (up to 1.2 MB each, at most three per record), rather than in server
memory or on a Beanstalk instance disk. Include these tables in database
backups. An S3 evidence store can be introduced later without changing phone
record IDs or the authenticated evidence URLs.

## Sync and review

- `/work/api/records` reads only the signed-in worker's records and accepts
  assigned record types. The server checks UUIDs, dates, locations, details,
  amounts, and photo manifests.
- `/work/api/records/:id/photos/:photoId` accepts a bounded JPEG only for the
  worker's own record and an expected photo ID.
- The old `/work/demo-api/...` addresses remain aliases to the same database
  implementation so existing installed apps can finish sending queued work.
- UUIDs and database transactions make concurrent retries safe. Ownership is
  checked before an existing record is returned or changed. Conflicting
  revisions preserve both copies for office review; repeated conflict requests
  preserve one conflict. Accepted records cannot be overwritten silently.
- Office review, corrections, conflict resolution, dashboard counts, and CSV
  exports use the same repository, `data/work-records.js`. Acceptance waits for
  all expected photos and resolution of open conflicts.
- `/office/evidence/:photoId` requires `records.evidence`, sends
  `Cache-Control: private, no-store`, and never exposes evidence publicly.
  Viewers do not receive private details, precise locations, or photo URLs.

Demo controls and fictional suggestions have been removed. School, student,
community, and business suggestions come from the worker's own saved records;
new names can be typed. No fictional records are seeded in the application.
Fictional examples are confined to test fixtures.

## Installed phones and offline use

The service worker is scoped to `/work`. Pages use a network-first strategy;
assets use a versioned cache. This update changes the asset cache version and
does not clear IndexedDB. Demo offline/failure settings no longer affect sync.

When the new app receives a database-backed record list, a locally saved
record previously acknowledged by the old temporary server is queued again
if absent from the database, including its locally retained photo bytes.
Drafts remain drafts. Copies resolved by the office replace the phone's
displayed copy; discarded photos are not uploaded.

Visit online once after deployment to receive the new app. Real phones need
HTTPS for installation, camera/location APIs, and reliable offline behavior.
Sending occurs while the app is open. Storage can still be lost when the user
clears browser data or loses the phone; only synced copies are in the database.
Phone storage is not encrypted by this app. No background sending or MFA has
been added.

## Validation

Run `npm test` with `TEST_DATABASE_URL` pointing to an isolated local database
whose name ends in `_test`. The helper rebuilds that database and connects as
`srca_app`, exercising the migration's actual grants. It never uses AWS data.

Tests cover real sign-in, ownership, concurrent retries, durable records and
photo bytes, evidence authorization, removed evidence, invalid input, review,
version conflicts, and unchanged CRM/CMS/public-site behavior. Sync module
tests cover recovery from the old server, photo ID deduplication, office
conflict resolution, and offline drafts. A walkthrough on a real field
worker's phone remains to be done.
