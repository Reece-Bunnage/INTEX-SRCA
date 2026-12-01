# SRCA website

Public website for **Solomon Rise & Care Association (SRCA)**, a nonprofit supporting communities in the Solomon Islands through education, basic human needs (clean water and shelter) and job creation.

Stack: **PostgreSQL · Express · Node** with EJS templates, Bootstrap 5 and plain CSS design tokens. The visual style is **Design 1, "Island journal"** (forest green, cream and terracotta), chosen in the Figma evaluation.

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000, restarts when files change
npm test         # route + form validation tests (node:test, no extra deps)
npm start        # production-style start
```

Requires Node 20 or newer. Set `PORT` to change the port.

## What's built (pass 1)

| Page | Path | Notes |
| --- | --- | --- |
| Home | `/` | Hero, impact summary, intro, three focus areas, example story, calls to action |
| Donate / Get Involved | `/get-involved` | Three support cards → inquiry form with that option pre-selected and only its fields shown → confirmation |
| About Us | `/about` | Mission, values, areas of work, clearly marked placeholders for history, leadership and partners |
| Our Impact | `/impact` | Approved demo results with reporting period, how support is used, a map with clickable markers plus a project list, stories, and how results are checked |
| Contact Us | `/contact` | Placeholder contact details and an inquiry form with validation → confirmation |

Every page shares the header (logo, **Donate / Get Involved** button, labeled **Menu** that opens a side panel marking the current page) and the footer.

Forms are validated on the server (`lib/validation.js`). Errors appear in a summary at the top and next to each field, and the visitor's input is kept. A valid submission redirects to a thank-you page. **No payment details are ever collected.** Inquiries are inquiry-only.

## Project structure

```
index.js              Starts the server
app.js                Express setup: security headers, static files, view defaults, 404/500
routes/public.js      The five public pages and the two form handlers
lib/validation.js     Form validation and the shape of each stored inquiry
data/content.js       Page content and DEMO fixtures (figures, projects, stories)
data/inquiries.js     Inquiry storage: in memory for now, swap for PostgreSQL later
views/pages/          One EJS template per page
views/partials/       Header, footer, icons, form field, error summary, map, shared sections
public/css/tokens.css Design tokens (colors, fonts, radius), mapped onto Bootstrap variables
public/css/site.css   Component styles
public/js/            Progressive enhancements (the site works without JS)
public/img/           Original SVG illustrations, favicon
test/                 node:test suite
```

## Conventions

- **Change the look in `tokens.css`** first. Bootstrap components pick up the tokens through `--bs-*` variables.
- **Demo content is labeled.** Anything fictional shows a "Demo data" tag. The fixtures live in `data/content.js`, and the numbers are described accurately (fee payments are not unique students; employees are a snapshot, not a running total).
- **Placeholders are explicit.** Unconfirmed contact details, history, leadership, partners and values show as "Awaiting SRCA confirmation" rather than invented content.
- **Privacy on public pages.** No children's identities, beneficiary addresses, receipts or personal contact details. Map markers show approximate areas only.
- **Accessibility.** Visible labels, an error summary that receives focus, statuses never shown by color alone, keyboard-friendly menu, skip link, focus outlines.

## Next steps

1. **PostgreSQL.** Add Knex and an `inquiries` table, then rewrite the two functions in `data/inquiries.js`. Routes and views don't change. PostgreSQL 15, 17 and 18 are already installed on the main dev machine (`C:\Program Files\PostgreSQL`).
2. **Approved results from the database** in place of the fixtures in `data/content.js`.
3. **Staff dashboard** (field-entry review, inquiry statuses, AI reply drafts that need human approval, publishing) and the **mobile field-officer app** (offline save → sync → review).
4. Real photography (consent-cleared) in place of the illustrations, plus confirmed contact details and copy from SRCA.
