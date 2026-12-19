import type { ClaimStatus } from "@northstar/contracts";
import { evaluateAccess, type PermissionObservation } from "@northstar/policy-engine";

/**
 * Evidence core: deterministic retrieval, citation validation and
 * evidence-to-change coverage. No model calls — these rules decide what
 * may be shown as supported, and they abstain instead of guessing.
 */

export interface SourceSpan {
  id: string;
  sourceId: string;
  /** e.g. "src/auth/session.ts:40-58" or "docs/auth-rotation.md#grace-period" */
  locator: string;
  revision: string;
  kind: "code" | "doc" | "issue" | "test" | "config";
  text: string;
  symbols: readonly string[];
}

export interface RankedSpan {
  span: SourceSpan;
  score: number;
  matchedTerms: string[];
}

export interface ExcludedSpan {
  span: SourceSpan;
  reason: string;
}

const STOPWORDS = new Set([
  "the", "a", "an", "is", "are", "does", "do", "how", "what", "when", "where",
  "in", "on", "of", "to", "for", "and", "or", "it", "this", "that", "an",
]);

export function tokenize(text: string): string[] {
  const out = text.toLowerCase().match(/[a-z0-9][a-z0-9_.-]{1,}/g) ?? [];
  return out.filter((t) => !STOPWORDS.has(t) && t.length > 1);
}

/**
 * Authorization-first retrieval: spans whose source permission is not
 * currently verified are excluded *before* ranking, with a reason.
 * Ranking is deterministic lexical + exact-symbol matching (no embeddings
 * in this slice — hybrid ranking is a measured Phase C task).
 */
export function retrieve(
  query: string,
  spans: readonly SourceSpan[],
  observations: readonly PermissionObservation[],
  opts: { now: number; maxAgeMs: number; limit?: number; minScore?: number },
): { ranked: RankedSpan[]; excluded: ExcludedSpan[] } {
  const access = new Map(observations.map((o) => [o.sourceId, evaluateAccess(o, opts.now, opts.maxAgeMs)]));
  const terms = [...new Set(tokenize(query))];
  const limit = opts.limit ?? 5;
  const minScore = opts.minScore ?? 1;
  const ranked: RankedSpan[] = [];
  const excluded: ExcludedSpan[] = [];
  for (const span of spans) {
    const decision = access.get(span.sourceId);
    if (!decision || !decision.allowed) {
      excluded.push({ span, reason: decision ? decision.reason : "unknown: no permission observation for source" });
      continue;
    }
    const haystack = new Set(tokenize(`${span.text} ${span.symbols.join(" ")} ${span.locator}`));
    const matched = terms.filter((t) => haystack.has(t));
    let score = matched.length;
    // Exact identifier / symbol match is the strongest code-search signal.
    for (const sym of span.symbols) {
      if (terms.includes(sym.toLowerCase())) score += 3;
    }
    if (score >= minScore) ranked.push({ span, score, matchedTerms: matched });
  }
  ranked.sort((a, b) => b.score - a.score || a.span.locator.localeCompare(b.span.locator));
  return { ranked: ranked.slice(0, limit), excluded };
}

/* ---------------- Citation validation ---------------- */

export interface Claim {
  id: string;
  text: string;
  citationSpanIds: readonly string[];
  /** Author-declared support level, re-checked by the validator. */
  declared: "full" | "partial" | "conflicting";
}

export interface ValidatedClaim {
  claim: Claim;
  status: ClaimStatus;
  reasons: string[];
  resolvedSpanIds: string[];
}

/**
 * Claim-level citation checking. Statuses: supported, partially_supported,
 * conflicting, stale, unverified, unsupported. Unsupported is never
 * quietly upgraded.
 */
