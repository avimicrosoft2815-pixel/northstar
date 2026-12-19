import { describe, expect, it } from "vitest";
import { DEMO_NOW, DEMO_OBSERVATIONS, DEMO_QUESTIONS, DEMO_SPANS, MAX_PERMISSION_AGE_MS } from "@northstar/test-fixtures";
import {
  answerDisposition, coverageReport, monotoneCubicTrack, mulberry32,
  retrieve, smoothstep, validateClaims, type SourceSpan,
} from "./index.js";

const spansById = new Map(DEMO_SPANS.map((s) => [s.id, s as SourceSpan]));
const opts = { now: DEMO_NOW, maxAgeMs: MAX_PERMISSION_AGE_MS };

describe("retrieval is authorization-first", () => {
  it("excludes stale doc and revoked config before ranking", () => {
    const { ranked, excluded } = retrieve("token rotation grace period checkout flag", DEMO_SPANS, DEMO_OBSERVATIONS, opts);
    const excludedIds = excluded.map((e) => e.span.id);
    expect(excludedIds).toContain("span-doc-grace");
    expect(excludedIds).toContain("span-flag-checkout");
    expect(ranked.every((r) => !["span-doc-grace", "span-flag-checkout"].includes(r.span.id))).toBe(true);
  });
  it("ranks exact symbol matches first", () => {
    const { ranked } = retrieve("rotateToken refreshSession", DEMO_SPANS, DEMO_OBSERVATIONS, opts);
    expect(ranked[0]?.score).toBeGreaterThanOrEqual(3);
  });
});

describe("citation validation", () => {
  it("supports the session question, flags the retry claim conflicting", () => {
    const q = DEMO_QUESTIONS.find((x) => x.id === "q-session")!;
    const v = validateClaims(q.claims, spansById, DEMO_OBSERVATIONS, opts);
    expect(v.map((x) => x.status)).toEqual(["supported", "supported", "conflicting"]);
    expect(answerDisposition(v)).toBe("partial");
  });
  it("marks stale-source claim stale and abstains", () => {
    const q = DEMO_QUESTIONS.find((x) => x.id === "q-grace")!;
    const v = validateClaims(q.claims, spansById, DEMO_OBSERVATIONS, opts);
    expect(v[0]?.status).toBe("stale");
    expect(answerDisposition(v)).toBe("abstain");
  });
  it("blocks revoked-source claim and abstains", () => {
    const q = DEMO_QUESTIONS.find((x) => x.id === "q-flag")!;
    const v = validateClaims(q.claims, spansById, DEMO_OBSERVATIONS, opts);
    expect(v[0]?.status).toBe("stale");
    expect(answerDisposition(v)).toBe("abstain");
  });
  it("never upgrades unsupported or dangling citations", () => {
    const v = validateClaims([
      { id: "x1", text: "no cites", citationSpanIds: [], declared: "full" },
      { id: "x2", text: "dangling", citationSpanIds: ["span-missing"], declared: "full" },
    ], spansById, DEMO_OBSERVATIONS, opts);
    expect(v.map((x) => x.status)).toEqual(["unsupported", "unverified"]);
  });
});

describe("coverage gate reports gaps, does not declare correctness", () => {
  const base = {
    criteria: [
      { id: "AC-1", text: "reject previous", evidenceSpanIds: ["span-session-refresh"] },
      { id: "AC-2", text: "audit record", evidenceSpanIds: ["span-session-audit"] },
      { id: "AC-3", text: "tests pass", evidenceSpanIds: ["span-doc-grace"] },
    ],
    changes: [
      { path: "src/auth/session.ts", rationaleCriterionIds: ["AC-1", "AC-2"], summary: "rotate" },
      { path: "src/billing/invoice.ts", rationaleCriterionIds: [], summary: "unrelated" },
    ],
    validations: [
      { id: "v1", label: "unit", criterionIds: ["AC-1"], status: "passed" as const },
      { id: "v2", label: "contract", criterionIds: ["AC-2"], status: "failed" as const },
    ],
    spansById, observations: DEMO_OBSERVATIONS, now: DEMO_NOW, maxAgeMs: MAX_PERMISSION_AGE_MS,
  };
  it("computes coverage and surfaces every gap type", () => {
    const r = coverageReport(base);
    expect(r.coveredCriterionIds).toEqual(["AC-1"]);
    expect(r.coveragePct).toBe(33);
    const kinds = r.gaps.map((g) => g.kind);
    expect(kinds).toContain("failed_validation");
    expect(kinds).toContain("unsupported_criterion"); // AC-3 evidence is stale
    expect(kinds).toContain("unimplemented_criterion"); // AC-3 has no change
    expect(kinds).toContain("missing_validation"); // AC-3
    expect(kinds).toContain("change_without_rationale");
  });
});

describe("story/scene math", () => {
  it("mulberry32 is deterministic", () => {
    const a = mulberry32(42), b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it("smoothstep clamps", () => {
    expect(smoothstep(2, 4, 0)).toBe(0);
    expect(smoothstep(2, 4, 9)).toBe(1);
    expect(smoothstep(2, 4, 3)).toBeCloseTo(0.5);
  });
  it("monotone track hits endpoints, stays in range and is monotone for monotone data", () => {
    const f = monotoneCubicTrack([0, 1, 2, 3], [0, 0.2, 0.9, 1]);
    expect(f(0)).toBeCloseTo(0);
    expect(f(3)).toBeCloseTo(1);
    let prev = -Infinity;
    for (let x = 0; x <= 3.0001; x += 0.1) {
      const y = f(x);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
      prev = y;
    }
    expect(f(99)).toBeCloseTo(1);
    expect(f(-99)).toBeCloseTo(0);
  });
});
