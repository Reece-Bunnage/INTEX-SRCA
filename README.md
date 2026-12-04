# SRCA website

Public website and staff office for **Solomon Rise & Care Association (SRCA)**, a nonprofit supporting communities in the Solomon Islands through education, basic human needs (clean water and shelter) and job creation.

Stack: **PostgreSQL · Express · Node** with EJS templates, Bootstrap 5 and plain CSS design tokens. The visual style is **Design 1, "Island journal"** (forest green, cream and terracotta), chosen in the Figma evaluation.

## Deployed site

See the [project handoff](docs/handoff.md) for the pending SRCA domain and email delivery setup, ownership responsibilities, estimated recurring costs, and completion checks.

Administrators have a read-only **Audit log** at `/office/audit`, with staff, action, record-type, and UTC date filters. Messages CSV issuance records the actor, filters, count, and included record IDs; private search text is withheld. Apply [migration 014](sql/migrations/014_admin_audit.sql) as schema owner before deploying this feature. See the [short threat model](docs/threat-model.md) for protections, the optional MFA decision, and remaining security risks.

**University projects** at `/office/university` is available only to admins. Admins can save a team's name, university, six rubric scores and notes, then reopen and update the review. Totals are calculated from the scores. Each save records the admin, time and review version in the audit log; conflicting edits require reopening the latest version. Apply [migration 015](sql/migrations/015_university_reviews.sql) as schema owner before deploying this feature. The emailed PDF pitches remain in the email inbox.

The current course-hosted site is at **https://srca-5.4-01.is404.net**.
This is an `is404.net` course subdomain, not an SRCA-owned domain. Keep both
the application CNAME and the ACM validation CNAME in the course DNS portal;
the validation record is needed for certificate renewal. The separate
Elastic Beanstalk environment is `srca-site-env` in `us-east-1`.

