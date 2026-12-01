# Firebase Spark deployment

The Sales CRM extension was published to `cadence-53781` on 2026-10-19, including both Firebase Hosting and the CRM Firestore rules. That release used source hash `ca2035b63756b68cc540541dafdafd896922c9335948296da7d681b64038c165`. Post-deployment checks returned homepage 200, matching deployment manifest, calculation engine 200 and anonymous workspace access 403. Sign in and open **Sales CRM**; an administrator's first visit synchronizes the minimal sales roster. See `CRM.md` for the included features and CRM-specific permissions.

The platform activity-status update was subsequently published on 2026-10-19. Upwork and Fiverr now have platform-specific choices, and all activity categories include Custom message. Hosting was updated; existing Firestore rules support the new activity fields. Live checks again passed (homepage 200, matching build, calculation engine 200, anonymous access 403). Existing cloud reports require no data rewrite; migration 009 updates the local database and the browser's in-memory projection while preserving evidence links. Refresh an open browser tab to load the new editor.

The live deployment at **https://cadence-53781.web.app** uses **Firebase Hosting, Firebase Authentication (email/password), and Cloud Firestore**. It requires no local server, Cloud Functions, Cloud Run, Cloud Storage, Render account, or billing account.

## Build and publish

1. Authenticate the Firebase CLI with an account that owns `cadence-53781`.
2. Run `npm run typecheck`, `npm test`, and `node scripts/test-firebase.mjs --integration`. The latter uses only local demo emulators; Java 21+ must be available. An optional workspace-local runtime is discovered in `.tools/java21`.
3. Run `npm run build:firebase`. This regenerates the browser adapters from the established report routes, checks TypeScript, and builds a static Firebase version into `dist/`.
4. Deploy with `npx firebase deploy --only firestore,hosting --project cadence-53781 --account OWNER_EMAIL`.

`npm run build` remains the original local/server build. Always use **build:firebase** immediately before a Firebase Hosting deployment. Firebase serves only `dist/`; credentials, databases, and source files are excluded from the public deployment.

Read-only post-deployment checks: `node scripts/verify-firebase-live.mjs`. The one-time migration can be independently checked against the archived source with `npx tsx scripts/firebase-spark-verify.ts --account OWNER_EMAIL`; after real users change the new workspace, source comparisons may legitimately differ.

## One-time migration

Initialize Authentication with **Get started** in the Firebase console. `node scripts/firebase-auth-setup.mjs --apply --account OWNER_EMAIL` enables email/password sign-in and the Hosting authentication domains. It verifies billing is disabled; it does not enable billing or upgrade Identity Platform.

## Account password controls

Every user changes their own Firebase password from **Passwords** in the application after re-entering the current password. An administrator can set an employee password there after confirming the administrator's own password. This uses a Cloudflare Worker on its free Workers plan because Firebase Spark does not provide callable backend functions. The Worker verifies the administrator's recent Firebase sign-in, checks both active profiles, and writes an audit record before calling Firebase Authentication. Its narrowly scoped Firebase service account can only get and update Auth users; its private key is stored as an encrypted Cloudflare Worker secret and removed from the local workspace after setup. The app never writes passwords to Firestore or audit history.

To provision the gateway, sign in to Cloudflare Wrangler and run `node scripts/deploy-account-admin.mjs` from this workspace. The script creates only the dedicated service account and its `firebaseauth.users.get` / `firebaseauth.users.update` role, deploys `workers/account-admin`, installs its private credential as a Worker secret, checks health, and writes the public Worker URL to `src/firebase/account-admin-config.ts`. Then run `npm run build:firebase` and deploy Firebase Hosting. Future Worker code updates use the same command and preserve the existing encrypted secret. Use `--repair-secret` only if that secret was removed or needs replacement. Firebase IAM permission to create the limited role and service account, and a signed-in Cloudflare account, are required. No Firebase billing upgrade is needed. If that setup has not completed, employee password setting remains unavailable; own-password changes continue to work.

