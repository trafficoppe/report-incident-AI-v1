# P‑11 release prerequisite: incident destination

The current incident form expects the named tab `รายงานเหตุการณ์`. The Apps Script editor's original submission path resolves the first tab instead. Do not deploy P‑11 on top of positional routing or infer a report date from the contents of another tab.

1. Validate that the deployed baseline and editable Apps Script source are equivalent except for intentionally reviewed changes. Keep the separate email change out of this release unless separately reviewed. Do not deploy the entire editable project's unreviewed changes.
2. In an isolated copy of the submission workflow backed only by synthetic fixtures, use `P11IncidentDestination.gs` and replace only `SpreadsheetApp.openById(SHEET_ID).getSheets()[0]` with `p11IncidentSheet_(SpreadsheetApp.openById(SHEET_ID), expectedSheetId)` (the numeric ID of the **synthetic** tab for tests). Leave chat, AI, photos, legacy notification recipients, row data and receipt shape untouched. In particular retain the response's `incidentId` key.
3. Put a decoy tab first and submit a synthetic legacy report; verify exactly one new record in the named tab and none elsewhere. In test runs stub all email, AI, image and external calls. Check rollback and confirm failures do not route to another tab.
4. Release the destination correction separately only after the integrated check. Use the verified production tab ID with the same label; do not move historical rows as part of deployment. Reconcile older misplaced records separately by exact incident ID; preserve timestamp, incident ID and source evidence without replaying any alerts.
5. Release form inputs and supplemental writer together after testing optional questions, stable legacy payload, and verified P‑11 receipt. Only approved structured status summaries belong in the existing workbook; identifying and investigation evidence stays in the restricted follow-up project. Keep legacy intake independent of supplemental errors.

Run `node tests/p11/destination.test.js` to check the selector independently. This is not an end-to-end release test.
