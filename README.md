# SRCA website

Public website for **Solomon Rise & Care Association (SRCA)**, a nonprofit supporting communities in the Solomon Islands through education, basic human needs (clean water and shelter) and job creation.

Stack: **PostgreSQL · Express · Node** with EJS templates, Bootstrap 5 and plain CSS design tokens. The visual style is **Design 1, "Island journal"** (forest green, cream and terracotta), chosen in the Figma evaluation.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000, restarts when files change
npm test         # route, form and data tests (node:test, no extra deps)
npm run photos   # resize photos in photos/originals/ into public/img/photos/
npm start        # production-style start
```

Requires Node 20 or newer. Set `PORT` to change the port.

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
| | University Projects | `/university-projects`, `/university-projects/:slug` | Open problems, how it works, milestone funding, team application form |
| | Accountability | `/accountability` | Where the money goes, annual reports, governance documents, how results are checked |
| | Contact Us | `/contact` | Named contact (placeholder until confirmed) and the inquiry form |
| | Privacy Policy | `/privacy` | Draft policy for SRCA review |

**The inquiry form** (`views/partials/inquiry-form.ejs`) is shared by Get Involved, the three paths and Contact. Its fields follow the brief: inquiry type (who's asking), name, email, phone (optional), organization and role, country, pillars of interest, type of support, giving range (donors and funders), university and program (universities), message, newsletter opt-in, consent, and the source page. Each path fills in the inquiry type. Validation is server-side in `lib/validation.js`. **No payment details are ever collected.**

**Results are calculated, not typed.** Headline results (977 children kept in school, 105 WASH stations, 110 local employees), business numbers and map places come from `data/impact.js`, which totals SR&C's *approved program reports* (SR&C program data, November 2026) and reports an as-of month. When the field app and PostgreSQL exist, `approvedEntries` becomes a database query, field-app entries add to the totals, and nothing else changes. Places use real coordinates for approximate areas (most program sites aren't recorded yet, so they sit at SR&C's Honiara base); the illustrated fallback spreads overlapping markers for readability, while the real map groups nearby locations without moving their coordinates.

**Photos: recorded consent, and guardian consent for children.** `data/photos.js` is the photo register. A photo shows only while its consent status is `approved`, and a photo marked `includesChildren` shows only when its consent record has `guardianConsent: true` (SR&C confirmed the Box-folder photos of children on 2026-12-01). Children are never named. Photos without that consent belong in `photos/withheld/` (git-ignored), and raw uploads such as iPhone HEIC files in `photos/uploads/` (git-ignored). Each place that takes a photo is a named **slot**; an empty slot shows a "Photo to be added" placeholder describing what fits. Originals live in `photos/originals/` (not served); `npm run photos` makes compressed web copies with metadata stripped, keeping pages under the brief's 1 MB first-load budget (home is about 260 KB).

## Staff prototype

The office uses the selected **Warm Professional** direction: the main site's fish logo and forest/cream/sage/terracotta tokens, a full-height pale sidebar with the serif brand, a slim breadcrumb header, compact task summaries and responsive inquiry tables. Dashboard tasks appear directly below the priority cards, with activity alongside and secondary counts below. Inquiry categories use compact chips; less common filters expand under **More filters**. Office controls use a 44px minimum; the field workspace retains its larger phone controls. Staff pages keep system body fonts and make no web-font requests.

### Office design options

Run `npm start` and open [Office design studio](http://localhost:3000/admin-designs.html) to compare three independent visual prototypes: **A — Warm professional**, **B — Compact operational**, and **C — Community-focused**. Each offers dashboard and inquiry views, fictional record details, search/status/queue filters, and a phone preview. The design switcher preserves the current view so you can compare the same task. Direct links use `?style=warm`, `?style=minimal`, or `?style=community`. These previews do not modify office records or save data; report, story and consent pages are layout samples.

Run `npm start`, then open [the demo sign-in](http://localhost:3000/staff/sign-in). This is a frontend prototype built with Express 5, EJS, Bootstrap and plain JavaScript; it needs no database or external backend services. Staff data in `data/mock/` is **fictional** and separate from the UI.

Use any nonempty password. Sign-in goes straight to your workspace; no two-factor code or setup is required. Accounts are defined in `data/mock/staff.js`:

| Demo account | Role | Notes |
| --- | --- | --- |
| `joseph.r@example.org` | Field worker | School payments and home visits; lands at `/work` |
| `mary.a@example.org` | Field worker | Water stations and home visits |
| `daniel.m@example.org` | Staff editor | Checks reports, manages supporters, stories and consent at `/office` |
| `esther.l@example.org` | Staff viewer | Read-only office access, without private record evidence |
| `grace.t@example.org` | Administrator | Includes staff management and CSV exports |
| `samuel.k@example.org` | Field worker | Inactive account; cannot sign in |

The prototype bar outside the product screen switches roles and resets server demo data. Field-worker controls simulate **Phone has no internet** and **Next photo upload fails**, or clear phone data. Resetting the server demo and clearing phone data are separate operations. Save only fictional information and test photos.

The demo supports phone drafts, queued records, receipt/photo upload, office review and change requests, supporter follow-up, story versions, consent and CSV exports. Sign-in, role checks, email, publishing and consent withdrawal are demonstrations only. Two-factor authentication is disabled for prototype login; retained MFA TODOs describe future integration work. Email appears in a demo outbox and is never sent. Publishing and withdrawal update office demo state; they do not change the public website. Unconfirmed support contact details remain placeholders.

Changes are not saved permanently. Server demo state is shared by everyone on that server and resets on restart or **Reset demo data**. Phone records and photos use the browser's IndexedDB; uploaded photos are held as data URLs in server memory. The offline toggle simulates a lost connection, and real browser online/offline events are also handled. The field app (`/work`) is an installable web app: after one online visit it opens with no internet (a service worker scoped to `/work` keeps the pages and scripts), and records wait on the phone until it can send them. Sending happens while the app is open, not while it's closed. Real phones need HTTPS (or `localhost`) for the service worker, location and reliable UUID generation. See [docs/field-app.md](docs/field-app.md) for testing on a phone and what's still to do.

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
send emails. Completed/closed inquiries leave active follow-up queues. Journey
state and events remain temporary demo data, reset with the rest of the office;
no database migrations are required yet. Persistent journey events will need
database storage alongside the inquiry records later.

The **Inquiries** tab (`/office/forms`) retains the category inbox for donors,
funders, universities, businesses, volunteers, general inquiries and staff-added
contacts. Contact-name links open the new record; **Open inquiry** retains the
full individual message view. Existing `/office/supporters` links still work,
and admins can export all inquiries as CSV.

**Project applications** (`/office/forms/applications`) is a separate, read-only inbox for submissions from the existing University Project Board. Staff can search teams, filter by project and read applications. Scoring, approval, milestone funding and progress reports remain integration TODOs. Applications are held in the existing temporary public-project store until server restart; the office demo reset does not clear that separate store.

Validation: all 74 automated tests pass, covering the public site, staff workspaces, field app install and photo upload, CMS, CRM and map. The field app's offline behaviour was also checked end to end in headless Chrome (see [docs/field-app.md](docs/field-app.md)). Map failure tests use DOM/Leaflet doubles to exercise offline mode, library errors, tile errors, timeouts, retries and manual fallback; they do not verify browser layout. The real-browser walkthrough is still pending because the browser access host was unavailable.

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

Drafts are shared in-memory demo state: restarting the server or **Reset demo
data** clears them. The public pages continue reading baseline content; there
is no page publish endpoint. No database changes are required for this slice.
The repository adapter is `data/site-pages.js`, the editor routes are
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
existing public photo paths. Production use requires verified staff sessions,
CSRF protection, persistent revisions, and consent withdrawal enforcement.

Next: remaining page types and shared site settings, then the persistent
publishing adapter and production access controls. Home section composition,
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
routes/university-projects.js  Project board and team applications
lib/validation.js          Form validation and the shape of each stored record
data/content.js            Site copy, grouped navigation, pillars, form options
data/impact.js             Projects, businesses, DEMO approved entries, calculated results
data/photos.js             Photo register with consent status
data/university-projects.js  DEMO open problems; applications (in memory for now)
data/inquiries.js          Inquiry storage: in memory for now, swap for PostgreSQL later
views/pages/               One EJS template per page
views/partials/            Header, footer, inquiry form, impact map, place card, shared sections
public/css/tokens.css      Design tokens (colors, fonts, radius), mapped onto Bootstrap variables
public/css/site.css        Component styles
public/js/                 Progressive enhancements: impact map, inquiry form (site works without JS)
public/img/                Illustrations, favicon, and photos/ (generated web copies)
photos/originals/          Full-size original photos (not served publicly)
scripts/optimize-photos.js Resize and compress photos for the web
test/                      node:test suite
```

