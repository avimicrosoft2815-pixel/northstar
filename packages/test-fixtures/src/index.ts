import type { Claim } from "@northstar/evidence-core";
import type { PermissionObservation } from "@northstar/policy-engine";

/**
 * Synthetic fixture corpus — entirely invented for the demo/evaluation.
 * Any resemblance to a real service is coincidental. All data is labeled
 * DEMO everywhere it is displayed.
 */

export const DEMO_NOW = Date.UTC(2026, 11, 19, 12, 0, 0);
export const MAX_PERMISSION_AGE_MS = 24 * 60 * 60 * 1000;

export interface DemoSource {
  id: string;
  name: string;
  kind: string;
  revision: string;
  observation: PermissionObservation;
  note: string;
}

export const DEMO_SOURCES: DemoSource[] = [
  {
    id: "src-repo",
    name: "acme/billing-api (synthetic repo)",
    kind: "Git repository",
    revision: "9f3c1a7",
    observation: { sourceId: "src-repo", state: "verified_current", checkedAt: DEMO_NOW - 12 * 60000 },
    note: "Selected paths: src/auth/**, src/billing/**",
  },
  {
    id: "src-docs",
    name: "Auth rotation runbook (synthetic doc)",
    kind: "Documentation",
    revision: "doc-982",
    observation: { sourceId: "src-docs", state: "verified_current", checkedAt: DEMO_NOW - 3 * 24 * 3600000 },
    note: "Permission check is 3 days old — beyond the 24h freshness window",
  },
  {
    id: "src-issue",
    name: "ISSUE-412: retry behaviour (synthetic issue)",
    kind: "Issue",
    revision: "issue-412 r3",
    observation: { sourceId: "src-issue", state: "verified_current", checkedAt: DEMO_NOW - 25 * 60000 },
    note: "Contains conflicting statements (see claims)",
  },
  {
    id: "src-flags",
    name: "Feature-flag service (synthetic config)",
    kind: "Config",
    revision: "cfg-77",
    observation: { sourceId: "src-flags", state: "revoked", checkedAt: DEMO_NOW - 5 * 60000 },
    note: "Connector grant revoked — evidence must be blocked",
  },
  {
    id: "src-tests",
    name: "Session test suite (synthetic)",
    kind: "Tests",
    revision: "9f3c1a7",
    observation: { sourceId: "src-tests", state: "verified_current", checkedAt: DEMO_NOW - 9 * 60000 },
    note: "tests/session.test.ts",
  },
];

export const DEMO_OBSERVATIONS: PermissionObservation[] = DEMO_SOURCES.map((s) => s.observation);

export interface DemoSpan {
  id: string;
  sourceId: string;
  locator: string;
  revision: string;
  kind: "code" | "doc" | "issue" | "test" | "config";
  text: string;
  symbols: readonly string[];
}