The gateway accepts requests only from the production Firebase Hosting origins, requires recent administrator reauthentication and an active employee target, applies a per-admin rate limit, and records the reset request before the password update. Revoking refresh tokens prevents new sessions; existing Firebase ID tokens may remain valid until their normal expiry (up to one hour).

`npm run firebase:migrate:spark -- --account OWNER_EMAIL` previews the existing cloud database. For the final cutover, stop the old public preview with `npm run preview:stop`, then add `--apply`. The migration reads the latest Firestore snapshot, preserves report/file/revision/audit data, and imports existing Node scrypt password hashes into Firebase Authentication. A disposable account verifies the exact password format and is removed afterwards. The final Firestore import is atomic and checks that the source has not changed. It refuses to overwrite an existing Firebase-only workspace. The old cloud collections and local database remain available as historical backups; they are not kept in sync after cutover.

## Daily report edits

Daily report edits are allowed once after submission and only until the end of the following calendar day in the company's Asia/Karachi timezone. The shared edit policy and Firestore rules use the original submission time; resubmitting does not extend the window. Firebase rules enforce the cutoff against `request.time` and the immutable `firstSubmittedAt` server timestamp, including attachment changes and an edit already in progress. Resubmitting an edited report sets its status to `submitted` and closes the one-time edit; historical `corrected` records remain readable. Report cards and history show every distinct category recorded in their activities.

## In-app mailbox

The connection form asks only for the employee's full work email address and mailbox password. The gateway always derives the username from that address and uses `aibitsoft.com`, SMTP 465 and IMAP 993 with verified TLS. Client-provided server settings and usernames are ignored, including settings in older encrypted connections; each employee still uses their own mailbox password. Version 2 records encrypt the connection details together with the password, and version 1 ciphertext remains readable. The authenticated `/settings` endpoint returns only the current employee's non-secret connection settings, or `connected: false` for a mailbox that has not been connected. SMTP supports Exim multiline greetings and reports SMTP rejection codes promptly. A healthy gateway does not establish successful mailbox authentication; connect with valid mailbox credentials to verify that.

Employees open **Mailbox** inside the reporting app and connect their own work email. The gateway uses IMAP over TLS on port 993 to read Inbox and Sent, and SMTP over TLS on port 465 to send plain-text messages. Mailbox passwords are tested against both servers, encrypted with AES-GCM in the Worker, and stored as ciphertext in each employee's private `cadenceMailboxes/{uid}` document. The encryption key exists only as the Cloudflare Worker secret `MAIL_CREDENTIAL_KEY`; do not replace it while employee mailbox records exist. `node scripts/deploy-mailbox.mjs` checks the deployed secret before creating one, so ordinary code deployments preserve existing connections. Employees enter their mailbox credentials only in the in-app connection form; never request or store them in chat.

The mailbox supports threaded replies, incoming attachment downloads, and up to 10 outgoing attachments totalling 5 MB. Incoming messages up to 12 MB are parsed as MIME; oversized messages remain available in the company's existing webmail. Opening a message marks it read. After SMTP acceptance, the exact MIME message is appended to the IMAP Sent folder; a missing Sent folder is created. If saving the copy fails, the response still reports the successful send with a warning to avoid duplicate delivery. Sent is fetched newest first and refreshed after sending and every 30 seconds while its list is open.

New-mail polling runs every 30 seconds while the reporting app is open. Unread counts and arrival notices are visible across pages. Initial unread mail establishes a baseline without playing old-message sounds. IMAP UID validity and the highest seen UID prevent repeated alerts. Sound is enabled explicitly through the Mailbox button and reactivated by user interaction when the browser requires it. These are in-app alerts, not push notifications when the app is closed.

## Installable PWA

The manifest, PNG/maskable icons and service worker support installing Aibit BD Reporting in a standalone window. The sidebar Install app action invokes the browser's native prompt when available and provides browser-specific instructions otherwise. Each built worker gets an app-build version, and updates wait for an explicit user action or for open windows to close; they do not forcibly reload an unfinished report or email.