Changes pushed or merged to `main` automatically run tests against an isolated
PostgreSQL service and, when those tests pass, deploy to Beanstalk. This flow
was verified end to end on December 2, 2026:
[successful deployment](https://github.com/Reece-Bunnage/INTEX-SRCA/actions/runs/47001934419/attempts/19).
Changes on other branches must be merged into `main` to reach the live site.
Local edits must be committed and pushed first. Check the
[deployment workflow](https://github.com/Reece-Bunnage/INTEX-SRCA/actions/workflows/beanstalk.yml)
for progress; the live site updates after deployment completes.

Beanstalk connects to Aurora using the limited `srca_app` account; both its
username and password are supplied from AWS Secrets Manager. The local tunnel and local
`.env` paths are not used by the cloud environment. `/health` checks the web
process only; the load balancer redirects HTTP to HTTPS. The workflow does not
run SQL migrations. See [deployment notes](docs/beanstalk-deployment.md) for
configuration and operational details.

The [VPC CloudFormation guide](docs/vpc-cloudformation.md) explains how to
re-create the foundational network in another AWS account.

The legacy withdrawal-request examples remain demos. Website photo details,
consent edits, removals and restores are stored in PostgreSQL and audited.
Apply [migration 016](sql/migrations/016_site_photo_permissions.sql) before
deploying this feature. Removing a photo hides it from public pages and
blocks its public JPEG URLs; staff retain authenticated previews. Existing
downloads or previously cached copies cannot be recalled. The running
Beanstalk environment and load balancer can incur AWS charges.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000, restarts when files change
npm test         # every test, against a local test database (see below)
npm run photos   # resize photos in photos/originals/ into public/img/photos/
npm start        # production-style start
npm run staff:create -- --name "Grace T." --email grace@example.org --role admin
npm run stories:import   # copy the public stories into the database (once)
```

Requires Node 20 or newer and the PostgreSQL settings in `.env` (`DB_HOST`,
`DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_SSL_CA_FILE`,
`DB_SSL_SERVERNAME`, or one `DATABASE_URL`). Set `PORT` to change the port.

### Sign in with Google (optional)

Staff can also sign in with Google when `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are set; without them the button is hidden. Google
never creates an account: the verified Google email must match an active
staff account. Password sign-in keeps working for everyone.

In Google Cloud (APIs & Services), create an OAuth client of type *Web
application* with these authorized redirect URIs:

- `http://localhost:3000/staff/sign-in/google/callback` (local)
- `https://srca-5.4-01.is404.net/staff/sign-in/google/callback` (live)

On Beanstalk, also set `GOOGLE_REDIRECT_URI` to the live URI above, and keep
the client secret in AWS Secrets Manager like the database password. While
the consent screen is in *Testing*, only the test users listed there can
sign in with Google.

### Donor updates

**Donor updates** in the office turns a period's field reports and stories
into a draft update for donors or a newsletter. Staff pick a period; the code
(no AI) calculates figures from field entries staff **accepted** for that
period: students and schools supported and amounts paid, water stations and
people served (each household counted once, at its latest report), home visits
and the needs followed up, and businesses' latest headcount and sales. Stories
published in the period are added with a link to the public site.

The draft's text refers to figures as `{{key}}`, so staff can reword it while
every number stays linked to the reports it came from: in the preview each
number opens a list of its source reports (`donor_update_source`), which warns
if a report is no longer accepted. Numbers typed by hand are flagged as not
linked. Only totals reach the text, never names, notes or receipts. A plain
text version is ready to copy into an email or newsletter. Needs
`sql/migrations/012_donor_updates.sql`.

**Improve the wording with AI** (optional, needs `GEMINI_API_KEY`): Google
Gemini rewrites the draft more warmly. It is sent only the totals with their
`{{key}}` markers, the period and the published story excerpts, never names or
reports. Its text is checked before staff see it, and again when it is saved:
only known markers, every story kept, and no numbers of its own, in digits
(headings included) or words such as "dozens". Anything else is rejected and
the current text stays. Staff see the suggestion beside their text and choose
**Use this wording** or keep theirs; using it is recorded in the history with
the model name.

### Inquiry triage (Google Gemini)

Each new inquiry is triaged in the background after it is saved, so the
public form never waits. Google Gemini suggests the type of person, the
pillars it fits, its likely value (high, medium or low, with a reason) and
whether it is spam. A fixed rule suggests an owner: whoever already looks
after that contact, then whoever has looked after the most inquiries of that
type, then whoever has the fewest open ones.

Nothing is applied automatically. On the message page in **Messages**, staff
accept or change each suggestion; accepting an owner assigns them, and
confirming spam closes the message. Every decision is logged per field in
`inquiry_triage_review`, and **Triage accuracy** (`/office/triage`) shows how
often each suggestion was kept and the latest overrides. Older messages are
triaged only when staff press **Run triage**.

Only the message and form answers are sent, with the organization, country
and email domain: never the name, full email address or phone. Answers must
come from fixed lists and are checked before they are stored; text in the
message is treated as data, not instructions. Settings: `GEMINI_API_KEY`
(Secrets Manager `srca/gemini`, key `api_key`, on Beanstalk), `GEMINI_MODEL`
(default `gemini-3.5-flash-lite`) and `GEMINI_FALLBACK_MODEL` (default
`gemini-flash-lite-latest`, used once when the main model is busy). Without a
key, triage is off. Needs `sql/migrations/011_inquiry_triage.sql`.

### Two-step sign-in (MFA)

An administrator turns two-step sign-in on for a staff member under **Staff
accounts**. At their next sign-in (password or Google) they scan a QR code
with any authenticator app (Google or Microsoft Authenticator, Authy,
1Password, Apple Passwords and others), or type the setup key shown under it,
and enter the first code. After that, every sign-in needs a code from the
app. **Reset (lost phone)** makes them set the app up again; turning it off
removes the secret. Accounts without it, such as the grading and test
accounts, sign in with just a password.

Codes are standard TOTP (RFC 6238); each works once, and five wrong codes lock
the account for 15 minutes. Secrets are stored in `staff_mfa` encrypted with
`MFA_ENCRYPTION_KEY` (base64, 32 bytes). Local runs and Beanstalk share the
AWS database, so they must use the same key: it is in Secrets Manager as
`srca/mfa` (key `encryption_key`). Needs `sql/migrations/009_staff_mfa.sql`.

## Database

The site uses the AWS Aurora PostgreSQL database `srca_db`, connecting as
`srca_app`. [docs/database/current-live-schema.md](docs/database/current-live-schema.md)
is a snapshot of its tables and of what `srca_app` may do.

**In PostgreSQL:**

| Area | Tables | Code |
| --- | --- | --- |
| Public inquiry form | `contact`, `organization`, `inquiry`, `inquiry_pillar`, `inquiry_support` | `data/inquiries.js` |
| Staff accounts and sign-in | `staff_user`, `staff_role`, `staff_work_assignment`, `staff_session`, `staff_mfa` (migration 009) | `data/staff.js`, `data/mfa.js`, `lib/staff-session.js` |
| Forms inbox and contacts | the inquiry tables plus `inquiry_note`, `inquiry_journey_event` | `data/supporters.js` |
| Office history lines | `audit_event` | `data/audit.js` |
| Donor updates (migration 012) | `donor_update`, `donor_update_source` | `data/donor-updates.js` |
| Inquiry triage (migration 011) | `inquiry_triage`, `inquiry_triage_review` | `data/triage.js`, `lib/gemini.js` |
| Website drafts and publishing (migration 013) | `site_page_revision`, `site_page_publication`, `site_page_publication_event` | `data/site-pages.js` |
| Stories and consent | `story`, `story_revision`, `consent_record` | `data/stories.js` |
| Mobile records and private photos (migration 008) | `field_entry`, `entry_media` | `data/work-records.js` |

**Still in server memory** (lost on restart): withdrawal requests, site
photo withdrawals and university project
applications (`data/office-demo.js`, `data/university-projects.js`). Mobile
work records and photos use PostgreSQL and start empty.

**Migrations** are plain SQL in `sql/migrations/`, run in order by the schema
owner. **Apply `008_field_work_storage.sql` before deploying the mobile storage
changes**; deployment does not run migrations automatically.
`007_office_on_database.sql` moves the office onto the database: it seeds
the four staff roles, adds the columns and two small tables the office needs,
and grants `srca_app` the access it uses. It only adds things, runs in one
transaction and is safe to run twice. After it runs:

1. `npm run staff:create -- --name "..." --email ... --role admin` adds the first
   administrator (the password is typed at a hidden prompt). Administrators add
   everyone else under **Staff accounts** in the office.
2. `npm run stories:import` copies the public success stories from
   `data/content.js` into the database, so the Our Work pages keep showing them.

University Projects asks teams to email their pitch. Migration 018 drops the
unused `university_application` table (from migration 003) along with four
other tables the app never used: `work_item`, `business_profile`,
`metric_type` and `entry_metric`.

**Figures in page text.** Stories and website-editor copy quote results as
`{{children-in-school}}`, `{{wash-stations}}`, `{{people-served}}` or
`{{local-employees}}`; the site fills in the same calculated figure the
results cards show (`fillFigures` in `data/impact.js`), so text can't fall out
of date. Migration `019_story_live_figures.sql` switches the three published
stories that typed those numbers to the placeholders, as new story versions.
**Deploy the code first**, then apply 019: older code prints the placeholders
as written.

All migrations through `012_donor_updates.sql` have been applied to AWS
(checked December 3, 2026). Deployment never runs them; run each new one on
AWS before deploying code that needs it.

Migration `013_site_management.sql` was reported applied by the operator on
December 3, 2026; the matching site-management application changes are ready
for deployment.

### Recreating the database

`sql/test/base-schema.sql` is the AWS database as it was before migration 001:
its tables, the grants `srca_app` already had, and the lookup rows already
there. That file plus every migration, in order, rebuilds the AWS schema. On
December 3, 2026 a rebuild matched AWS exactly in tables, columns, constraints,
indexes, `srca_app` grants and lookup rows. Only table owners and identity
numbers differ. On a new, empty database, as an administrator:

```bash
psql -c "CREATE ROLE srca_app LOGIN PASSWORD '...'"   # once per server
psql -d srca_db -f sql/test/base-schema.sql
for f in sql/migrations/*.sql; do psql -d srca_db -v ON_ERROR_STOP=1 -f "$f"; done
npm run staff:create -- --name "..." --email ... --role admin
npm run stories:import
```

This rebuilds the structure and lookup data only. Inquiries, staff, stories
and other records come from a backup (Aurora snapshots).

### Running the tests

Tests need a local PostgreSQL database whose name ends in `_test`; they rebuild
it from `sql/test/base-schema.sql` (the AWS schema before migration 001) plus
every migration, then connect as `srca_app`, so a missing grant fails a test.
Fictional test data is in `test/fixtures/office.js`. Tests never connect to AWS.

```bash
createdb srca_test   # once, as a PostgreSQL superuser
# then in .env, or in your shell:
TEST_DATABASE_URL=postgres://postgres:<password>@127.0.0.1:5432/srca_test
npm test
```

## Site map

The public site follows the INTEX brief. Navigation is grouped the way the home page is:

| Group | Page | Path | What it covers |
| --- | --- | --- | --- |
| | Home | `/` | Leading photo and mission → **interactive impact map** with headline results → About SRCA group → Get Involved & Accountability group |
| **About SRCA** | About Us | `/about` | History (founded 2025 by Corey and Janis), mission and values, board and leadership, legal status, partners |
| | Our Work | `/our-work`, `/our-work/:pillar` | One page per pillar: goals, projects, photos, success stories, results |
| | Our Work › Our businesses | `/our-work#our-businesses` | One profile per SRCA business: what it does, people employed, start date, progress toward self-sustaining |
| | Impact Map | `/impact` | Map of projects and businesses with filters, details of each, and a list view |
| **Get Involved** | Get Involved | `/get-involved` | Current inquiry form; old donor/business URLs redirect here with prefilled choices. University inquiries remain at `/get-involved/universities`. |
| | University Projects | `/university-projects` | Anyone, Anywhere challenge; teams submit their pitch by email |
| | Accountability | `/accountability` | Where the money goes, annual reports, governance documents, how results are checked |
| | Contact Us | `/contact` | Contact details and ways to reach SR&C |
| | Privacy Policy | `/privacy` | Draft policy for SRCA review |

**The inquiry form** (`views/partials/inquiry-form.ejs`) is used on Get Involved and the university path. Its fields follow the brief: inquiry type (who's asking), name, email, phone (optional), organization and role, country, pillars of interest, type of support, giving range (donors and funders), university and program (universities), message, newsletter opt-in, consent, and the source page. Each path fills in the inquiry type. Validation is server-side in `lib/validation.js`. **No payment details are ever collected.**

**Results are calculated, not typed.** Headline results (977 children kept in school, 105 WASH stations, 110 local employees), business numbers and map places come from `data/impact.js`, which totals SR&C's *approved program reports* (SR&C program data, November 2026) and reports an as-of month. When the field app and PostgreSQL exist, `approvedEntries` becomes a database query, field-app entries add to the totals, and nothing else changes. Places use real coordinates for approximate areas (most program sites aren't recorded yet, so they sit at SR&C's Honiara base); the illustrated fallback spreads overlapping markers for readability, while the real map groups nearby locations without moving their coordinates.

**Photos: recorded consent, and guardian consent for children.** `data/photos.js` is the photo register. A photo shows only while its consent status is `approved`, and a photo marked `includesChildren` shows only when its consent record has `guardianConsent: true` (SR&C confirmed the Box-folder photos of children on 2026-12-01). Children are never named. Photos without that consent belong in `photos/withheld/` (git-ignored), and raw uploads such as iPhone HEIC files in `photos/uploads/` (git-ignored). Each place that takes a photo is a named **slot**; an empty slot shows a "Photo to be added" placeholder describing what fits. Originals live in `photos/originals/` (not served); `npm run photos` makes compressed web copies with metadata stripped, keeping pages under the brief's 1 MB first-load budget (home is about 260 KB).

## Staff prototype

The office uses the selected **Warm Professional** direction: the main site's fish logo and forest/cream/sage/terracotta tokens, a full-height pale sidebar with the serif brand, a slim breadcrumb header, compact task summaries and responsive inquiry tables. Dashboard tasks appear directly below the priority cards, with activity alongside and secondary counts below. Inquiry categories use compact chips; less common filters expand under **More filters**. Office controls use a 44px minimum; the field workspace retains its larger phone controls. Staff pages keep system body fonts and make no web-font requests.

### Office design options

Run `npm start` and open [Office design studio](http://localhost:3000/admin-designs.html) to compare three independent visual prototypes: **A — Warm professional**, **B — Compact operational**, and **C — Community-focused**. Each offers dashboard and inquiry views, fictional record details, search/status/queue filters, and a phone preview. The design switcher preserves the current view so you can compare the same task. Direct links use `?style=warm`, `?style=minimal`, or `?style=community`. These previews do not modify office records or save data; report, story and consent pages are layout samples.

Run `npm start`, then open [staff sign-in](http://localhost:3000/staff/sign-in) and
sign in with a staff account from the database. Passwords are checked against
scrypt hashes; a session is a random token in an HttpOnly cookie, stored only as
a SHA-256 hash in `staff_session`. Sessions end after 12 hours, after 2 hours
idle, at sign-out, or when an administrator deactivates the account or sets a
new password. Five wrong passwords lock an email for 15 minutes (kept in
memory). Every office and field-work route checks the user's role on the
server. Two-factor sign-in is not built yet.

| Role | Can |
| --- | --- |
| Field worker | Add work records from a phone at `/work`, for the kinds of work they're assigned |
| Staff viewer | Read the office, without private record evidence |
| Staff editor | Check reports, manage contacts, stories and consent at `/office` |
| Administrator | Everything editors can, plus staff accounts and CSV exports |

The mobile app uses real staff accounts and PostgreSQL work records. Demo controls and fictional form suggestions have been removed. Suggestions come only from the signed-in worker?s saved records.

Publishing a story puts its published version on its Our Work page, and the page checks the linked consent on every visit, so withdrawing consent takes the story down at once. The site never sends email: on a message's page, **Email … in Gmail** and **Use your email app** open a reply that's already written for that person (`data/email-templates.js`) and signed by the staff member, who checks it, sends it, then presses **I replied**. Handled withdrawal requests on Photo permission have the same buttons. Unconfirmed support contact details remain placeholders.

Field records, office reviews, conflicts, and private JPEG evidence are saved in PostgreSQL after migration `008_field_work_storage.sql`. Phone drafts and photos still use IndexedDB and wait for a connection. The installable `/work` app opens offline after an online visit and sends while it is open. Old sync URLs remain compatible with installed apps; records previously acknowledged by the temporary server are resent from the phone if missing from PostgreSQL. Photos are served only to staff with evidence permission. See [docs/field-app.md](docs/field-app.md) for setup and testing.

Existing `TODO:` markers identify the future integration work. Find the full list with:

```bash
rg -n 'TODO:' routes lib data views public/js
```

- Real staff authentication, MFA enrollment/verification, secure sessions and server-enforced permissions.
- Persistent staff accounts, access changes, contacts, inquiries, notes, filtering and audit logs.
- Worker-specific phone storage, record validation, backend sync, private evidence storage and review notifications.
- Persistent story drafts, version history and consent; public publishing and immediate consent/photo withdrawal enforcement.
- Email acknowledgments, staff notifications and actual delivery status.
- Database-backed CSV exports with audit records; confirmed support contact details.
- Sending while the app is closed (Background Sync, where phones support it). Offline page loading is done.

The staff performance budget is **under 100 KiB gzip of HTML, CSS and JavaScript on first load**, including shared work-app modules, with system fonts. `npm test` checks representative staff pages against that budget; photo payloads are separate. On Windows PowerShell, use `npm.cmd test` if script execution policy blocks `npm.ps1`.

The office **Contacts & inquiries** workspace starts at `/office/contacts`.
The contacts table has one row per contact, inquiry totals, owners, follow-ups,
last activity, search and type/stage filters. Saved views show all contacts,
your contacts, follow-ups due, active relationships and completed support.
Open a contact to see their details, all associated inquiries, a combined
activity timeline and a next-step panel. Choose an inquiry to switch its tracker;
each inquiry progresses independently. Notes are shared across the contact's
history and shown once, with their associated inquiry. Viewers cannot update
records or see demo email entries in this new timeline.

The tracker uses **Received → Responded → In discussion → Agreed → Completed**,
with a separate **Closed** outcome. Financial support completes as **Donation
received**, equipment as **Equipment received**, university work as
**Collaboration completed**, skills/volunteering as **Support delivered**, and
other inquiries as **Inquiry resolved**. Completion, closing and backward moves
require a staff note. Stage dates are recorded when changed; existing inquiry
statuses supply the initial stage without inventing milestone dates. An existing
`Partner/Donor` status means **Agreed**, never confirmed payment. Stale next-step
forms return 409 instead of overwriting another staff member's changes.
Recording completion is manual bookkeeping: it does not process payments or
send emails. Completed/closed inquiries leave active follow-up queues. Stages
are saved on the inquiry (`journey_stage`, `journey_version`) and each change in
`inquiry_journey_event`.

The **Inquiries** tab (`/office/forms`) retains the category inbox for donors,
funders, universities, businesses, volunteers, general inquiries and staff-added
contacts. Contact-name links open the new record; **Open inquiry** retains the
full individual message view. Existing `/office/supporters` links still work,
and admins can export all inquiries as CSV.

**Project applications** (`/office/forms/applications`) is a separate, read-only inbox for submissions from the existing University Project Board. Staff can search teams, filter by project and read applications. Scoring, approval, milestone funding and progress reports remain integration TODOs. Applications are held in the existing temporary public-project store until server restart; the office demo reset does not clear that separate store.

Validation: the automated test suite passes against a local PostgreSQL 17 database built from the AWS schema and migrations, covering the public site, sign-in and sessions, staff workspaces, field app install and photo upload, CMS, CRM, stories, consent and map. The field app's offline behaviour was also checked end to end in headless Chrome (see [docs/field-app.md](docs/field-app.md)). Map failure tests use DOM/Leaflet doubles to exercise offline mode, library errors, tile errors, timeouts, retries and manual fallback; they do not verify browser layout. The real-browser walkthrough is still pending because the browser access host was unavailable.

## Website editor

Sign in as an editor or administrator and open **Website** at `/office/website`.
Edit Home's hero copy/button/photo, About Us, Accountability and all three pillar
pages, including browser titles and search descriptions. About, Accountability
and pillar pages support section copy editing, moving sections up/down,
removing sections and re-adding original sections. Add multiple **Text and photo**
sections with paragraphs and an approved photo. Section actions save the whole
form as a new draft, including other edits. The controls work without JavaScript.
Save a draft, preview it in
the actual public template, browse earlier revisions, or restore one as a new
draft. Viewers can inspect and preview but cannot save or restore. Stale saves
return a conflict instead of overwriting another editor's work.

Every saved draft is a row in `site_page_revision` (existing content is saved
as version 1 the first time it is opened). Editors and administrators can
publish an exact saved version; public pages read that published revision.
Further edits and restores stay private until published separately. Publication
history records the actor and version. Stale publication forms are rejected.
Existing public content stays unchanged until a replacement is published.
The repository is `data/site-pages.js`, the editor routes are
`routes/site-editor.js`, and public/preview rendering share the page data
builders in `routes/pages.js`. Preview responses use `no-store` and `noindex`.
Approved section schemas and baseline copy live in `data/site-sections.js`;
`lib/site-section-model.js` validates composition and actions. Each page has up
to 18 sections. Original sections can appear once each; text/photo sections
have unique IDs. Template paths are fixed by the server. Existing layouts live
in `views/partials/cms/`, shared by public pages and draft previews. Results,
financial figures, galleries and stories still resolve from source records;
editing explanatory copy does not change those records. Pillar goals and
program descriptions can be edited for that page's draft.
Photo choices come from the approved register and approval is rechecked while
rendering; office-demo withdrawal integration is still pending, as on the
existing public photo paths. Production use still requires CSRF protection and
consent withdrawal enforcement for photos.

**Business profiles** and **Results reports** are available from Website.
Businesses have descriptions, approximate map locations, approved photos and
sourced progress figures. Results reports contain complete monthly snapshots;
the newest published month replaces public totals without summing periods or
including phone records. Apply `sql/migrations/013_site_management.sql` before
deploying this feature. See [the staff workflow and deployment notes](docs/site-management.md).

Remaining page types, shared site settings, Home section composition, arbitrary
page creation, uploads and live preview are not implemented yet.

## Interactive map

Home and `/impact` use Leaflet 1.9.4, served locally from the npm dependency, with standard OpenStreetMap tiles. No map API key, paid account, billing integration or database change is required. Map data remains in `data/impact.js`; only public approximate-area coordinates are sent to the page. Unconfirmed sites are represented near Honiara, not exact beneficiary locations.

The map loads when it approaches the viewport. With browser data saving enabled, imagery is opt-in. Projects and businesses keep SR&C's marker styles; nearby places are grouped into a menu. Filters and the details panel work in both map modes. Mouse-wheel zoom is disabled so scrolling the home page stays predictable; use the zoom controls instead.

The illustrated map is rendered first and remains usable while the real map loads. Failed tiles, unavailable library files, loading timeouts or a lost connection restore the illustration with a retry control. Visitors can also choose **Use illustrated map**. This fallback does not cache the whole website for offline page loading.

OpenStreetMap's public tile service is best-effort, with no uptime guarantee. Keep visible attribution and follow its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/), including ordinary browser caching and no bulk downloads or tile prefetching. Requests go directly from the visitor's browser to `tile.openstreetmap.org`; the map sends no staff records or uploaded evidence. Security headers allow that image host and send only the site origin as the cross-origin referrer. For a high-traffic production site, reassess the tile provider's capacity and terms; unlimited free availability is not promised.

## Project structure

```
index.js                   Starts the server
app.js                     Express setup: security headers, static files, view defaults, 404/500
routes/pages.js            Home, About SRCA pages, Accountability, Privacy
routes/inquiries.js        Get Involved, the three paths, Contact (one inquiry form)
routes/university-projects.js  The Anyone, Anywhere challenge
routes/staff-auth.js       Staff sign-in and sign-out
routes/office.js, crm.js, site-editor.js, work.js  The office and the field app
lib/validation.js          Form validation and the shape of each stored record
lib/staff-session.js       Staff sessions and role checks
db/knex.js                 The PostgreSQL connection
data/content.js            Site copy, grouped navigation, pillars, form options
data/impact.js             Projects, businesses, DEMO approved entries, calculated results
data/photos.js             Photo register with consent status
data/university-projects.js  DEMO open problems; applications (in memory for now)
data/inquiries.js          Saves public inquiries to PostgreSQL
data/staff.js, supporters.js, stories.js, site-pages.js, audit.js  Office data in PostgreSQL
data/work-records.js       PostgreSQL field records, private evidence and review
data/office-demo.js        Emails and withdrawal previews still kept in memory
sql/migrations/            Database changes, run in order by the schema owner
views/pages/               One EJS template per page
views/partials/            Header, footer, inquiry form, impact map, place card, shared sections
public/css/tokens.css      Design tokens (colors, fonts, radius), mapped onto Bootstrap variables
public/css/site.css        Component styles
public/js/                 Progressive enhancements: impact map, inquiry form (site works without JS)
public/img/                Illustrations, favicon, and photos/ (generated web copies)
photos/originals/          Full-size original photos (not served publicly)
scripts/optimize-photos.js Resize and compress photos for the web
scripts/create-staff.js    Add a staff account (the first administrator)
scripts/import-stories.js  Copy the public stories into the database
test/                      node:test suite; helpers/db.js builds the test database
```

## Conventions

- **Change the look in `tokens.css`** first. Bootstrap components pick up the tokens through `--bs-*` variables.
- **Demo content is labeled.** Anything fictional shows a "Demo data" tag: results, business profiles, stories, project-board problems and the spending breakdown. Numbers are described accurately (fee payments are not unique students; employees are a snapshot, not a running total).
- **Placeholders are explicit.** Unconfirmed contact details, milestones, leadership, legal registration, partners, mission wording and values show as "Awaiting SRCA confirmation" or "Proposed" rather than invented content.
- **Privacy on public pages.** Photos of children only with a parent or guardian's consent, and no children's names, beneficiary addresses, receipts or personal contact details. Photos only with recorded consent. Map markers show approximate areas only.
- **Accessibility.** Visible labels, an error summary that receives focus, statuses never shown by color alone, keyboard-friendly menu, skip link, focus outlines.

## Next steps

1. **PostgreSQL, the rest.** Withdrawal requests, the photo register, projects, businesses and approved results still need integration. The proposal in `docs/database/README.md` covers them.
2. **Admin site:** inquiry CRM, field-entry review, project-application scoring against a rubric, milestone funding and progress reports, and draft/publish content editing.
3. **Mobile field-officer app** (offline save → sync → review) feeding the approved entries.
4. Confirmed details from SRCA: contacts, leadership, legal registration, partners, financial statements, real business profiles and project photos.
