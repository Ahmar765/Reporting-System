# Verification record

Date: 2026-10-15. Environment: Windows, Node 24.18.0, local workspace.

## Executed checks

- Lint: PASS (ESLint).
- Full TypeScript check: PASS.
- Production frontend and compiled backend build: PASS. Largest emitted chunk ~355 KB; no chunk-size warning.
- Unit and HTTP integration tests: 37 PASS, 0 FAIL. Includes database-backed sessions, direct access denial across employees, CSRF/origin checks, account creation/deactivation/session revocation, multi-entry reports, draft submission, duplicate/version conflicts, correction/approval/revisions, KPI/score history, weighted scoring/caps/zero and missing data, rate averaging, fixed quota proration, leave/holidays, timezone boundaries, first-submission compliance, deduplicated reminders, CSV formula protection, uploaded CSV/XLSX parsing and row permissions, file download isolation and immutability, independent XLSX export parsing, PDF signatures, score overrides and immutable audits.
- Browser assertions: all 3 PASS with a clean runner exit. Employee draft/submit with multiple links, CSV insight upload and document attachments; admin approval, parsed-data table, bar and radar charts (with separate shared-string XLSX parser coverage), account creation/deactivation and inactive-employee drilldown; responsive checks at 320, 768, 1024, and 1440px; notifications empty state and injected service errors. PDF download is also exercised.
- Visual QA: desktop dashboard and 320px daily-report screenshots inspected. The exported four-page fixture team PDF was rendered in Chromium's built-in PDF viewer and every page inspected; readable text, no clipping/overlaps, consistent metadata and page footers. Default Latin-script fonts were exercised.
- Compiled application smoke: GET / and GET /api/health both returned 200. Automatic migrations ran on the empty company database.
- Production-mode smoke: health 200, CSP and HSTS present, HTTPS-origin startup configuration exercised.
- Initial-admin stdin CLI: PASS in an isolated in-memory database.
- Company database integrity check: ok; 0 users, 0 reports, 55 default metric definitions.
- Online SQLite backup command: PASS; produced a consistent backup in data/backups.

## Environment and operational limits

- Registry downloads were blocked. Compatible installed package copies were restored into this workspace, conflicting nested versions reconciled, and npm generated npm-shrinkwrap.json. The lock has no dependency on other project paths. A clean network installation and current online vulnerability audit remain unverified.
- SMTP credentials and a public HTTPS domain were not supplied. In-app reminder logic is tested; actual provider delivery and public deployment are not claimed.
- SQLite deployment is one application instance with persistent disk. Email sends are best effort; uncertain/failed sends are not automatically retried. Daily catch-up reminders cover 31 days.
- Non-Latin/RTL PDF text was not verified. Supply licensed Unicode font paths for non-Latin glyph coverage; RTL shaping requires additional work.
- Three earlier failed fixture runs left memory-only test listeners on loopback ports 3107, 3108, and 3109. Windows sandbox access denied termination attempts. They contain only clearly labeled Fixture data and example.test accounts, never company data. Stop those specific Node listeners through your normal Windows process controls when cleaning the environment. The final fixture implementation uses in-process setup/teardown on 3110 and releases its port.

The company database has no default account or demonstration performance data. Create the initial administrator with the secure command in README.md.
# Firebase and public-preview verification — 2026-10-15

- Production build, lint, and all 41 unit/API tests passed. Hosted-backend tests cover Firestore record restoration, large UTF-8 pages, revision-cache invalidation, failed commits, session persistence, employee file isolation, and binary downloads.
- The native Firestore import was checked against all 194 source documents and the original attachment bytes. Existing passwords were preserved and imported sessions were revoked.
- Private Firestore rules and indexing exclusions were deployed successfully. The project still reports `billingEnabled: false`. The production-only dependency audit reports zero known vulnerabilities.
- Render rejected creation of a Free service with a payment-verification requirement. No Render service or paid plan was created.
- At the user's request, the app runs through a temporary Cloudflare Quick Tunnel from this computer. Public HTTPS returned 200 for the app and a healthy Firestore response; anonymous report access returned 401. The generated URL and process IDs are recorded in ignored `.tools/public-preview/processes.json`.
- The preview depends on this computer, its network connection, and the two background processes. Restarting the tunnel changes the URL. See `DEPLOYMENT.md` for start/stop commands and the storage/availability limits.

