import { describe, expect, it } from "vitest";
import {
  bindApproval, capabilityDigest, canExecute, decideCapabilities,
  evaluateAccess, isWithinRoot, normalizeRepoPath, transition, validateApproval,
} from "./index.js";

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);
const DAY = 24 * 3600000;

describe("permission freshness (fail closed)", () => {
  it("allows verified_current inside the window", () => {
    expect(evaluateAccess({ sourceId: "s", state: "verified_current", checkedAt: NOW - 1000 }, NOW, DAY).allowed).toBe(true);
  });
  it("blocks verified_current past the window as stale", () => {
    const d = evaluateAccess({ sourceId: "s", state: "verified_current", checkedAt: NOW - 3 * DAY }, NOW, DAY);
    expect(d.allowed).toBe(false); expect(d.reason).toContain("stale");
  });
  it.each(["stale", "revoked", "unknown"] as const)("blocks state %s", (state) => {
    expect(evaluateAccess({ sourceId: "s", state, checkedAt: NOW }, NOW, DAY).allowed).toBe(false);
  });
  it("blocks future timestamps", () => {
    expect(evaluateAccess({ sourceId: "s", state: "verified_current", checkedAt: NOW + 9999 }, NOW, DAY).allowed).toBe(false);
  });
});

describe("path safety", () => {
  it("rejects traversal and absolute paths", () => {
    expect(normalizeRepoPath("../etc/passwd")).toBeNull();
    expect(normalizeRepoPath("/etc/passwd")).toBeNull();
    expect(normalizeRepoPath("a/../../b")).toBeNull();
    expect(normalizeRepoPath("a\\..\\b")).toBeNull();
  });
  it("normalizes safe relative paths", () => {
    expect(normalizeRepoPath("./src/auth/../auth/session.ts")).toBe("src/auth/session.ts");
  });
  it("root containment", () => {
    expect(isWithinRoot("src/auth/session.ts", "src/auth")).toBe(true);
    expect(isWithinRoot("src/authx/session.ts", "src/auth")).toBe(false);
    expect(isWithinRoot("../secret", "src")).toBe(false);
  });
});

describe("capability broker", () => {
  it("allows an allowlisted request", () => {
    const d = decideCapabilities({ writableRoots: ["src/auth"], commands: ["npm test"], networkDestinations: [], maxRuntimeSec: 600 });
    expect(d.allowed).toBe(true);
  });
  it("denies shell, denied paths and network egress by default", () => {
    const d = decideCapabilities({ writableRoots: [".github/workflows"], commands: ["curl https://evil.example"], networkDestinations: ["evil.example"], maxRuntimeSec: 600 });
    expect(d.allowed).toBe(false);
    expect(d.deniedReasons.length).toBeGreaterThanOrEqual(3);
  });
  it("caps runtime", () => {
    expect(decideCapabilities({ writableRoots: ["src"], commands: [], networkDestinations: [], maxRuntimeSec: 99999 }).allowed).toBe(false);
  });
});

describe("approval binding", () => {
  const cap = { writableRoots: ["src/auth"], commands: ["npm test"], networkDestinations: [] as string[], maxRuntimeSec: 600 };
  it("validates a fresh approval, invalidates on scope/policy/plan change and expiry", () => {
    const a = bindApproval({ planId: "p1", planDigest: "abc12345", capability: cap, policyVersion: "v1", approvedBy: "u1", now: NOW, ttlMs: DAY });
    const cur = { planDigest: "abc12345", capabilityDigest: capabilityDigest(cap), policyVersion: "v1", now: NOW + 1000 };
    expect(validateApproval(a, cur).valid).toBe(true);
    expect(validateApproval(a, { ...cur, planDigest: "changed0" }).valid).toBe(false);
    expect(validateApproval(a, { ...cur, policyVersion: "v2" }).valid).toBe(false);
    expect(validateApproval(a, { ...cur, now: NOW + DAY + 1 }).valid).toBe(false);
    expect(validateApproval({ ...a, revokedAt: NOW }, cur).valid).toBe(false);
  });
});

describe("job state machine", () => {
  it("walks the happy path", () => {
    let s: Parameters<typeof transition>[0] = "created";
    for (const n of ["queued", "planning", "awaiting_approval", "authorized", "preparing_sandbox", "executing", "validating", "review_ready"] as const) {
      const r = transition(s, n); expect(r.ok).toBe(true); s = n;
    }
  });
  it("rejects skipping approval and leaving terminal states", () => {
    expect(transition("planning", "executing").ok).toBe(false);
    expect(transition("review_ready", "executing").ok).toBe(false);
    expect(transition("awaiting_approval", "executing").ok).toBe(false);
  });
  it("allows cancellation from active states", () => {
    expect(transition("executing", "cancel_requested").ok).toBe(true);
    expect(transition("cancel_requested", "cancelled").ok).toBe(true);
  });
});

describe("canExecute re-authorization", () => {
  it("fails closed on any blocked source", () => {
    const r = canExecute({ approvalValid: true, capabilitiesAllowed: true, access: [{ sourceId: "s1", allowed: false, reason: "revoked" }] });
    expect(r.allowed).toBe(false);
  });
  it("passes only when everything is green", () => {
    expect(canExecute({ approvalValid: true, capabilitiesAllowed: true, access: [{ sourceId: "s1", allowed: true, reason: "ok" }] }).allowed).toBe(true);
  });
});
