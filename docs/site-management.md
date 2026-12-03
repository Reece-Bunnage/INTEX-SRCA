# Managing the public website

Open **Office → Website** to edit the home, about, accountability and three
program pages, or to manage business profiles and results reports. Stories
continue to use **Office → Stories** and their existing consent and publishing
workflow. These forms use the current public templates and preserve the design.

## Save, preview and publish

1. Edit the content and choose **Save draft**. Saving does not change the public website.
2. Choose **Preview saved draft**. Previews require staff sign-in and are excluded from search indexing.
3. An editor or administrator chooses **Publish saved version** to make that exact saved version public.

Viewers can read content and previews. Field workers cannot access website
management. Editors and administrators can edit and publish, using the existing
`content.view`, `content.edit` and `content.publish` permissions.

Each save records a new immutable version with its author, time and optional
change note. Under **More options**, preview an older version or restore it as a
new draft, then publish separately. Publication history records who published
or withdrew each version. Stale saves and stale publication forms return a
conflict without overwriting newer work; copy unsaved edits before reloading.

Existing content stays public until someone publishes a replacement. For a
page, **Use original page content** returns to the built-in content. For a
business, **Take off website** removes its public card and map marker while
keeping its drafts and history.

## Business profiles

Add a profile with a permanent identifier such as `community-bakery`. Edit its
name, description, public location, approximate map coordinates, opening
status, approved photo and progress figures. Identifiers cannot change after
creation. Draft profiles stay private until published.

Progress figures require a reporting date and a source safe to show publicly.
Dates cannot be in the future; counts are whole numbers and costs covered must
be between 0 and 100 percent. Business employee figures do not automatically
change the organization's headline totals. Photo choices use the existing
approved website-photo register; this feature does not add a photo-upload flow.

## Program results

Create a report for a month, enter **complete totals as of that month**, and
provide a public source/reference. The newest published month supplies the
home page, impact map and program-page results. Reports are complete snapshots:
months are never summed, and phone records are never added automatically.
Publishing an older month keeps the newer published month in use.

New reports and changes to existing reports stay private until published.
Withdrawing a report falls back to the next newest published month. The last
published report cannot be withdrawn until another report is published.

## Deployment

The operator reported migration 013 applied on December 3, 2026. The matching
application changes have not yet been deployed as part of this work.

Apply `sql/migrations/013_site_management.sql` as the schema owner **before**
deploying this application version. It adds publication pointers and append-only
publication events to the existing `site_page_revision` history. It does not
publish existing drafts or replace the current public content. Business and
results revisions use `business:<identifier>` and `results:<YYYY-MM>` keys in
that same history table. The migration can be run again safely.

Integration coverage lives in `test/site-management.test.js` alongside the
existing page-editor, story, permission and public-route tests. Tests rebuild
only the configured disposable local database ending in `_test`.
