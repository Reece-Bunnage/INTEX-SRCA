# Field work app (offline-first)

The field app is `/work`, built on the existing PEN stack: Express routes, EJS pages and vanilla JavaScript modules in `public/js/work/`. There is no framework and no separate app. This page records what's built, how to test it on a phone, and what's left. It follows the "SRCA Offline-First Field Worker Application" specification and notes where the app deliberately differs from it.

## Status at a glance (2 December 2026)

| Area | Status |
| --- | --- |
| Installable (manifest, icons, standalone) | **Built, tested** in headless Chrome; needs a check on a real Android phone |
| Opens with no internet after one online visit | **Built, tested** (pages and scripts served from the phone with the server stopped) |
| Records and photos saved on the phone first | **Built** earlier (IndexedDB); "Saved" shown only after the write succeeds |
| Automatic photo compression, offline | **Built, tested**: 12-megapixel camera photo 2.7 MB → 618 KB receipt (2000 px); worst-case noise 6.9 MB → 512 KB, offline; hidden photo details (including GPS) removed |
| Records sent before photos, photos one at a time | **Built, tested** |
| No duplicates on retry (record and photo ids made on the phone) | **Built, tested** (unit and browser) |
| Retries: timeouts, growing randomised gaps, on reconnect, on returning to the app, "Try again now" | **Built, tested** |
| Permanent failures not retried forever | **Built**. The server's refusals are unit-tested; the phone's handling of them wasn't exercised in the browser run |
| Photos sent as files, not base64 (about 25% less data) | **Built, tested** |
| Records kept per worker on shared phones; sign-out warns about unsent records and removes saved pages | **Built, tested** |
| PostgreSQL storage | **Not connected**. The server still keeps records in memory; staff accounts, sign-in and the rest of the office are in PostgreSQL. Schema and plan: `docs/database/README.md` |
| Amazon S3 for photos | **Not built**. No bucket or AWS configuration exists in the repo |
| Real sign-in | **Built**. Password sign-in with server-side sessions (`lib/staff-session.js`); the phone app uses the same session. Two-factor sign-in is not built |
| Sending while the app is closed | **Not built** (Background Sync isn't supported everywhere). The app says it sends "when the app is open" |
| Usability testing with field workers | **Not done** |

## How it works

| Piece | File | Notes |
| --- | --- | --- |
| Manifest | `routes/work.js` `/work/manifest.webmanifest` | `start_url` and `scope` `/work`; standalone; SR&C colours; regular and maskable icons |
| Icons | `public/img/app-icon-*.png` | made by `node scripts/make-app-icons.js` from the fish mark |
| Service worker | `public/js/work/sw.js`, served at `/work/sw.js` | `Service-Worker-Allowed: /work`, `no-cache`. Controls `/work` only, never the public site or office |
| Page caching | `sw.js` | network first with a 6-second timeout, then the saved copy. Every `/work/records/:id` shares one saved copy, and the page reads the id from its address |
| CSS, scripts, images | `sw.js` | saved copy first, refreshed in the background; versioned cache (`VERSION`) |
| Not cached | `sw.js` | `/work/demo-api/*` (records and photos), sign-in and sign-out, other origins |
| Registration, readiness, install button, storage persistence, sign-out guard | `public/js/work/app.js` | loaded on every `/work` page |
| Phone storage | `public/js/work/store.js` | IndexedDB stores `records` and `photos` (photos as Blobs); `workerId` on each record |
| Sending | `public/js/work/sync.js` | see the comment at the top |
| Compression | `public/js/work/record-form.js` `compress()` | photos: 1600 px, aim ≤ 500 KB; receipts: 2000 px, aim ≤ 900 KB; smaller sizes if needed; refused above 1.1 MB |
| Photo upload | `routes/work.js` `PUT /work/demo-api/records/:id/photos/:photoId` | raw JPEG ≤ 1.2 MB, checked for JPEG bytes; photo details in the `X-Photo-Info` header |

The service worker never touches IndexedDB, so an app update can't delete unsent records.

### Where this differs from the specification, and why

- **`/work`, not `/field`.** The app, its office review screens and its tests already use `/work`. Renaming would break links for no gain.
- **No Dexie.js or browser-image-compression.** The existing IndexedDB module (about 100 lines) and canvas compression already do the job. They work offline with nothing extra to cache. The spec says to avoid unnecessary libraries and not to rebuild working code.
- **Four record types, not three.** School payment, water station work, home visit and business update are what workers are assigned (`data/mock/work-records.js`). They map onto the three focus areas; a home visit is a needs assessment.
- **Navigation is Home, My records, Help.** Adding a record is the big button on Home.

## Testing on an Android phone

Service workers need a secure page: `https://`, or `localhost`. A phone opening `http://192.168.x.x:3000` won't install the app. Two options:

1. **USB (no setup on the network).** Connect the phone with USB debugging on. In desktop Chrome, open `chrome://inspect/#devices`, choose *Port forwarding*, and forward `3000` to `localhost:3000`. On the phone, Chrome opens `http://localhost:3000/staff/sign-in`.
2. **An HTTPS address.** Deploy to the team's HTTPS host (none is configured in the repo yet), or use a tunnelling tool.

Then, as `joseph.r@example.org` (fictional field worker):

1. Open `/work` online. Wait for **"Ready to use without internet."** Use Chrome's menu or the **Add this app to your home screen** button.
2. Turn on airplane mode. Close the app completely and open it from the home screen: **My work** opens.
3. Add 10 records, some with photos. Take a real receipt photo and check it's still readable in the preview.
4. Close and reopen the app: all 10 are listed as saved and waiting.
5. Turn airplane mode off and open the app. Records send first, then photos. In the office (`/office/checks`, signed in as `daniel.m@example.org`), each appears once.
6. Turn the connection off in the middle of sending several photos, then back on. Photos already sent aren't sent again; the rest arrive.
7. With records waiting, sign out: the app warns first, and the records are still there after Joseph signs in again.

Repeatable checks without a phone:
- `npm test`: install routes, photo upload (JPEG only, size limit, retry, another worker's record).
- The headless Chrome walkthrough used on 2 December (20 checks, all passed) is described in the table above. Its script isn't in the repo because it drives a locally installed Chrome. Ask if you want it added under `test/`.

## Known limitations

- **Server storage is temporary.** Records and photos sent to the office are lost when the server restarts. The phone keeps its own copies until they're cleared.
- **The browser can still delete phone storage** (clearing site data, a lost phone, or Chrome freeing space when the phone is full; the app asks Chrome to keep it). Records are only safe once sent.
- **Photos on the phone aren't encrypted.** Anyone who can unlock the phone and open Chrome's developer tools could see them. Phone screen locks matter; this needs agreeing with SR&C.
- **Sign-in is the demo cookie.** Offline use works for whoever signed in last. When real sign-in exists, the offline period (how long a worker can keep recording without signing in again) needs SR&C's agreement, because account changes can't reach an offline phone.
- **Saved pages include the worker's record list** (it's built into the page). They're removed at sign-out.
- **Sending happens while the app is open.** Workers need to open the app once they have signal.
- **English only.** Text lives in the page templates and scripts. A Solomon Pijin version needs SR&C to confirm it's wanted and to check translations.

## Remaining work, in order

1. **PostgreSQL** (blocked on Jeremiah's inspection output): replace the `/work/demo-api` functions in `data/office-demo.js` with the repository in `docs/database/README.md` 6.4. The phone's requests don't change.
2. **Real sign-in** before real records are entered: server sessions, `requireStaff` on the session user, CSRF protection. Then agree the offline access period with SR&C.
3. **Photo storage**: decide where evidence goes (S3 needs a private bucket, an IAM role for the app, encryption and a retention period). Keep the upload address and deterministic photo ids; serve evidence only to staff with `records.evidence`.
4. **Office "incomplete" flag**: the office already shows "2 of 3 photos received". Block accepting a school payment until its receipt arrives.
5. **Real-phone testing** with a field worker, and recording the results.
6. Later: Background Sync where supported, Solomon Pijin, storage-space warnings.

## Files changed for the offline app

New: `public/js/work/sw.js`, `public/js/work/app.js`, `public/img/app-icon-192.png`, `public/img/app-icon-512.png`, `public/img/app-icon-maskable-512.png`, `scripts/make-app-icons.js`, `docs/field-app.md`.
Changed: `routes/work.js` (manifest, service worker and photo routes), `public/js/work/sync.js`, `public/js/work/store.js`, `public/js/work/ui.js`, `public/js/work/record.js`, `public/js/work/record-form.js`, `views/staff/partials/start.ejs`, `views/staff/partials/end.ejs`, `views/staff/work/home.ejs`, `public/css/staff.css`, `test/staff.test.js`, `README.md`.