## Conventions

- **Change the look in `tokens.css`** first. Bootstrap components pick up the tokens through `--bs-*` variables.
- **Demo content is labeled.** Anything fictional shows a "Demo data" tag: results, business profiles, stories, project-board problems and the spending breakdown. Numbers are described accurately (fee payments are not unique students; employees are a snapshot, not a running total).
- **Placeholders are explicit.** Unconfirmed contact details, milestones, leadership, legal registration, partners, mission wording and values show as "Awaiting SRCA confirmation" or "Proposed" rather than invented content.
- **Privacy on public pages.** Photos of children only with a parent or guardian's consent, and no children's names, beneficiary addresses, receipts or personal contact details. Photos only with recorded consent. Map markers show approximate areas only.
- **Accessibility.** Visible labels, an error summary that receives focus, statuses never shown by color alone, keyboard-friendly menu, skip link, focus outlines.

## Next steps

1. **PostgreSQL.** Add Knex and tables for inquiries, project applications, approved field entries, projects, businesses and the photo register. Rewrite the functions in `data/*.js`; routes and views don't change. PostgreSQL 15, 17 and 18 are already installed on the main dev machine (`C:\Program Files\PostgreSQL`).
2. **Admin site:** inquiry CRM, field-entry review, project-application scoring against a rubric, milestone funding and progress reports, and draft/publish content editing.
3. **Mobile field-officer app** (offline save → sync → review) feeding the approved entries.
4. Confirmed details from SRCA: contacts, leadership, legal registration, partners, financial statements, real business profiles and project photos.
