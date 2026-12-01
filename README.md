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
| **Get Involved** | Get Involved | `/get-involved` | Paths for donors, universities and businesses (`/get-involved/donors` …), other ways in, and the inquiry form |
| | University Projects | `/university-projects`, `/university-projects/:slug` | Open problems, how it works, milestone funding, team application form |
| | Accountability | `/accountability` | Where the money goes, annual reports, governance documents, how results are checked |
| | Contact Us | `/contact` | Named contact (placeholder until confirmed) and the inquiry form |
| | Privacy Policy | `/privacy` | Draft policy for SRCA review |

**The inquiry form** (`views/partials/inquiry-form.ejs`) is shared by Get Involved, the three paths and Contact. Its fields follow the brief: inquiry type (who's asking), name, email, phone (optional), organization and role, country, pillars of interest, type of support, giving range (donors and funders), university and program (universities), message, newsletter opt-in, consent, and the source page. Each path fills in the inquiry type. Validation is server-side in `lib/validation.js`. **No payment details are ever collected.**

**Results are calculated, not typed.** Headline results (977 children kept in school, 105 WASH stations, 110 local employees), business numbers and map places come from `data/impact.js`, which totals SR&C's *approved program reports* (SR&C program data, November 2026) and reports an as-of month. When the field app and PostgreSQL exist, `approvedEntries` becomes a database query, field-app entries add to the totals, and nothing else changes. Places use real coordinates for approximate areas (most program sites aren't recorded yet, so they sit at SR&C's Honiara base); markers that would overlap are spread in a ring so each stays clickable.

**Photos: no children's faces, and recorded consent.** `data/photos.js` is the photo register. A photo shows only while its consent status is `approved`, and a photo marked `includesChildren` never shows. Photos showing children belong in `photos/withheld/` (git-ignored), not the repo. Each place that takes a photo is a named **slot**; an empty slot shows a "Photo to be added" placeholder describing what fits. Originals live in `photos/originals/` (not served); `npm run photos` makes compressed web copies with metadata stripped, keeping pages under the brief's 1 MB first-load budget (home is about 260 KB).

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
- **Privacy on public pages.** No children's faces in any photo, and no children's names, beneficiary addresses, receipts or personal contact details. Photos only with recorded consent. Map markers show approximate areas only.
- **Accessibility.** Visible labels, an error summary that receives focus, statuses never shown by color alone, keyboard-friendly menu, skip link, focus outlines.

## Next steps

1. **PostgreSQL.** Add Knex and tables for inquiries, project applications, approved field entries, projects, businesses and the photo register. Rewrite the functions in `data/*.js`; routes and views don't change. PostgreSQL 15, 17 and 18 are already installed on the main dev machine (`C:\Program Files\PostgreSQL`).
2. **Admin site:** inquiry CRM, field-entry review, project-application scoring against a rubric, milestone funding and progress reports, and draft/publish content editing.
3. **Mobile field-officer app** (offline save → sync → review) feeding the approved entries.
4. Confirmed details from SRCA: contacts, leadership, legal registration, partners, financial statements, real business profiles and project photos.