export function validateClaims(
  claims: readonly Claim[],
  spansById: ReadonlyMap<string, SourceSpan>,
  observations: readonly PermissionObservation[],
  opts: { now: number; maxAgeMs: number },
): ValidatedClaim[] {
  const access = new Map(observations.map((o) => [o.sourceId, evaluateAccess(o, opts.now, opts.maxAgeMs)]));
  return claims.map((claim) => {
    const reasons: string[] = [];
    if (claim.citationSpanIds.length === 0) {
      return { claim, status: "unsupported" as ClaimStatus, reasons: ["no citations attached"], resolvedSpanIds: [] };
    }
    const resolved: string[] = [];
    let validCount = 0;
    let staleCount = 0;
    for (const id of claim.citationSpanIds) {
      const span = spansById.get(id);
      if (!span) { reasons.push(`citation ${id} does not resolve to a stored source span`); continue; }
      resolved.push(id);
      const d = access.get(span.sourceId);
      if (!d || !d.allowed) {
        staleCount++;
        reasons.push(`citation ${span.locator} blocked: ${d ? d.reason : "no permission observation"}`);
      } else validCount++;
    }
    if (resolved.length === 0) return { claim, status: "unverified" as ClaimStatus, reasons, resolvedSpanIds: resolved };
    if (validCount === 0) return { claim, status: "stale" as ClaimStatus, reasons, resolvedSpanIds: resolved };
    if (claim.declared === "conflicting") {
      return { claim, status: "conflicting" as ClaimStatus, reasons: [...reasons, "sources disagree — surfaced, not synthesized away"], resolvedSpanIds: resolved };
    }
    if (staleCount > 0 || claim.declared === "partial") {
      return { claim, status: "partially_supported" as ClaimStatus, reasons: [...reasons, "only part of the cited evidence is currently usable"], resolvedSpanIds: resolved };
    }
    return { claim, status: "supported" as ClaimStatus, reasons, resolvedSpanIds: resolved };
  });
}

/**
 * Overall answer disposition. The product abstains when nothing is
 * supported — a first-class state, not an error to hide.
 */
export function answerDisposition(validated: readonly ValidatedClaim[]): "answered" | "partial" | "abstain" {
  if (validated.length === 0) return "abstain";
  const usable = validated.filter((v) => v.status === "supported" || v.status === "partially_supported");
  if (usable.length === 0) return "abstain";
  if (usable.length < validated.length) return "partial";
  return "answered";
}

/* ---------------- Evidence-to-change coverage ---------------- */

export interface AcceptanceCriterion {
  id: string;
  text: string;
  evidenceSpanIds: readonly string[];
}

export interface PlannedChange {
  path: string;
  rationaleCriterionIds: readonly string[];
  summary: string;
}

export interface ValidationCheck {
  id: string;
  label: string;
  criterionIds: readonly string[];
  status: "passed" | "failed" | "skipped";
}

export interface CoverageGap {
  kind:
    | "unimplemented_criterion"
    | "unsupported_criterion"
    | "missing_validation"
    | "failed_validation"
    | "skipped_validation"
    | "change_without_rationale";
  refId: string;
  detail: string;
}

/**
 * Deterministic coverage gate. Reports gaps; never declares correctness.
 * A criterion counts as covered only with current evidence + a planned
 * change + a passing validation that names it.
 */
