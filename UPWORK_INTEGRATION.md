# Upwork API connections removed

The recent Upwork API connection feature was removed at the user's request. Cadence has no account-connection settings, API-credential forms, connected-account selectors or external account-metadata requests. Existing daily reporting, repeated Upwork job entries, My bids, employee follow-up editing, administrator job tables and graphs remain available.

The previous gateway and OAuth callback return HTTP 410 for all requests. The retired Worker makes no outbound requests, accepts no credentials and does not access the private store. Run node scripts/retire-upwork-accounts.mjs to deploy or verify that disabled endpoint. There is no activation or secret-provisioning code in the deployment script.

Migration 012 and the optional upwork_account_id compatibility field remain so existing report records and immutable history can load without destructive database changes. Report edits preserve historical references without accepting new account selections. The inactive private Cloudflare namespace and encrypted records are retained; this rollback does not delete saved data or revoke grants in Upwork.