# Firebase-only conversion verification — 2026-10-15

- The original 41 unit/API/domain/upload tests passed after extracting the shared calculation query contract. Native server compilation, browser TypeScript checks, and targeted ESLint checks passed.
- Six tests against the real Firestore emulator passed. They verify anonymous/uninvited/inactive rejection, cross-employee isolation, no self-promotion or target changes, server timestamps, report locking, immutable atomic history, private file manifests/chunks, and immutable caller-attributed audit events.
- An isolated `demo-cadence` Auth/Firestore integration run passed using the actual Firebase web SDK, browser reporting routes, and production security rules. Coverage includes preserving the admin session during invitations; employee bootstrap scope; CSV/XLSX parsing; private original-byte downloads; a full 5 MiB upload and atomic deletion; report submission/history; CSV/XLSX/PDF signatures and export scope; administrator correction requests; resubmission; concurrent-write rejection; and review/reminder notifications with mark-as-read.
- The production dependency audit reports zero known vulnerabilities after overriding the Firebase SDK's stale Node-only gRPC dependency with 1.14.6.
- The Firebase build is guarded by a source fingerprint, deployment-mode manifest, and a private-key check. The public site contains browser assets only. Legacy service-account files and server database collections remain private.
- The temporary public preview was stopped before cutover. The migration copied 3 accounts, 2 reports, and 1 attachment into 50 Firebase-only documents. A disposable Firebase Authentication account verified the existing scrypt password format and was deleted. Independent source comparison verified every safe profile, report, original attachment byte, and parsed spreadsheet row; billing remains disabled.
- Firebase CLI successfully compiled and released the production rules and index exclusions, then published the static site to `https://cadence-53781.web.app`.
- Live HTTPS checks returned 200 for the homepage and calculation WASM asset, confirmed the deployed source fingerprint, and returned 403 for anonymous Firestore access. The login page was inspected in Chrome at widths 320, 768, 1024, and 1440 with no horizontal overflow. Browser logs showed only unrelated installed-extension messages. Actual company passwords were never read or entered during QA.

# Administrator reminder correction — 2026-10-16

- Personal due/overdue and weekly/monthly reporting reminders now apply only to employees in both the Firebase client and legacy scheduler. Older administrator reminders are filtered from the inbox and unread badge; other notifications remain visible. Legacy SMTP delivery also excludes personal reporting reminders addressed to administrators.
- All 42 native unit/API/domain tests passed, including a regression that seeds legacy administrator reminders and verifies inbox visibility, unread counts, and continued employee reminders. TypeScript and targeted ESLint checks passed.
- The real Firebase SDK/emulator integration passed with seeded legacy admin notifications. It verifies no new admin reminders are created, the five existing test records are preserved, only the unrelated review notification remains visible, and employee reminders continue to work.



# Readability and recovery account visibility ? 2026-10-16

- Increased the platform type scale, including navigation, forms, tables, helper text, notifications, and chart labels. Removed the Target achievement overview card and reflowed the remaining three metrics.
- Excluded the designated recovery administrator from bootstrap member lists, selectors, analytics counts, and exported summaries while retaining its profile, independent Firebase login, permissions, and original audit records. Displayed recovery attribution uses a generic label.
- All 52 application tests passed, plus lint and the Firebase production TypeScript/build checks. The real Auth/Firestore emulator workflow passed with new migration-schema and hidden-account assertions, independent password-change recovery login, and export exclusion checks.
- A fresh production browser session opened without the previously reported employee_edit_open error. The current database migrations contain both employee edit columns and the deleted_at column; an older open tab showed stale workspace data. No production report content or credentials were changed for this investigation.
- Live browser checks confirmed three overview cards, 16px body text, 15px navigation text, no recovery account in employee selectors or Team members, and no page overflow at 320, 768, 1024, and 1440px.

# Password management and final readability pass — 2026-10-16

