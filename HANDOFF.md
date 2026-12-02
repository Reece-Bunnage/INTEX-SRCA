# Handoff: SR&C staff prototype (for another AI assistant to continue)

Paste this whole file to the assistant along with the original prompt and the SRCA Simple Worker UX Brief.

## Scope (decided by the user mid-task)

**Frontend-only.** No database, tables, migrations, AWS resources or backend services. Use clearly labelled FICTIONAL mock data kept separate from UI, with `TODO:` comments where the backend will connect (load/save contacts, staff auth + MFA, server-side role enforcement, email acks/notifications, drafts/version history/consent persistence). Buttons may change temporary demo state; every screen must say changes aren't saved permanently. Sign-in, MFA, role switching, email, publishing and consent withdrawal are demonstrations only. Prototype controls sit outside the product screen. Do NOT commit unless the user asks (commit straight to `main` when asked).

Stack: Express 5 + EJS + Bootstrap 5 + plain CSS tokens (`public/css/tokens.css`). No React. Node 20+. Tests: `node --test` (`test/`). Public site must stay unchanged in look/behaviour.

## Done so far

- `data/mock/` — fictional data: `staff.js` (one account per role + extra field workers), `supporters.js` (contacts, inquiries, notes), `work-records.js` (record kinds, known schools/students/etc., records), `content.js` (consents, stories with versions, withdrawal requests, demo emails), `dates.js` (relative dates).
- `data/office-demo.js` — the in-memory demo store all staff routes call (reset on restart / "Reset demo data"). Functions for staff, emails (outbox only, never sent), supporters CRM, work records (phone sync with idempotent UUIDs, conflicts keep both copies), stories (every save = version; publish checks consent), consent, withdrawal requests, site photos, dashboard summary. Each has a TODO naming the backend work.
- `lib/permissions.js` — roles `field_worker`, `viewer`, `editor`, `admin` and permission matrix; `can(user, perm)`.
- `lib/demo-session.js` — cookie `srca_demo_staff` = demo user id (NOT secure); `loadStaff`, `requireStaff(perm)` (renders `staff/no-access` 403), `safeNext`.
- `lib/staff-flash.js` — `?done=<key>` → flash message.
- `routes/staff-auth.js` — demo sign-in (`/staff/sign-in` → `/staff/sign-in/code` or `/staff/sign-in/setup` → recovery codes → signed in), sign-out, `POST /staff/demo/role`, `POST /staff/demo/reset`. Views in `views/staff/auth/`.
- `routes/work.js` — `/work`, `/work/new`, `/work/records`, `/work/records/:id`, `/work/help`, and demo API `GET/POST /work/demo-api/records`, `POST /work/demo-api/records/:id/photos`.
- `routes/inquiries.js` — public inquiry form now also calls `officeDemo.receivePublicInquiry()` (shows in CRM + demo emails).
- `app.js` mounts `routes/staff-auth`, `routes/work`, `routes/office` (**office route file not written yet**).
- Layout: `views/staff/partials/start.ejs` / `end.ejs` (office nav filtered by permission; field bottom nav Home / My records / Help), `prototype-bar.ejs` (role switcher, reset, field sim toggles: offline, next photo fails, clear phone), `status.ejs`, `field.ejs`. `public/css/staff.css` (18px system font, 56px controls). New icons in `views/partials/icon.ejs`.
- Field app JS in `public/js/work/`: `store.js` (IndexedDB records+photos, sim settings), `sync.js` (send queued records → photos → refresh statuses; `describe()` gives brief's truthful status wording), `ui.js` (helpers, merged list, cards, connection banner), `home.js`, `records.js`. Views: `views/staff/work/home.ejs`, `records.ejs`, `partials/app-data.ejs` (JSON config + icon templates).

## Status at handoff

All files listed above are written, plus: `public/js/staff/prototype-bar.js`, `views/staff/work/record-form.ejs` + `public/js/work/record-form.js` (4-step flow), `record.ejs` + `record.js`, `help.ejs`, `routes/office.js` with all views in `views/staff/office/` (dashboard, checks, check, supporters, supporter, contact-form, stories, story, story-form, partials/story-fields, consent, emails, staff, exports), `lib/csv.js`, demo images `public/img/demo-receipt.svg` + `demo-site-photo.svg`. `routes/pages.js` now exports `pillarPageData` (used by story preview); public `head.ejs` shows a `previewBanner` only on previews; pillar story cards optionally show `personLabel`/`photo` (existing stories have neither, so public pages look the same).

Verified: every staff route returns 200/403/303 as expected per role; existing `test/site.test.js` passes 28/28. `test/staff.test.js` written: 15 of 18 passed on first run. Fixed since: sign-in re-render bug (`locals.signedOut`).

## Login update

Demo login now signs in directly with a fictional active email and any nonempty password. Two-factor code/setup steps are disabled; their old URLs redirect to sign-in. Retained MFA TODOs are future integration notes. The browser walkthrough below should skip the six-digit code step.

## Remaining work (do these next)

Continuation update (1 December 2026): the CSV test now checks the raw UTF-8 BOM and decodes the bytes; the page-weight test gzips each resource and enforces a 100 KiB budget. `npm.cmd test` passes all 45 tests (28 public, 17 staff). README now contains the Staff prototype section, accounts, limits, performance budget and TODO integration inventory. No commit was made. The real-browser walkthrough below remains pending: the browser tool returned `The browser access host is unavailable`. Keep this handoff until that walkthrough is completed, then delete it. The historical steps below are retained for context; only step 2 and eventual handoff removal remain.

1. In `test/staff.test.js`:
   - CSV test: `fetch().text()` strips the BOM. Check raw bytes instead: `Buffer.from(await res.arrayBuffer()).subarray(0,3)` equals `EF BB BF`, then match `/^﻿?Received,Name,Email/` on text.
   - Page-weight test: it sums UNcompressed bytes (Bootstrap alone is 232 KB raw / 31 KB gzip). Change it to gzip each piece with `zlib.gzipSync` and assert < 100 KB compressed first load (current total is roughly 55–60 KB gzip for /work/new).
   - Re-run `npm test`; all must pass.
2. Browser check of the field app JS (not yet run in a real browser): sign in as Field worker at `/staff/sign-in` (joseph.r@example.org, any password, any 6 digits), add a School payment with a receipt photo, toggle "Phone has no internet" in the prototype bar, save, confirm "Waiting for internet", untoggle, confirm "Sent to office"; then as Staff editor accept it / ask for a change at `/office/checks` and confirm the phone shows "Please make a change" and Edit record works. Also test "Next photo upload fails" → "Photo not sent yet" then retry. Fix any JS errors.
3. README: add a "Staff prototype" section (how to open `/staff/sign-in`, demo accounts from `data/mock/staff.js`, role switcher, what is demo vs placeholder, list of TODO integration points via `grep -rn "TODO:" routes lib data views public/js`, performance budget, note that offline page loading needs a service worker later and HTTPS on real phones).
4. Delete this HANDOFF.md when done. Don't commit unless the user asks.

## Known limits (state these honestly in the final summary)

- Everything resets on server restart; demo state is shared by everyone using the same server.
- Sign-in, MFA, role checks, emails, publishing and consent withdrawal are demonstrations; the public site is NOT changed by publishing or withdrawal.
- No service worker yet: "offline" is simulated with the prototype toggle (real `online`/`offline` events are also handled).
- Field records are stored in the browser's IndexedDB; the demo API keeps photos in server memory as data URLs.
