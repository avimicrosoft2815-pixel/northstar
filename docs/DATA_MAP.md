# Data map (conceptual model → lifecycle)

| Type | Tenant-owned | ACL semantics | Retention / deletion | Enters model context? | In logs? |
|---|---|---|---|---|---|
| Organization / Workspace / Membership | org | role-based (owner/admin/member/viewer) | org deletion cascades; minimal audit retained per policy | no | ids only |
| ConnectorInstallation | org | scopes recorded; secret = vault ref only | revoke → stop sync → tombstones | no | never tokens |
| RepositorySource / Artifact / ArtifactVersion / SourceSpan | workspace | permission observation + freshness per source; fail-closed | tombstone → blobs/index/cache deleted → verified | spans only, permission-filtered | digests only |
| Question / Answer / Citation | workspace+user | requested by authorized user; snapshot of policy | retention profile; exportable | query + retrieved spans (budgeted) | digests |
| WorkPlan / Approval | workspace | approval binds plan+capability digests, policy version, expiry | expired/revoked retained as audit | no (plan text as task input) | ids/digests |
| AgentJob / ToolInvocation / SandboxRun | workspace | capability token scoped to job | logs → object store SSE-KMS, lifecycle expiry | tool outputs budgeted/redacted | redacted summaries |
| Patch / ValidationRun / Receipt | workspace | reviewer disposition recorded | artifacts private S3; receipt exportable | diff when reviewing | digests/results |
| AuditEvent | org | append-only; no tenant-admin mutation | longest lawful retention | no | n/a (is the log) |

Encryption: TLS everywhere; at-rest via managed KMS; backups encrypted with restore drills and
tombstone replay. Derived data (indexes, vectors, graph) is rebuildable from versioned sources
and is deleted with them — never the system of record.
