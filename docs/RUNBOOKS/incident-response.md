# Runbook — incident response (planned operations)

1. Declare severity (data exposure > wrong-answer/citation integrity > availability > cosmetic).
2. Freeze writes: disable job dispatch / revoke approval-issuing path before debugging.
3. Preserve audit events + receipts (append-only); never edit history to “fix” an incident.
4. Rotate affected credentials via the vault; revoke connector grants if token compromise is suspected.
5. Communicate: affected tenants, time window, data classes (by digest/id, never raw content in tickets).
6. Recovery requires: root cause, tenant-boundary test added, restore/replay drill if data touched.