export function coverageReport(input: {
  criteria: readonly AcceptanceCriterion[];
  changes: readonly PlannedChange[];
  validations: readonly ValidationCheck[];
  spansById: ReadonlyMap<string, SourceSpan>;
  observations: readonly PermissionObservation[];
  now: number;
  maxAgeMs: number;
}): { gaps: CoverageGap[]; coveredCriterionIds: string[]; coveragePct: number } {
  const access = new Map(input.observations.map((o) => [o.sourceId, evaluateAccess(o, input.now, input.maxAgeMs)]));
  const gaps: CoverageGap[] = [];
  const covered: string[] = [];
  for (const crit of input.criteria) {
    const usableEvidence = crit.evidenceSpanIds.filter((id) => {
      const s = input.spansById.get(id);
      if (!s) return false;
      const d = access.get(s.sourceId);
      return !!d?.allowed;
    });
    if (usableEvidence.length === 0) {
      gaps.push({ kind: "unsupported_criterion", refId: crit.id, detail: `${crit.id} has no currently-authorized evidence span` });
    }
    const changes = input.changes.filter((c) => c.rationaleCriterionIds.includes(crit.id));
    if (changes.length === 0) {
      gaps.push({ kind: "unimplemented_criterion", refId: crit.id, detail: `${crit.id} has no planned change` });
    }
    const checks = input.validations.filter((v) => v.criterionIds.includes(crit.id));
    if (checks.length === 0) {
      gaps.push({ kind: "missing_validation", refId: crit.id, detail: `${crit.id} is not covered by any validation check` });
    }
    for (const chk of checks) {
      if (chk.status === "failed") gaps.push({ kind: "failed_validation", refId: chk.id, detail: `${chk.label} failed for ${crit.id} — kept visible, not auto-fixed` });
      if (chk.status === "skipped") gaps.push({ kind: "skipped_validation", refId: chk.id, detail: `${chk.label} was skipped for ${crit.id}` });
    }
    const hasPass = checks.some((v) => v.status === "passed");
    if (usableEvidence.length > 0 && changes.length > 0 && hasPass) covered.push(crit.id);
  }
  for (const ch of input.changes) {
    if (ch.rationaleCriterionIds.length === 0) {
      gaps.push({ kind: "change_without_rationale", refId: ch.path, detail: `${ch.path} changes code with no stated acceptance criterion` });
    }
  }
  const coveragePct = input.criteria.length === 0 ? 0 : Math.round((covered.length / input.criteria.length) * 100);
  return { gaps, coveredCriterionIds: covered, coveragePct };
}

/* ---------------- Story/scene math ---------------- */

export function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG (mulberry32) — seeded strands/receipts are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Monotone cubic Hermite (Fritsch–Carlson) interpolation over authored
 * (x, y) tracks, as specified for the landing story clock. Outputs are
 * clamped to the track's y-range so overshoot is impossible, and
 * scrolling backwards is deterministic.
 */
export function monotoneCubicTrack(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  if (xs.length !== ys.length || xs.length < 2) throw new Error("track needs >=2 matched points");
  const n = xs.length;
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = (xs[i + 1] as number) - (xs[i] as number);
    slopes.push(dx === 0 ? 0 : ((ys[i + 1] as number) - (ys[i] as number)) / dx);
  }
  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0] as number;
  tangents[n - 1] = slopes[n - 2] as number;
  for (let i = 1; i < n - 1; i++) {
    const m0 = slopes[i - 1] as number;
    const m1 = slopes[i] as number;
    if (m0 === 0 || m1 === 0 || Math.sign(m0) !== Math.sign(m1)) { tangents[i] = 0; continue; }
    const w1 = (xs[i + 1] as number) - (xs[i] as number);
    const w2 = (xs[i] as number) - (xs[i - 1] as number);
    const denom = w1 + w2;
    tangents[i] = denom === 0 ? 0 : (w1 + w2) / (w1 / m0 + w2 / m1);
  }
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  return (x: number) => {
    const cx = Math.min(Math.max(x, xs[0] as number), xs[n - 1] as number);
    let i = 0;
    while (i < n - 2 && cx > (xs[i + 1] as number)) i++;
    const x0 = xs[i] as number, x1 = xs[i + 1] as number;
    const y0 = ys[i] as number, y1 = ys[i + 1] as number;
    const m0 = tangents[i] as number, m1 = tangents[i + 1] as number;
    const h = x1 - x0;
    if (h === 0) return y0;
    const t = (cx - x0) / h;
    const t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const y = h00 * y0 + h10 * h * m0 + h01 * y1 + h11 * h * m1;
    return Math.min(yMax, Math.max(yMin, y));
  };
}