- Increased main content text to 18px and form labels to 16px while keeping sidebar navigation at the approved 15px size. Responsive checks at 320, 768, 1024, and 1440px found no horizontal overflow.
- Added the top-level Passwords page for own-password updates and admin-set employee passwords. The employee form requires the administrator's current password; neither password is saved in browser state beyond the form or recorded in audit data. The gateway code rejects inactive accounts and non-employee targets, verifies Firebase tokens and recent authentication, and audits the requested change before updating Firebase Auth.
- Six isolated Worker gateway tests pass; API regression tests cover current-password verification, refusal to reset other administrators, successful employee update, and new-password login. Wrangler's production Worker dry-run succeeds. The Firebase SDK emulator integration passed with employee-edit and deleted-profile schema assertions.
- The free Cloudflare Worker is live at `https://cadence-account-admin.bd-reporting-system.workers.dev`. Its `/health` endpoint reports `ok` and `configured`; the production-origin CORS preflight returns 204 and an unauthenticated password-change request returns 401. The private service-account key is stored in Cloudflare's encrypted Worker secret and removed from the workspace. Firebase billing remains disabled.
- The Firebase build with the public gateway URL was deployed to `https://cadence-53781.web.app`. Live verification passed: homepage 200, matching source fingerprint, calculation WASM 200, anonymous Firestore access 403, and Worker health 200.
- Live UI verification confirmed the Passwords page contains own-password and admin employee-password forms; the employee selector contains only Ahmar, Hamza, and Tahmina. The recovery admin name and email do not appear in page text or employee choices. Computed live font sizes are 18px main text, 18px password inputs, and 15px sidebar navigation. Actual account credentials were not changed during verification.
# Sales CRM extension — 2026-10-19

Implemented lead board, prospects, qualification, tasks, contact drafts/logging, imports, filters, CSV export, role permissions, versioned templates/alerts, activity history, archive/restore and sales analytics. Calculator integration, visitor tracking, proposals, NDAs and pricing are excluded. See `CRM.md`.

Verification for this extension:

- 61 unit/API tests passed, including the new CRM ownership, reporting isolation, stale-write, consent, import, conversion, settings and archive/restore integration tests.
- All 4 browser workflows passed, including the CRM end-to-end workflow and layout checks at 320, 768, 1024 and 1440 pixels. No page JavaScript errors were reported by the CRM workflow.
- 11 Firestore security-rule tests passed, including CRM scope, atomic activity history, forbidden writes, CRM/reporting isolation and eight-record import batches.
- The real Firebase client SDK integration passed against local Auth/Firestore emulators, including CRM creation, claims, contact logging, tasks, history, stale edits, manager imports, refreshes, conversion, settings versions and viewer restrictions, alongside existing reporting workflows.
- Local production build and lint passed. The server compiler now emits shared imported modules under `build/shared` while retaining existing `build/server` entry points.

Browser screenshots use fixture data only. Tests did not change the hosted workspace or send external messages. Alerts refresh in the open CRM; background email/push delivery is outside this extension. Sales analytics are current-state summaries filtered by record creation date, not historical pipeline snapshots. A live rollout requires both the Firebase Hosting bundle and the updated Firestore rules.

Live release on 2026-10-19: Firebase Hosting and Firestore rules deployed successfully to `cadence-53781`. `node scripts/verify-firebase-live.mjs` passed: homepage 200, live manifest matches the verified build, reporting calculation engine 200, anonymous workspace access denied (403). No production test records or messages were created for verification.

## Platform-specific activity statuses — 2026-10-19

Daily-report activities now offer Upwork (Submitted, Viewed, Chat open, Closed), Fiverr (Chat open, Closed), and Custom message for every category. Custom messages are required when selected, bounded to 500 characters, and included in saved reports, revision history, administrator views and activity exports. Existing activity values remain supported.

Verification: 63 unit/API tests, all 5 browser workflows, 11 Firestore rule tests and the real Firebase SDK integration passed. The populated SQLite migration test preserves activity IDs, evidence links, foreign keys and KPI uniqueness. The Firebase compatibility fixture verifies that unrelated operations do not rewrite existing locked reports or add empty fields to legacy activity records. Browser coverage includes category switching, presets, custom input, draft reload, submission, read-only administrator viewing and a 320px layout. Local production build and lint passed.

Published the platform-status update to Firebase Hosting on 2026-10-19. Firebase build verification and post-deployment live checks passed: homepage 200, exact deployment-manifest match, calculation engine 200 and anonymous access 403. No production reports were created or edited for testing.

## Upwork activity details — 2026-10-19