Only public static assets and the offline page are cached. Mail responses, attachments, API responses, requests with authorization headers and cross-origin requests are excluded. Offline navigation displays an offline screen; it does not queue email sends or report changes. Mail and report synchronization require an internet connection. Browser checks verify installability in a normal Chrome profile, icon dimensions and offline fallback.

## Runtime and permissions

Reports allow one employee editing session after submission. The employee opens **Edit daily report (one chance)**, saves any changes or attachments during that session, and chooses **Resubmit and lock** to close it permanently. The allowance is stored with the report and enforced by Firestore rules. Administrators cannot grant a second edit. Drafts remain editable before their initial submission.

When upgrading a workspace created before this feature, run `node scripts/firebase-report-edit-upgrade.mjs --account OWNER_EMAIL` before deploying the new rules and frontend. The idempotent upgrade only adds missing edit flags and increments the aggregate revision; it preserves report contents, history, and authoritative submission timestamps. It never resets an existing edit allowance.

Admin target, KPI, and scoring-model mutations are disabled. Historical definitions and assignments remain readable for existing calculations. Company holidays and score overrides are no longer shown in admin settings. On **Uploaded files**, selecting one or more files displays graphs only, with totals or row-weighted averages across every selected file; the raw-row table and original-file download controls have been removed from that page.

Calling-data CSVs with **Owner, Remarks, Status, Response, and Next action item** use five combined attribute filters and record-count graphs on both the uploaded-files page and the report attachment dashboard. The original `Nex Action item` spelling, trailing header spaces, and numbered duplicate columns are supported. Identical values in repeated action columns count once per record. Filters include missing values, ignore case and extra whitespace, and apply across every selected file. Phone numbers are not totaled or averaged for this format.

The calling dashboard contains six graphs: **Call Status** (Status → Number of companies/calls), **Response Analysis** (Response → Number of responses), **Agent Performance** (Owner → Number of calls), **Country-wise Leads** (Company Country → Number of companies), **Follow-up Analysis** (Next Action Item → Number of leads), and **Calling Trend** (Date → Number of calls). The five previous attribute graphs are replaced. Categories appear on X and integer counts on Y; Calling Trend is a chronological line graph. Agent and trend graphs count records with a call status; response and follow-up graphs exclude empty values. Country and status graphs retain an explicit blank category. Dates use the CSV's Date column, support day/month/year and ISO, and never substitute the upload/report date or fill blank dates. Missing or invalid call dates are disclosed. Wide category graphs scroll within their panel.

**Team members → Delete** removes an employee from the team list, sets their workspace access inactive, stops reminders, and revokes native server sessions. Firebase rules immediately deny workspace reads and writes even with an existing authentication token. Historical profiles, reports, original files, and audit attribution are retained. Only employees can be removed; the delete action protects administrator accounts. Removed employees cannot be edited, reset, or reactivated through the web app. This is a retained historical record, not a purge of employee reporting data.

A backup administrator is a separate Firebase Authentication account and workspace administrator. Changing one administrator's password does not change the other's password. The designated recovery account is excluded from member lists, selectors, analytics, and exports by `shared/account-visibility.ts`; its own account label is generic. Stored profiles, authorization, and audit events remain intact, with recovery identity labels used for displayed attribution. This is an interface visibility policy, not a way to conceal the profile from an authorized Firebase administrator. The project owner can provision a new backup using `node scripts/firebase-create-backup-admin.mjs --input PRIVATE_JSON_FILE --account OWNER_EMAIL`: the private JSON supplies `name`, `email`, and `password`; preview first, then add `--apply`. The script refuses an existing email, creates membership and reviewer attribution transactionally, verifies sign-in and actual administrator reads, and never prints the password or tokens. Keep that input outside source control and remove it after provisioning. Backup passwords are never embedded in the website.

The website talks directly to Firebase Authentication and Firestore. Existing SQL scoring calculations run in an in-memory `sql.js` projection of **only the records the signed-in account may read**. Firebase is authoritative; refreshing or closing a browser does not erase data.

