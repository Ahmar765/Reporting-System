# Sales CRM

Open **Sales CRM** in the Cadence sidebar. It shares the existing account and visual design, while keeping sales permissions separate from access to employee reports.

## Included

- **Lead board:** New, Contacted, Proposal sent, Won and Lost. Drag cards on desktop or use the stage buttons on the record page. Track deal values in USD, interest level, ownership and follow-up tasks.
- **Prospects:** manual records, rule-based qualification with reasons, tiers A–D, market/seniority/service fit, and outreach stages. Move a prospect to the lead board without losing its ID, history, notes or tasks.
- **Contact workspace:** editable personalized templates, LinkedIn/website links, email drafts, WhatsApp app/Web drafts with recorded consent, call/meeting notes and immutable activity events. Opening or copying a draft does not count as contact. Use **I sent it — log contact** after sending externally.
- **Tasks:** create dated follow-ups, edit, complete, reopen and delete; My tasks/Everyone views group Late, Today, Coming up and Done. Open tasks follow the record owner when reassigned. Managers can assign the record; tasks inherit that owner.
- **Imports:** CSV/XLSX/XLS, up to 5 MB and 5,000 rows per file, with header detection, preview, validation errors and duplicate merging. Files are read in the browser; only normalized CRM fields are saved. Existing prospect stage, owner, notes, consent and tasks remain intact; converted leads and archived records are skipped. Batches contain eight records, with progress and safe retries after partial completion.
- **Search and filters:** channel, source, owner, stage, heat, qualification, geography, industry, connection, follower/visitor information, contact recency, open tasks and alerts. Filters use OR within a row and AND between rows. CSV exports use the filtered records and protect spreadsheet formula-like values.
- **Sales analytics:** current pipeline, won value, closed-deal win rate, logged contacts and stage/channel/owner breakdowns. Optional date filters select record creation dates, not historical snapshots. Contacts are lifetime totals for the selected records. No CRM activities are added to KPI scores automatically.
- **Settings:** administrators edit message templates and alert thresholds, with a change note and version history. Load an old version and save to restore it as a new version. Managers can inspect settings.
- **Archiving:** administrators can archive and restore records; historical activity is retained. Archived records are excluded from normal lists and analytics and can be shown using **Show archived**.

Calculator integration, website visitor tracking, proposal generation, NDAs, pricing, packages and payment plans are outside this change. The “Proposal sent” column only tracks a proposal sent outside Cadence.

## Roles

| CRM role | Permissions |
| --- | --- |
| Administrator | All CRM records, settings, archive/restore, role assignment |
| Manager | All CRM records, imports, owner assignment, tasks, contact logging; read settings |
| Sales | Own and unassigned records; working an unassigned record claims it; no imports, role changes or settings changes |
| Viewer | Read-only CRM records, task and sales analytics views |

Existing reporting administrators remain CRM administrators. Other active employees initially use Sales access. Assign Manager/Sales/Viewer in **CRM settings → CRM permissions**. A CRM manager remains an employee for reporting permissions and cannot read another employee’s private reports. Inactive/deleted accounts lose CRM access through the existing authentication/profile checks.

## Persistence and concurrency

The local server uses migration **008_crm.sql**, with transactional CRM state in SQLite and existing audit events. The legacy hosted-server adapter retains this table through its existing database transport.

The Firebase Spark app uses separate `cadenceCrmPeople`, `cadenceCrmRecords` and `cadenceCrmSettings` collections. Each record has an append-only `events` subcollection; configuration versions have a `history` subcollection. The minimal sales roster contains only the workspace ID, Firebase UID, name, active flag and CRM role. An administrator opening CRM synchronizes names and account status from reporting profiles.

Changes require record/config versions. Firestore transactions reject concurrent overwrites, and security rules independently enforce scope, roles and atomic history. Bulk actions are limited to eight records to remain within Firestore rule access limits. CRM alerts update on open/refresh; they are not unattended email or push notifications.

## Build and verification

Run `npm run build` for the local server. Run `npm run build:firebase` to prepare the Firebase Hosting bundle. Deploy the Hosting bundle **and** `firestore.rules` together for the hosted CRM; a static bundle alone cannot access the new collections. No live deployment is performed by building.

Checks:

```text
npm test
npm run lint
npm run build
npm run test:e2e
node scripts/test-firebase.mjs --integration
npm run build:firebase
```

The CRM tests cover ownership, role isolation from reporting, stale edits, consent, task completion, imports, conversion, settings versions and archive/restore. Browser tests exercise the complete workflow and 320/768/1024/1440 pixel layouts. Firebase integration runs real client SDK operations against local Auth/Firestore emulators with the actual security rules; it uses fixture accounts only.