Daily-report activities with category Upwork now display the 13 requested fields: Job Post Link, Job Post Title, Rate($), Profile, Boost, Connects, Country, Cover Letter, View, View Date, Lead, Meeting Date and Comments. Details persist through drafts, submission, revision history, administrator review and activity exports. Optional empty details stay absent from legacy Firebase activity records. Migration 010 adds storage without rebuilding existing rows.

Verification: 63 unit/API tests, all 5 browser workflows, 11 Firestore rules tests and the actual Firebase SDK integration passed. Coverage includes all-field persistence, negative/fractional counts, invalid links/dates, bounded text, formula-protected exports, category-dependent visibility, keyboard focus order, locked administrator fields and layouts at 320, 768, 1024 and 1440 pixels. Local production build and lint passed.

Published to Firebase Hosting on 2026-10-19. Predeploy validation and the live verification passed: homepage 200, matching build manifest, calculation engine 200 and anonymous Firestore access denied (403). Verification used fixture data and read-only live checks.

Upwork form follow-up: the dedicated fields now replace generic activity inputs and evidence links while retaining category and platform status. Activity titles are derived from the job title so hidden required inputs cannot block saving. Existing generic values are retained in storage. The targeted browser workflow passed, including absence of generic inputs for Upwork, their return for Fiverr, draft reload, submission, locked administrator review, keyboard focus and all four responsive widths. Production build and lint passed.

Upwork payment and repeated jobs: Payment model offers Fixed payment and Hourly payment and is included in activity exports. Add another Upwork job creates a separate job entry in the same report, retaining independent links, titles, rates, statuses and proposal details. The new entry uses the same Upwork category without duplicating an assigned KPI. Existing saved entries remain compatible.

Verification: 63 unit/API tests, lint and local production build passed. Both targeted browser workflows passed, including ten distinct links/titles with alternating payment models, saving one report, reopening all ten entries, submitting and read-only administrator review. Invalid payment model values are rejected by validation.

All 11 Firestore rule tests and the actual Firebase SDK integration also passed. The SDK fixture saves ten Upwork jobs with separate payment models in one report and verifies reload, submission and exports alongside the existing permission, history and attachment workflows.

Published the payment/multiple-job update to Firebase Hosting on 2026-10-19. Live verification passed with a matching deployment manifest, homepage/calculation engine 200 and anonymous data access 403. Production data was not modified during testing.

## Administrator job applications table and graphs — 2026-10-19

Added the administrator-only Job applications page and `/admin/job-applications` read endpoint in both local and Firebase modes. Rows use persisted Upwork/Fiverr report activities with employee, report working date, title/link, payment/rate, profile, boost flag/count, connects, country, proposal text, platform status, view/lead/meeting details, comments and report state. Fiverr uses its existing generic activity/evidence fields; unrecorded platform details remain blank. Reports can be opened from rows. Date/platform/employee/report-state/status filters and search apply to both views; the table pages 25 entries at a time.

Graph view offers bar/line charts grouped by date, employee, platform, status and boost usage. Counts include all filtered entries across table pages and one entry per saved activity, independent of evidence-link count. Accessible graph data is also available as a table. Applied date is explicitly labelled as the report working date, and drafts remain labelled.

Verification: 64 unit/API tests, lint, production build, both targeted browser workflows, 11 Firestore rule tests and actual Firebase SDK integration passed. Tests cover administrator-only access, date boundaries, duplicate-link handling, every graph grouping, ten saved Upwork jobs, Fiverr mapping, filters/search/empty state, clickable job URLs, boost counts, switching chart types, locked report review and mobile overflow. Browser fixtures and emulator data only; no production report writes.

Published the administrator table/graph page to Firebase Hosting on 2026-10-19. Predeploy verification passed, and live checks confirmed the exact build manifest, homepage/calculation engine 200 and anonymous data access 403.

## Employee bid follow-ups and boost refunds — 2026-10-19

Employees assigned Upwork/Fiverr now see Job applications, filtered to their own entries in their currently assigned platform categories. Update follow-up edits only View, View Date, Lead, Meeting Date and platform Status, including custom messages. Boost displays its numeric count followed by a refund-state popup (Refunded / Not refunded). Employees update their own refund states; administrators can update refund state only. The page refreshes every 30 seconds while visible and when the window regains focus.

