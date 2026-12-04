# Performance requirements audit

Audited 3 December 2026 against the current local source. **The application does not yet meet both requirements across all screens.** No application code or database data was changed.

Implementation follow-up, 3 December 2026: the office now paginates contacts and checked reports in the database (25 results per page). Contact summaries use two set-based queries instead of loading each inquiry's full detail. Checked-report cards request private, 160-pixel JPEG previews, generated on demand for new and existing evidence with a bounded process cache; originals stay available on the review screen. Thumbnail access retains the existing evidence permissions and rechecks removal even on cache hits. `sharp` is now a production dependency. These changes need no database migration. The observations below are the original baseline, not measurements of the updated implementation; public-site and field-history findings still apply.

Follow-up validation: all 117 tests pass on a disposable local PostgreSQL instance, including five new pagination, query-count, thumbnail and authorization tests. Desktop (1440 px) and phone (390 px) browser checks used 1,000 added synthetic contacts and 60 added reports; both lists rendered 25 results without viewport overflow. A generated 593,785-byte JPEG produced a 1,357-byte thumbnail. Invalid legacy JPEG fixtures intentionally return 404 for their preview rather than downloading the original. No production performance guarantee is inferred from these local checks.

## Requirements and verdict

| Requirement | Verdict | Evidence |
| --- | --- | --- |
| Every Solomon Islands screen is under 1 MB on first load | Fails in the sampled public site; not established across staff screens | `/our-work` transferred at least 1,055,954 bytes without scrolling. Staff list payloads and evidence images have no page-level budget. |
| Images resize and compress automatically on upload | Partially implemented | Field uploads resize and encode on the phone. Public photos require a manual optimization command. The upload endpoint does not decode, resize or re-encode images. |
| Main content readable within 5 seconds on slow 3G | Fails in the sample | Home first contentful paint was 5.748 seconds. Basic human needs was 5.336 seconds initially and 5.876 seconds on verification. There cannot be readable main content before first contentful paint. |

The byte threshold used here is 1,000,000 bytes. The observed `/our-work` result also exceeds 1 MiB (1,048,576 bytes).

## Browser observations

Headless Chrome, local HTTP application, viewport 390 x 844, device pixel ratio 2, empty browser cache, 500 kbit/s download and upload, 400 ms configured network latency, and 4x CPU slowdown. No scrolling or interaction. This is an explicit custom slow-3G test profile, not a measurement of an actual Solomon Islands network.

Authenticated routes used an isolated admin fixture. Worker records, published stories, review records and consent records were empty fixtures; built-in public photographs and remaining demo withdrawal data were retained. No AWS connection, real account or production database was used. These measurements do not include production TLS, deployment performance, real database query time or realistic staff record volumes.

| Route | Observed transfer, decimal kB | First contentful paint, seconds |
| --- | ---: | ---: |
| `/` | 525.4 initially; 517.3 on verification | 5.748 on verification |
| `/about` | 556.3 | 4.264 |
| `/our-work` | **1,056.0** | 4.208 |
| `/our-work/basic-needs` | 369.9 | **5.336; 5.876 on verification** |
| `/contact` | 215.4 | 3.960 |
| `/staff/sign-in` | 57.8 | 2.260 |
| `/work/new` | 94.3 | 2.880 |
| `/office/checks?view=checked` | 60.5 | 3.084 |
| `/office/consent` | 297.6 | 3.772 |

Interpretation limits:

- First contentful paint (FCP) is a lower bound on meaningful readability. An FCP below five seconds is not proof that the main text, form or record list is readable or usable by five seconds. This audit establishes timing failures, not full timing passes.
- Initial samples retained throttling for 5.5 seconds, then removed it for a 2.5-second resource drain. Transfer totals sum completed page-target responses reported by Chrome, including response overhead. They are lower bounds within this observation window, not guaranteed final totals. The two verification pages stayed throttled for 12 seconds before the drain; their FCP occurred while throttled.
- Some image requests were aborted during loading. Failed or unfinished requests and service-worker background traffic are not included in transfer totals. This cannot overturn an observed over-budget result, but it prevents certifying under-budget pages.
- Service-worker fetch handling was bypassed to isolate page navigation. Automatic installation/prefetch traffic was not comprehensively measured. Returning-user caching is not a substitute for a cold-load pass.
- These are single-run samples plus the two timing verifications, not percentile measurements. Other public routes, nonempty staff screens, MFA screens and desktop layouts were not browser-certified.

Machine-readable observations are in `performance-audit-evidence.json`.

## Findings, in priority order

### 1. Public first-load images already exceed the budget

`/our-work` transferred at least 1,055,954 bytes at mobile DPR 2. Its requests included `community-member-1280.jpg` (257,008 image bytes), `foundation-blocks-1280.jpg` (240,506), and `children-hammock-1280.jpg` (232,593). Those three images alone account for about 730 kB. Lazy loading permits near-viewport images to load; it is not a byte budget.

Relevant code: `views/pages/our-work.ejs:18`, `views/pages/our-work.ejs:51`, `views/partials/photo.ejs:8`, `scripts/optimize-photos.js:18`.

Recommended change: add smaller responsive variants and image byte targets, tune displayed image sizes and defer farther content explicitly. Use a browser transfer budget including images, fonts and imported modules. Verify DPR 1, 2 and 3 rather than assuming the 640 variant will be selected on phones.

### 2. Public pages miss five seconds before any content is painted