- `cadenceProfiles/{authUid}` stores safe membership, employee settings, assignment history, leave, and reflections. Password hashes and sessions are never included. Employees can read their own profile; administrators manage membership. Signing up for Firebase Authentication alone grants no workspace access.
- `cadenceConfig/main` stores shared roles, categories, KPI definitions, calendar settings, scoring models, and a minimal reviewer name directory.
- `cadenceReports/{employeeId_date}` stores one report with its activities, attachment metadata, and feedback. Rules protect ownership, review fields, status transitions, revision numbers, server submission timestamps, and immutable report history. Stale transactions fail instead of overwriting another browser's changes.
- `cadenceFiles/{fileId}/parts` stores private original files and compressed parsed rows in 256 KiB chunks. Upload and removal are atomic with report metadata. Downloads verify SHA-256 hashes and sizes. Files are delivered as browser downloads, with no public file URLs.
- `cadenceNotifications` stores personal reminders and manager review notifications. `cadenceAudit` stores immutable, caller-attributed activity events. The Firebase console retains authentication metadata. Browser-generated audit descriptions reflect client actions; Firebase identity, timestamps, permissions, and immutable report snapshots provide the independent checks.

The old server collections remain denied to all web clients. No Firebase Admin SDK credential is included in the browser bundle. The legacy ignored `.env.render-secret` is unnecessary for this static deployment.

## Changes for the free plan

- The site works independently of this computer. Closing a preview, sleeping the computer, or turning it off does not stop Firebase Hosting.
- Personal daily/weekly/monthly reporting reminders apply to employee accounts. Administrators do not receive these reminders, and old personal report reminders are excluded from their inbox and unread count. Other notifications remain visible. In-app reminders are calculated when an employee opens the workspace or refreshes notifications. There is no unattended background scheduler or SMTP reminder delivery.
- Administrators invite users with an initial password. Password resets use Firebase's email reset link. Login email changes require coordinated Authentication/profile maintenance; the app's edit form keeps the login email read-only.
- CSV, XLSX, and PDF exports are generated in the browser. CSV and XLSX uploads retain parsed-row insights; other supported formats remain downloadable attachments.
- Limits remain 5 MiB/file and 10 attachments/report. Parsed files are limited to 10,000 rows, 50 columns, 16 MiB expanded JSON, and 2 MiB compressed data. Individual report/profile/config documents have an 800 KiB safety limit.
- Spark quotas still apply. Files and their parsed rows share Firestore's free storage quota with the reports. Quota exhaustion can temporarily interrupt service. This is an ongoing cloud deployment, with no guarantee of unlimited free usage or lifetime availability.

## Archived server deployment notes

The notes below describe the earlier server/tunnel implementation. They are retained for reference; the Firebase-only deployment above supersedes them.

## Current no-card route: temporary public preview

Render requested a payment method for this account even with its Free plan selected. No Render service was created and no card was added. The alternative is a temporary Cloudflare Quick Tunnel running from this computer, backed by the migrated Firestore database. It is a preview, not an independent cloud deployment: the computer and both background processes must stay on and connected. No always-on availability is promised. Google billing remains disabled.

Run `npm run build` and then `npm run preview:public` to start it. The official Cloudflare client must exist at `.tools/cloudflared.exe`; the Firebase runtime secret stays in ignored `.env.render-secret`. The startup script prints the real generated URL and stores process information in ignored `.tools/public-preview/processes.json`. It binds the app to loopback and configures its exact HTTPS origin. Logs are in `.tools/public-preview/`. Stop both processes with `npm run preview:stop`. Restarting creates a different public URL; the records and attachments remain in Firestore.

The original local SQLite installation and this Firestore-backed preview are separate data stores after the import. Use the preview for subsequent cloud-backed changes.

The remaining instructions describe the prepared Render route, which can be used only if Render's account requirements are resolved.

