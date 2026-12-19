# Runbook — backup restore & deletion verification

1. Restore encrypted backup to staging first; run migrations + tenant-boundary tests.
2. Replay deletion tombstones after restore so deleted tenant data cannot reappear.
3. Rebuild derived indexes from versioned sources; verify citation resolution on the golden corpus.
4. Exercise at a defined interval; record RTO/RPO from the drill (no invented numbers in docs).
5. Deletion verification job: confirm blobs, indexes, caches and vectors are gone; keep only the
   lawful minimal audit event the retention policy allows.