Home and Basic human needs missed the five-second target. The public head loads a render-blocking external Google Fonts stylesheet and the full Bootstrap, token and site stylesheets before content. `display=swap` helps font-file fallback; it does not remove the stylesheet from the rendering dependency chain. These are contributors to investigate, not an attribution of the entire measured delay to one resource.

Relevant code: `views/partials/head.ejs:13`. The staff head already uses system fonts (`views/staff/partials/start.ejs:33`).

Recommended change: remove external font CSS from the critical rendering path, reduce unused blocking CSS, and measure the visible main heading, opening paragraph and primary action at five seconds using a filmstrip or screenshot assertion. Keep server-rendered content available before enhancements finish.

### 3. Upload processing and evidence previews do not enforce the requirement

The phone encoder tries photo targets of 500,000 bytes and receipt targets of 900,000 bytes, but accepts fallback images up to 1,100,000 bytes. The API accepts JPEG bodies up to 1,200,000 bytes, checking a JPEG signature without decoding or enforcing pixel dimensions. It stores the submitted bytes; the evidence route serves those bytes unchanged. A caller can bypass the phone compressor.

Relevant code: `public/js/work/record-form.js:31`, `public/js/work/record-form.js:640`, `routes/work.js:160`, `routes/work.js:178`, `data/work-records.js:122`, `routes/office.js:96`.

The main review detail screen sensibly keeps photographs inside a closed disclosure (`views/staff/office/check.ejs:60`). However, the checked-record list requests the full evidence image for its small thumbnail (`views/staff/office/checks.ejs:41`). One accepted image can exceed the entire page budget; several visible thumbnails compound this.

Public photos are resized to fit 640/1280-pixel squares at JPEG quality 72, but only when someone runs `npm run photos`; this is not an automatic upload pipeline. The admin website editor selects existing registered photos rather than providing such a pipeline. `sharp` is a development dependency.

Recommended change: enforce dimensions and encoding on the server, create small authenticated evidence thumbnails, reserve explicit download/open actions for full evidence, and make public image optimization an automatic ingestion step. Preserve receipt legibility rather than shrinking every original to thumbnail quality.

### 4. Growing staff data can break both targets

`appConfig()` embeds all of a worker's server records on Home, New, My records and individual record pages. `recordsForWorker()` loads the entire history, and `describe()` performs extra photo, worker and optional reviewer queries per record. `/office/contacts` loads all inquiries and contacts and retrieves inquiry details for each inquiry before filtering. These are unbounded payload and server-response-time risks that empty fixtures cannot exercise.

Relevant code: `routes/work.js:56`, `routes/work.js:72`, `data/work-records.js:18`, `data/work-records.js:48`, `routes/crm.js:25`.

Additionally, `loadAllRecords()` waits for an online refresh before returning cached/local records. That refresh uses a 20-second timeout. The records page has a server-rendered list, but local-only records and connection feedback can wait much longer than five seconds. The service worker waits six seconds before falling back to a cached page, already beyond the target.

Relevant code: `public/js/work/ui.js:80`, `public/js/work/sync.js:28`, `public/js/work/sw.js:19`.

Recommended change: paginate lists on the server, fetch one record for detail views, use incremental sync, batch metadata queries, and render local/cached records immediately while refreshing in the background. Set a cached-page fallback deadline that leaves time to render within five seconds.

### 5. Current automated checks cannot certify these requirements

`test/staff.test.js:886` checks under 100 KiB of gzipped HTML/CSS/JS for selected fixture pages. It omits images, fonts, manifests, automatic offline-install downloads, real browser lazy-load behavior and main-content timing. Some imported modules are manually enumerated rather than discovered from browser traffic.

`public/js/work/sw.js:38` prefetches five page shells and their assets on installation. Several shells contain the complete worker record history. That background transfer also needs an explicit budget or a deliberate install action; the page-target measurements above do not cover it.

Recommended change: retain the small source-payload check and add cold-browser checks over representative public and authenticated pages with realistic large fixtures. Count all automatic requests until a defined idle boundary, including worker traffic, assert total transfer below 1 MB, and verify main-content readability by five seconds. Separate initial navigation, offline installation and user-requested full-photo downloads in the acceptance criteria.

## Existing strengths

- Server-rendered public text and staff shells.
- HTTP response compression and fingerprinted CSS/JS caching.
- Responsive public image markup with dimensions and mostly lazy loading.
- Automatic client-side photo resizing, JPEG encoding and binary uploads.
- System fonts on staff screens and deliberate photo disclosure on review detail.
- Local drafts, queued sync and offline page support for field work.

## Acceptance work still needed

Agree that “first load” means a fresh browser, a defined viewport/DPR, no scrolling, and all automatic page and worker traffic through a defined idle boundary. Define the slow-3G profile and a representative low-end device. Use <1,000,000 transferred bytes and a five-second visible-main-content assertion as separate checks: at 500 kbit/s, 1 MB takes about 16 seconds of transfer even before latency, so the byte limit alone cannot establish readability.

Run the full route matrix with nonempty realistic data, photos near their accepted maximum, and a large worker/contact history; repeat enough times to assess variance. Verify production separately from these local fixtures, including server/database latency. The existing database-backed test suite was inspected but was not run against or initialized on AWS.

Chrome documents disabling cache, custom network throttling and loading screenshots in its [Network features reference](https://developer.chrome.com/docs/devtools/network/reference/).
