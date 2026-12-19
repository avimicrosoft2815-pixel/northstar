# Runbook — credential & connector revocation

1. In the vault, revoke/rotate the credential; then mark the connectorinstallation `revoked`.
2. Stop sync jobs, invalidate approvals whose sources changed, and block retrieval (fail closed).
3. Tombstone derived data per DATA_MAP; verify deletion asynchronously and surface status to the user.
4. Reconnect requires fresh OAuth consent with least-privilege scopes — old tokens never resume.
5. Audit event records actor, resource id, policy version, outcome digest (never the secret itself).
