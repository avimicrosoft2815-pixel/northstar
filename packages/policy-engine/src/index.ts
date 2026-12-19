import type { JobState, PermissionState } from "@northstar/contracts";

/**
 * Deterministic policy & capability broker.
 * The model may propose; only these rules decide. Pure functions, no I/O,
 * so every decision is unit-testable and reproducible in the receipt.
 */

export interface PermissionObservation {
  sourceId: string;
  state: PermissionState;
  /** Epoch ms of the last successful connector permission check. */
  checkedAt: number;
}

export interface AccessDecision {
  sourceId: string;
  allowed: boolean;
  reason: string;
}

/**
 * Fail-closed permission freshness check.
 * `stale`, `revoked` and `unknown` never pass, and a `verified_current`
 * observation older than `maxAgeMs` is treated as stale.
 */
export function evaluateAccess(obs: PermissionObservation, now: number, maxAgeMs: number): AccessDecision {
  const base = { sourceId: obs.sourceId };
  if (obs.state === "revoked") return { ...base, allowed: false, reason: "revoked: connector grant was revoked or access check failed" };
  if (obs.state === "unknown") return { ...base, allowed: false, reason: "unknown: permission state cannot be proven — failing closed" };
  if (obs.state === "stale") return { ...base, allowed: false, reason: "stale: source permission state exceeds the approved freshness window" };
  const ageMs = now - obs.checkedAt;
  if (ageMs < 0) return { ...base, allowed: false, reason: "invalid: permission check timestamp is in the future" };
  if (ageMs > maxAgeMs) {
    return { ...base, allowed: false, reason: `stale: last permission check ${Math.round(ageMs / 3600000)}h ago exceeds max age ${Math.round(maxAgeMs / 3600000)}h` };
  }
  return { ...base, allowed: true, reason: "verified_current within freshness window" };
}

export function evaluateAllAccess(
  observations: readonly PermissionObservation[],
  now: number,
  maxAgeMs: number,
): Map<string, AccessDecision> {
  const out = new Map<string, AccessDecision>();
  for (const o of observations) out.set(o.sourceId, evaluateAccess(o, now, maxAgeMs));
  return out;
}

/** Lexical path normalization. Returns null for anything unsafe (absolute escape, `..` above root, backslash tricks, NUL). */
export function normalizeRepoPath(input: string): string | null {
  if (!input || input.includes("\0") || input.includes("\\")) return null;
  if (input.startsWith("/") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input)) return null;
  const parts: string[] = [];
  for (const seg of input.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (parts.length === 0) return null;
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return parts.join("/");
}

export function isWithinRoot(candidate: string, root: string): boolean {
  const c = normalizeRepoPath(candidate);
  const r = normalizeRepoPath(root);
  if (c === null || r === null) return false;
  return c === r || c.startsWith(r + "/");
}

export interface CapabilityPolicy {
  allowedCommandPrefixes: readonly string[];
  deniedPaths: readonly string[];
  allowedNetworkHosts: readonly string[];
  maxRuntimeSec: number;
}

export const DEFAULT_CAPABILITY_POLICY: CapabilityPolicy = {
  allowedCommandPrefixes: ["npm test", "npm run test", "npm run lint", "npx tsc", "git diff", "git status"],
  deniedPaths: [".github/workflows", ".env", "secrets", "infra"],
  allowedNetworkHosts: [],
  maxRuntimeSec: 1200,
};

export interface CapabilityDecision {
  allowed: boolean;
  deniedReasons: string[];
  checked: { writableRoots: string[]; commands: string[]; networkDestinations: string[]; maxRuntimeSec: number };
}

/** Each requested capability is checked item-by-item; the request as a whole is allowed only if every item passes. */
export function decideCapabilities(
  request: {
    writableRoots: readonly string[];
    commands: readonly string[];
    networkDestinations: readonly string[];
    maxRuntimeSec: number;
  },
  policy: CapabilityPolicy = DEFAULT_CAPABILITY_POLICY,
): CapabilityDecision {
  const denied: string[] = [];
  const roots: string[] = [];
  for (const root of request.writableRoots) {
    const n = normalizeRepoPath(root);
    if (n === null || n === "") { denied.push(`writable root rejected (unsafe path): ${root}`); continue; }
    const deniedHit = policy.deniedPaths.some((d) => isWithinRoot(n, d) || isWithinRoot(d, n) && n === d);
    if (policy.deniedPaths.includes(n)) { denied.push(`writable root is policy-denied: ${root}`); continue; }
    void deniedHit;
    roots.push(n);
  }
  const commands: string[] = [];
  for (const cmd of request.commands) {
    const ok = policy.allowedCommandPrefixes.some((p) => cmd === p || cmd.startsWith(p + " "));
    if (!ok) { denied.push(`command not on allowlist: ${cmd}`); continue; }
    commands.push(cmd);
  }
  const nets: string[] = [];
  for (const host of request.networkDestinations) {
    if (!policy.allowedNetworkHosts.includes(host)) { denied.push(`network destination not allowlisted: ${host}`); continue; }
    nets.push(host);
  }
  if (request.maxRuntimeSec > policy.maxRuntimeSec) denied.push(`maxRuntimeSec ${request.maxRuntimeSec} exceeds policy cap ${policy.maxRuntimeSec}`);
  if (request.maxRuntimeSec < 1) denied.push("maxRuntimeSec must be >= 1");
  return {
    allowed: denied.length === 0,
    deniedReasons: denied,
    checked: { writableRoots: roots, commands, networkDestinations: nets, maxRuntimeSec: request.maxRuntimeSec },
  };
}