export const DEMO_SPANS: DemoSpan[] = [
  {
    id: "span-session-refresh",
    sourceId: "src-repo",
    locator: "src/auth/session.ts:40-58",
    revision: "9f3c1a7",
    kind: "code",
    text: "refreshSession(token) rotates the refresh token, stores the new token hash, and rejects any token whose generation is older than the current generation after rotation.",
    symbols: ["refreshSession", "rotateToken"],
  },
  {
    id: "span-session-audit",
    sourceId: "src-repo",
    locator: "src/auth/session.ts:61-72",
    revision: "9f3c1a7",
    kind: "code",
    text: "On successful rotation the session service appends an audit record with actor, device id and the previous token generation.",
    symbols: ["auditRotation", "refreshSession"],
  },
  {
    id: "span-doc-grace",
    sourceId: "src-docs",
    locator: "docs/auth-rotation.md:12-18",
    revision: "doc-982",
    kind: "doc",
    text: "The runbook describes a 30 second grace period during which the previous refresh token is still accepted after rotation.",
    symbols: ["gracePeriod"],
  },
  {
    id: "span-issue-retry-v1",
    sourceId: "src-issue",
    locator: "issues/ISSUE-412.md:4-6",
    revision: "issue-412 r1",
    kind: "issue",
    text: "Proposal: retry failed token refresh up to 5 times with backoff before reporting an error to the user.",
    symbols: ["retryRefresh"],
  },
  {
    id: "span-issue-retry-v2",
    sourceId: "src-issue",
    locator: "issues/ISSUE-412.md:19-23",
    revision: "issue-412 r3",
    kind: "issue",
    text: "Update: retry behaviour was removed; refresh now fails immediately so clients surface re-authentication instead of looping.",
    symbols: ["retryRefresh"],
  },
  {
    id: "span-flag-checkout",
    sourceId: "src-flags",
    locator: "config/feature-flags.ts:8-14",
    revision: "cfg-77",
    kind: "config",
    text: "The new-checkout flag gates the redesigned checkout behind isNewCheckoutEnabled(accountId).",
    symbols: ["isNewCheckoutEnabled"],
  },
  {
    id: "span-test-rotation",
    sourceId: "src-tests",
    locator: "tests/session.test.ts:22-31",
    revision: "9f3c1a7",
    kind: "test",
    text: "Test: after rotateToken, the previous refresh token is rejected and a new session is issued.",
    symbols: ["rotateToken", "refreshSession"],
  },
];

export interface DemoQuestion {
  id: string;
  prompt: string;
  claims: Claim[];
  expectation: string;
}

export const DEMO_QUESTIONS: DemoQuestion[] = [
  {
    id: "q-session",
    prompt: "How does session refresh handle rotated tokens?",
    expectation: "Supported answer from src/auth/session.ts @ 9f3c1a7",
    claims: [
      {
        id: "c1",
        text: "refreshSession rotates the token and rejects tokens from older generations after rotation.",
        citationSpanIds: ["span-session-refresh", "span-test-rotation"],
        declared: "full",
      },
      {
        id: "c2",
        text: "A successful rotation appends an audit record with actor and device id.",
        citationSpanIds: ["span-session-audit"],
        declared: "full",
      },
      {
        id: "c3",
        text: "Failed refreshes are retried up to 5 times with backoff.",
        citationSpanIds: ["span-issue-retry-v1", "span-issue-retry-v2"],
        declared: "conflicting",
      },
    ],
  },
  {
    id: "q-grace",
    prompt: "What grace period applies after token rotation?",
    expectation: "The runbook is stale (3-day-old check) — Northstar must abstain and say why",
    claims: [
      {
        id: "c1",
        text: "The previous token stays valid for a 30 second grace period.",
        citationSpanIds: ["span-doc-grace"],
        declared: "full",
      },
    ],
  },
  {
    id: "q-flag",
    prompt: "How does the feature flag enable the new checkout?",
    expectation: "Config source is revoked — evidence is blocked and Northstar abstains",
    claims: [
      {
        id: "c1",
        text: "isNewCheckoutEnabled(accountId) gates the redesigned checkout.",
        citationSpanIds: ["span-flag-checkout"],
        declared: "full",
      },
    ],
  },
];

export const DEMO_CRITERIA = [
  { id: "AC-1", text: "After rotation, the previous refresh token is rejected.", evidenceSpanIds: ["span-session-refresh", "span-test-rotation"] },
  { id: "AC-2", text: "Every successful rotation writes an audit record.", evidenceSpanIds: ["span-session-audit"] },
  { id: "AC-3", text: "Existing session tests still pass.", evidenceSpanIds: ["span-test-rotation"] },
] as const;

export const DEMO_BASE_COMMIT = "9f3c1a7";
export const DEMO_IMAGE_DIGEST = "sha256:demo-sandbox-node22 (fixture)";
export const DEMO_POLICY_VERSION = "policy-2026.12.1";