This deployment uses a **Render Free web service** for the complete application and the **default Firestore Standard database** in Firebase project `cadence-53781`. Google billing stays disabled. Firebase Cloud Functions and Cloud Storage are not used.

## Data and files

Firestore holds the permanent reporting records, password hashes, sessions, permissions, report revisions, and audit history. Existing SQL calculations and constraints run against a fresh **in-memory SQLite projection** per transaction; there is no persistent SQLite database on the hosting server. A revision document serializes changes across processes. Responses are buffered until Firestore commits. Failed saves cannot return a success response. The cache is used only after checking the authoritative revision and only after a successful commit.

Small attachments are stored in private Firestore documents, split into 256 KiB chunks with a SHA-256 integrity check. The existing 5 MB per-file and 10-files-per-report limits still apply. Original files, parsed spreadsheet data, and other records all count toward the same Firestore storage quota. The server performs ownership checks before any download. Browser clients have no direct Firestore access; `firestore.rules` denies all client reads and writes.

This adapter is intended for a small workspace. It reconstructs the workspace in memory and serializes database operations. Changes are limited to 450 document writes/deletes and a conservative 7 MiB serialized transaction. Large uploads may need to be split. Schema changes require a deliberate data migration; the runtime refuses a mismatched migration fingerprint. Fingerprints normalize line endings so Windows imports and Linux deployments agree.

## Deployment steps

1. Sign in to Firebase with the project owner account: `npx firebase-tools login:add --interactive`.
2. Run `node scripts/firebase-setup.mjs --account OWNER_EMAIL --runtime-key`. This enables the Firestore API, creates the default database in `us-central1` if absent, and creates a runtime service account with `roles/datastore.user`. It never enables billing. Its credential is written only to ignored `.env.render-secret`.
3. Run `npm run build`, `npm test`, and `npm run lint`.
4. Deploy the private Firestore rules and indexing exclusions: `npm run deploy:firebase -- --account OWNER_EMAIL`.
5. Preview the import: `npm run firebase:import -- --account OWNER_EMAIL`. Apply once with `--apply`. The import copies the local accounts, reporting data and files, preserves passwords, and revokes old sessions. It refuses to overwrite existing cloud users/reports. Keep the local database and backups until the deployed app is verified.
6. Push the verified source commit to the existing repository. Create a Render **Free** Node web service from `https://github.com/Ahmar765/Reporting-System` with `render.yaml` or equivalent settings. Build: `npm ci --include=dev && npm run build`. Start: `npm run start:hosted`. Health check: `/api/health`.
7. Set Render's secret `FIREBASE_SERVICE_ACCOUNT` to the JSON value in `.env.render-secret`. Never commit this file or paste the value into chat. `RENDER_EXTERNAL_URL` supplies the HTTPS application origin automatically. For a custom domain, set `APP_ORIGIN` explicitly.
8. Verify `/api/health`, anonymous access rejection, HTTPS login, and downloads before sharing the URL. Existing users sign in with their previous credentials.

## Free-plan limits

- Render Free services sleep after inactivity. Cold starts can take time. Reminder processing runs only while the process is awake and catches up on restart; this is not an always-on scheduled service. No keep-alive workaround is configured.
- Hosted email delivery is not enabled. In-app reminder records continue to work; external SMTP credentials were not supplied.
- Firestore Spark includes 1 GiB of stored data, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day, and 10 GiB/month of outbound transfer. With billing disabled, quota exhaustion can interrupt service. Attachments share those quotas with reporting records.
- Keep one Render instance. The transaction guard also protects against overlapping deploys. For a larger workspace, replace the projection adapter with indexed entity-specific Firestore access.
- Attachment writes are staged before their metadata commit; failed metadata commits trigger cleanup. An abrupt process termination or exhausted deletion quota may leave inaccessible orphan chunks that require administrative cleanup.

Official references: [Render Free](https://render.com/docs/free), [Firestore free quotas](https://firebase.google.com/docs/firestore/quotas), [Cloud Storage billing requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).