/* ---------------- Approval binding ---------------- */

export interface Approval {
  id: string;
  planId: string;
  planDigest: string;
  capabilityDigest: string;
  policyVersion: string;
  approvedBy: string;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
}

/** FNV-1a 32-bit — demo-scope digest for binding (receipt-grade hashing uses SHA-256 in the app layer). */
export function digestString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function capabilityDigest(req: { writableRoots: readonly string[]; commands: readonly string[]; networkDestinations: readonly string[]; maxRuntimeSec: number }): string {
  return digestString(JSON.stringify({
    r: [...req.writableRoots].sort(), c: [...req.commands].sort(),
    n: [...req.networkDestinations].sort(), t: req.maxRuntimeSec,
  }));
}

export function bindApproval(input: {
  planId: string; planDigest: string; capability: Parameters<typeof capabilityDigest>[0];
  policyVersion: string; approvedBy: string; now: number; ttlMs: number;
}): Approval {
  const cap = capabilityDigest(input.capability);
  return {
    id: `appr_${digestString(input.planId + input.planDigest + cap + String(input.now)).slice(0, 10)}`,
    planId: input.planId,
    planDigest: input.planDigest,
    capabilityDigest: cap,
    policyVersion: input.policyVersion,
    approvedBy: input.approvedBy,
    createdAt: input.now,
    expiresAt: input.now + input.ttlMs,
    revokedAt: null,
  };
}

export interface ApprovalValidation { valid: boolean; reasons: string[] }

/** Any material change — plan, scope, policy, expiry, revocation — invalidates the approval. */
export function validateApproval(
  approval: Approval,
  current: { planDigest: string; capabilityDigest: string; policyVersion: string; now: number },
): ApprovalValidation {
  const reasons: string[] = [];
  if (approval.revokedAt !== null) reasons.push("approval has been revoked");
  if (current.now >= approval.expiresAt) reasons.push("approval has expired");
  if (approval.planDigest !== current.planDigest) reasons.push("plan changed since approval — approval invalidated");
  if (approval.capabilityDigest !== current.capabilityDigest) reasons.push("capability scope changed since approval — approval invalidated");
  if (approval.policyVersion !== current.policyVersion) reasons.push("policy version changed since approval");
  return { valid: reasons.length === 0, reasons };
}

/* ---------------- Job state machine ---------------- */

const TRANSITIONS: Record<JobState, readonly JobState[]> = {
  created: ["queued", "cancelled", "policy_blocked"],
  queued: ["planning", "cancel_requested", "cancelled", "policy_blocked"],
  planning: ["awaiting_approval", "failed", "cancel_requested", "policy_blocked"],
  awaiting_approval: ["authorized", "cancel_requested", "expired", "failed"],
  authorized: ["preparing_sandbox", "cancel_requested", "expired", "policy_blocked"],
  preparing_sandbox: ["executing", "failed", "cancel_requested", "policy_blocked"],
  executing: ["validating", "failed", "cancel_requested"],
  validating: ["review_ready", "failed", "cancel_requested"],
  review_ready: [],
  cancel_requested: ["cancelled", "failed"],
  cancelled: [],
  failed: [],
  expired: [],
  policy_blocked: [],
};

export function allowedTransitions(state: JobState): readonly JobState[] {
  return TRANSITIONS[state];
}

export function transition(state: JobState, next: JobState): { ok: boolean; from: JobState; to: JobState; reason: string } {
  if (TRANSITIONS[state].includes(next)) return { ok: true, from: state, to: next, reason: "ok" };
  return { ok: false, from: state, to: next, reason: `illegal transition ${state} -> ${next}` };
}

/** Re-authorization gate before execution: approval, capabilities and every source permission must be fresh *now*. */
export function canExecute(input: {
  approvalValid: boolean;
  capabilitiesAllowed: boolean;
  access: readonly AccessDecision[];
}): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.approvalValid) reasons.push("approval is missing, expired or out of scope");
  if (!input.capabilitiesAllowed) reasons.push("capability request denied by policy");
  for (const a of input.access) if (!a.allowed) reasons.push(`source ${a.sourceId}: ${a.reason}`);
  return { allowed: reasons.length === 0, reasons };
}