Follow-ups use separate versioned records with immutable history, preserving submitted daily-report content and the one-edit policy. Stable job keys survive report saves/corrections; legacy activities derive a key without rewriting locked reports. Migration 011 adds local tracking storage and the optional activity key. Firebase stores tracking in cadenceJobFollowups with owner/category checks, restricted fields, atomic history, immutable ownership and stale-version rejection.

Verification: 64 unit/API tests, both targeted browser workflows, 12 Firestore rule tests and the real Firebase SDK integration passed. Coverage includes assigned/unassigned access, personal scope, employee-to-admin reflection, refund dialogs, admin refund-only permission, forged extra fields and job identities, stale updates, immutable history, unchanged submitted report versions, ten-job reports, and preserving follow-ups through report correction. Lint and type checking passed. All fixtures use isolated local/emulator data.

Published updated Firestore rules and Firebase Hosting successfully. Post-deployment verification confirmed a matching build manifest, homepage/calculation engine 200 and anonymous data access 403. No production bids were modified during verification.

## Employee bid navigation and visible update action

The employee page is now labelled My bids in the sidebar and page heading. Update bid is the first table column, next to the job title, and remains visible during horizontal scrolling. Employee guidance explains that View, View Date, Lead, Meeting Date and Status can be updated after daily-report submission. The administrator page keeps its Job applications label and has no bid follow-up edit button.

Both targeted browser workflows passed, including the employee My bids navigation, first-column Update bid placement, limited follow-up dialog, saved employee changes appearing in the administrator table, refund updates and graph/mobile checks. Lint, production build and diff checks passed. Data scope and update permissions are unchanged.

Published to Firebase Hosting and verified the matching live build, homepage/calculation engine 200 and anonymous access 403.


## Workspace polish and verification - 2026-12-01

The workspace now has a navy navigation shell, a dashboard action based on real report results, responsive metric cards, compact mobile filters, and page search with Ctrl/Cmd+K. Search follows role-based navigation and the existing unsaved-work confirmation. Mobile navigation traps focus, supports Escape, restores the menu button, and removes the closed drawer from keyboard navigation. Login supports explicit password visibility. Toast timers no longer allow an older message to dismiss a newer one.

Page JavaScript is loaded on demand. The local production entry chunk decreased from 737.12 KB (192.65 KB gzip) to 50.59 KB (15.21 KB gzip), excluding vendor chunks. Charts, editing, management and mailbox code are deferred; the mailbox Firebase client is no longer imported by the public local sign-in screen. Page CSS stays in a fixed cascade to avoid changing layouts as lazy pages load.

Browser fixtures now reset the in-memory company before every scenario, including reports, users and category configuration. Stale select/fieldset selectors were updated to the current pill controls and expandable activities. Date-specific history scenarios explicitly select their reporting interval; the mobile error-state scenario creates its own report. A GitHub Actions workflow runs lint, unit/API tests, mailbox tests, production compilation and Chromium tests; the hosted workflow itself has not been executed here.

Verified locally:

- ESLint and full TypeScript checks: PASS.
- Local/server production build and Firebase Spark production build: PASS.
- Unit/API tests: 76 PASS. Separate mailbox MIME, search, worker and SMTP tests: 8 PASS (`npm run test:mail`).
- All 27 unique browser scenarios passed across verification runs: 5 mailbox tests, 20 other scenarios, then all 3 reporting workflows after correcting their stale selectors and shared-data assumptions (one workflow overlaps the earlier 20). The mailbox fixture bundler required execution outside the Windows sandbox because parent-directory reads were denied.
- Responsive assertions: no page overflow across 320, 390, 540, 768, 810, 1024, 1280, 1440 and 1920px, for both administrator and employee routes. LinkedIn and Upwork controls also fit compact panels.
- Desktop, mobile overview and sign-in screenshots inspected; previews retained in `build/quality-review/`.
- Git whitespace checks: PASS.

Build-size notices remain for the deferred Firebase SDK/configuration chunk (about 505 KB local; 716 KB in the Firebase build). The entry-bundle reduction is not a claim that Firebase authentication requires no SDK download. Firestore emulator integration, real mail delivery, a clean npm installation and public deployment were not rerun for this UI change. No production reports or accounts were changed. Existing workspace edits were preserved.
