import { useMemo, useState } from "react";
import {
  answerDisposition, coverageReport, retrieve, validateClaims,
  type SourceSpan, type ValidatedClaim,
} from "@northstar/evidence-core";
import {
  bindApproval, canExecute, capabilityDigest, decideCapabilities, digestString,
  evaluateAccess, validateApproval, type Approval, type PermissionObservation,
} from "@northstar/policy-engine";
import { POLICY_VERSION, type JobState } from "@northstar/contracts";
import {
  DEMO_BASE_COMMIT, DEMO_CRITERIA, DEMO_IMAGE_DIGEST, DEMO_NOW, DEMO_OBSERVATIONS,
  DEMO_QUESTIONS, DEMO_SOURCES, DEMO_SPANS, MAX_PERMISSION_AGE_MS,
} from "@northstar/test-fixtures";
import type { WorkspaceTab } from "../components/DashboardPreview";
import "./styles-workspace.css";

const spans = DEMO_SPANS as unknown as SourceSpan[];
const spansById = new Map(spans.map((s) => [s.id, s]));
const NOW = DEMO_NOW;
const CAPABILITY = {
  writableRoots: ["src/auth"],
  commands: ["npm test", "npx tsc --noEmit"],
  networkDestinations: [] as string[],
  maxRuntimeSec: 600,
};

interface AuditEntry { at: string; actor: string; action: string; detail: string }
interface AskResult {
  questionId: string; validated: ValidatedClaim[]; disposition: string;
  ranked: { span: SourceSpan; score: number }[]; excluded: { span: SourceSpan; reason: string }[];
}
interface Receipt {
  baseCommit: string; patchDigest: string; receiptDigest: string; imageDigest: string;
  policyVersion: string; approvalId: string; coveragePct: number;
  results: { passed: number; failed: number; skipped: number }; gaps: string[];
}

async function sha256Hex(text: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return digestString(text).repeat(8); }
}

const STATE_ORDER: JobState[] = ["created", "queued", "planning", "awaiting_approval", "authorized", "preparing_sandbox", "executing", "validating", "review_ready"];
const statusChip = (s: string) => {
  switch (s) {
    case "supported": return <span className="chip chip--verified">● Supported</span>;
    case "partially_supported": return <span className="chip chip--cyan">◐ Partially supported</span>;
    case "conflicting": return <span className="chip chip--amber">▲ Conflicting</span>;
    case "stale": return <span className="chip chip--amber">▲ Stale / blocked</span>;
    case "unverified": return <span className="chip chip--muted">? Unverified</span>;
    default: return <span className="chip chip--red">■ Unsupported</span>;
  }
};
const permChip = (o: PermissionObservation) => {
  const d = evaluateAccess(o, NOW, MAX_PERMISSION_AGE_MS);
  const label = !d.allowed ? (o.state === "revoked" ? "■ Revoked" : o.state === "unknown" ? "? Unknown" : "▲ Stale") : "● Verified current";
  const cls = d.allowed ? "chip--verified" : o.state === "revoked" ? "chip--red" : "chip--amber";
  return <span className={`chip ${cls}`}>{label}</span>;
};
const fmtAge = (checkedAt: number) => {
  const h = Math.round((NOW - checkedAt) / 3600000);
  return h < 1 ? "checked moments ago" : h < 48 ? `checked ${h}h ago` : `checked ${Math.round(h / 24)}d ago`;
};

export default function Workspace({ initialTab, onExit }: { initialTab: WorkspaceTab; onExit: () => void }) {
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [observations, setObservations] = useState<PermissionObservation[]>(() => DEMO_OBSERVATIONS.map((o) => ({ ...o })));
  const [audit, setAudit] = useState<AuditEntry[]>([
    { at: "12:00", actor: "system", action: "workspace.created", detail: "Demo workspace seeded with synthetic fixture acme/billing-api @ 9f3c1a7" },
    { at: "12:00", actor: "connector", action: "source.sync", detail: "5 sources indexed at pinned revisions; ACL snapshots + freshness recorded" },
  ]);
  const log = (action: string, detail: string) =>
    setAudit((a) => [{ at: "12:00", actor: "you (demo user)", action, detail }, ...a].slice(0, 30));

  /* ---- Ask / evidence ---- */
  const [presetId, setPresetId] = useState("q-session");
  const [freeText, setFreeText] = useState("");
  const [askResult, setAskResult] = useState<AskResult | null>(() => {
    const q = DEMO_QUESTIONS[0]!;
    const validated = validateClaims(q.claims, spansById, DEMO_OBSERVATIONS, { now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS });
    const { ranked, excluded } = retrieve(q.prompt, spans, DEMO_OBSERVATIONS, { now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS });
    return { questionId: q.id, validated, disposition: answerDisposition(validated), ranked, excluded };
  });

  const computeAsk = (id: string, obs: PermissionObservation[]): AskResult => {
    const q = DEMO_QUESTIONS.find((x) => x.id === id)!;
    const validated = validateClaims(q.claims, spansById, obs, { now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS });
    const { ranked, excluded } = retrieve(q.prompt, spans, obs, { now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS });
    return { questionId: id, validated, disposition: answerDisposition(validated), ranked, excluded };
  };
  const runPreset = (id: string, obs: PermissionObservation[] = observations) => {
    const result = computeAsk(id, obs);
    setAskResult(result);
    const q = DEMO_QUESTIONS.find((x) => x.id === id)!;
    log("question.asked", `"${q.prompt}" → ${result.disposition} (${result.validated.filter((v) => v.status === "supported").length} supported claim(s))`);
  };
  const runFreeText = () => {
    const { ranked, excluded } = retrieve(freeText, spans, observations, { now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS });
    setAskResult({ questionId: "free", validated: [], disposition: "abstain", ranked, excluded });
    log("question.asked", `free-text query → demo adapter abstains rather than fabricate citations; ${ranked.length} authorized span(s) retrieved`);
  };

  /* ---- Plan / approval ---- */
  const [includeAuditLogChange, setIncludeAuditLogChange] = useState(true);
  const changes = useMemo(() => {
    const list = [{ path: "src/auth/session.ts", rationaleCriterionIds: ["AC-1", "AC-2"], summary: "Reject previous-generation tokens after rotation; emit audit record." }];
    if (includeAuditLogChange) list.push({ path: "src/auth/audit.ts", rationaleCriterionIds: ["AC-2"], summary: "Shared audit writer used by refreshSession." });
    return list;
  }, [includeAuditLogChange]);
  const planDigest = useMemo(
    () => digestString(JSON.stringify({ c: DEMO_CRITERIA.map((c) => c.id), f: changes.map((c) => c.path).sort(), b: DEMO_BASE_COMMIT })),
    [changes]);
  const [approval, setApproval] = useState<Approval | null>(null);
  const approvalCheck = approval ? validateApproval(approval, {
    planDigest, capabilityDigest: capabilityDigest(CAPABILITY), policyVersion: POLICY_VERSION, now: NOW,
  }) : null;
  const capDecision = useMemo(() => decideCapabilities(CAPABILITY), []);

  const approve = () => {
    const a = bindApproval({ planId: "plan-v3", planDigest, capability: CAPABILITY, policyVersion: POLICY_VERSION, approvedBy: "demo-user", now: NOW, ttlMs: 24 * 3600000 });
    setApproval(a);
    log("plan.approved", `approval ${a.id} bound to plan digest ${a.planDigest} · policy ${POLICY_VERSION} · expires in 24h (fixture clock)`);
  };

  /* ---- Run / receipt ---- */
  const [jobState, setJobState] = useState<JobState>("awaiting_approval");
  const [runLog, setRunLog] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [checks, setChecks] = useState<{ id: string; label: string; criterionIds: string[]; status: "passed" | "failed" | "skipped" }[]>([
    { id: "v1", label: "session unit tests (npm test)", criterionIds: ["AC-1", "AC-3"], status: "passed" },
    { id: "v2", label: "legacy contract check", criterionIds: ["AC-2"], status: "failed" },
    { id: "v3", label: "lint (npx tsc --noEmit)", criterionIds: ["AC-3"], status: "skipped" },
  ]);
  const coverage = useMemo(() => coverageReport({
    criteria: DEMO_CRITERIA, changes, validations: checks, spansById, observations, now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS,
  }), [changes, checks, observations]);

  const execAccess = useMemo(() => ["src-repo", "src-tests"].map((id) => {
    const o = observations.find((x) => x.sourceId === id)!;
    return evaluateAccess(o, NOW, MAX_PERMISSION_AGE_MS);
  }), [observations]);
  const execGate = canExecute({ approvalValid: !!approvalCheck?.valid, capabilitiesAllowed: capDecision.allowed, access: execAccess });

  const runJob = async () => {
    if (!execGate.allowed) {
      setJobState("policy_blocked");
      log("job.policy_blocked", execGate.reasons.join(" · "));
      return;
    }
    const push = (line: string) => setRunLog((l) => [...l, line]);
    setReceipt(null); setRunLog([]);
    setJobState("preparing_sandbox"); push("[sandbox] ephemeral workspace created from pinned commit 9f3c1a7 · image demo-node22 · network: deny · prod credentials: none");
    await new Promise((r) => setTimeout(r, 450));
    setJobState("executing"); push("[exec] applying approved patch (scope-checked against plan digest)");
    await new Promise((r) => setTimeout(r, 650));
    push("[exec] $ npm test  →  14 passed, 1 failed (legacy contract check)");
    push("[exec] $ npx tsc --noEmit  →  skipped in this demo profile");
    setJobState("validating"); push("[validate] coverage gate: AC-1 covered · AC-2 failed check · AC-3 missing validation");
    await new Promise((r) => setTimeout(r, 450));
    const patchDigest = await sha256Hex(JSON.stringify(changes) + planDigest);
    const cov = coverageReport({ criteria: DEMO_CRITERIA, changes, validations: checks, spansById, observations, now: NOW, maxAgeMs: MAX_PERMISSION_AGE_MS });
    const receiptBody = {
      baseCommit: DEMO_BASE_COMMIT, patchDigest, imageDigest: DEMO_IMAGE_DIGEST,
      policyVersion: POLICY_VERSION, approvalId: approval?.id, planDigest,
      results: { passed: 1, failed: 1, skipped: 1 }, coveragePct: cov.coveragePct,
      gaps: cov.gaps.map((g) => `${g.kind}: ${g.detail}`),
    };
    const receiptDigest = await sha256Hex(JSON.stringify(receiptBody));
    setReceipt({ ...receiptBody, approvalId: approval?.id ?? "—", receiptDigest, gaps: receiptBody.gaps });
    setJobState("review_ready");
    push(`[receipt] sha256:${receiptDigest.slice(0, 16)}… written · reviewer disposition required · merge is yours, outside Northstar`);
    log("job.review_ready", `receipt sha256:${receiptDigest.slice(0, 12)}… · coverage ${cov.coveragePct}% · 1 failed check kept visible`);
  };

  const exportReceipt = () => {
    if (!receipt) return;
    const blob = new Blob([JSON.stringify({ kind: "northstar-demo-receipt", ...receipt }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "northstar-demo-receipt.json"; a.click();
    URL.revokeObjectURL(url);
    log("receipt.exported", "demo receipt JSON downloaded locally");
  };

  /* ---- Sources ---- */
  const recheck = (sourceId: string) => {
    setObservations((obs) => obs.map((o) => o.sourceId === sourceId
      ? (o.state === "revoked" ? o : { ...o, state: "verified_current" as const, checkedAt: NOW })
      : o));
    const src = DEMO_SOURCES.find((s) => s.id === sourceId)!;
    log("source.recheck", `${src.name} re-checked (simulated connector): ${src.observation.state === "revoked" ? "grant still revoked — stays blocked" : "freshness refreshed"}`);
  };
  const revoke = (sourceId: string) => {
    setObservations((obs) => obs.map((o) => o.sourceId === sourceId ? { ...o, state: "revoked" as const, checkedAt: NOW } : o));
    log("source.revoked", `${sourceId} disconnected in demo — future retrieval/execution will fail closed`);
  };

  const [settings, setSettings] = useState({ retention: "standard", model: "hosted-eu", region: "eu-central" });
  const [savedNote, setSavedNote] = useState("");

  const verifiedCount = observations.filter((o) => evaluateAccess(o, NOW, MAX_PERMISSION_AGE_MS).allowed).length;
  const tabs: { id: WorkspaceTab; label: string; icon: string }[] = [
    { id: "overview", label: "Overview", icon: "◎" },
    { id: "evidence", label: "Evidence map", icon: "⛓" },
    { id: "plans", label: "Work plans", icon: "☰" },
    { id: "runs", label: "Runs & receipts", icon: "▣" },
    { id: "sources", label: "Sources", icon: "⌂" },
    { id: "settings", label: "Workspace settings", icon: "⚙" },
  ];

  return (
    <div className="ws-shell">
      <aside className="ws-side">
        <button className="ws-brand" onClick={onExit} aria-label="Back to Northstar landing page" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", textAlign: "left" }}>
          <svg width="26" height="26" viewBox="0 0 34 34" aria-hidden="true"><circle cx="7" cy="26" r="3.2" fill="#64D9F5" /><circle cx="27" cy="8" r="3.2" fill="#7AF0C3" /><path d="M7 26 C 15 11, 19 20, 27 8" stroke="#64D9F5" strokeWidth="1.8" fill="none" /></svg>
          NORTHSTAR
        </button>
        <span className="demo-badge" style={{ margin: "0 10px 14px", width: "fit-content" }}>DEMO WORKSPACE</span>
        {tabs.map((t) => (
          <button key={t.id} className="tab" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            <span aria-hidden>{t.icon}</span>{t.label}
          </button>
        ))}
        <div className="ws-side-foot">
          synthetic fixture<br />acme/billing-api @ 9f3c1a7<br />policy-2026.12.1
        </div>
      </aside>

      <main className="ws-main" aria-label="Demo workspace">
        <div className="ws-head">
          <h1>{tabs.find((t) => t.id === tab)?.label}</h1>
          <span className="chip chip--amber">◆ Synthetic demo data</span>
          <span style={{ marginLeft: "auto" }}><button className="btn btn-ghost btn-small" onClick={onExit}>← Back to story</button></span>
        </div>
        <p className="ws-sub">Safe, local controls only. No repository is connected, nothing leaves this browser, and merge stays your decision. Fixture clock: 19 Dec 2026, 12:00 UTC.</p>

        {tab === "overview" && (
          <>
            <div className="kpi-row" style={{ marginBottom: 18 }}>
              <div className="kpi"><div className="k-label">Sources currently authorized</div><div className="k-value">{verifiedCount}<span style={{ fontSize: 15, color: "var(--text-faint)" }}> / {observations.length}</span></div><div className="k-note">stale + revoked fail closed</div></div>
              <div className="kpi"><div className="k-label">Evidence coverage</div><div className="k-value">{coverage.coveragePct}%</div><div className="k-note">{coverage.coveredCriterionIds.length} of {DEMO_CRITERIA.length} criteria fully traced</div></div>
              <div className="kpi"><div className="k-label">Plan v3</div><div className="k-value" style={{ fontSize: 16, paddingTop: 8 }}>{approval ? (approvalCheck?.valid ? "APPROVED" : "APPROVAL STALE") : "AWAITING APPROVAL"}</div><div className="k-note">digest {planDigest}</div></div>
              <div className="kpi"><div className="k-label">Job</div><div className="k-value" style={{ fontSize: 16, paddingTop: 8 }}>{jobState.replaceAll("_", " ").toUpperCase()}</div><div className="k-note">reviewer disposition required</div></div>
            </div>
            <div className="ws-grid2">
              <section className="ws-card" aria-label="Traceability summary">
                <h2>Traceability — criteria → evidence → change → validation</h2>
                <table className="ws-table">
                  <thead><tr><th>Criterion</th><th>Evidence</th><th>Change</th><th>Validation</th></tr></thead>
                  <tbody>
                    {DEMO_CRITERIA.map((c) => (
                      <tr key={c.id}>
                        <td className="mono">{c.id}</td>
                        <td>{c.evidenceSpanIds.map((id) => spansById.get(id)?.locator).join(", ") || "—"}</td>
                        <td>{changes.filter((ch) => ch.rationaleCriterionIds.includes(c.id)).map((ch) => ch.path).join(", ") || "▲ none planned"}</td>
                        <td>{checks.filter((v) => v.criterionIds.includes(c.id)).map((v) => `${v.status === "passed" ? "●" : v.status === "failed" ? "■" : "▲"} ${v.label.split(" (")[0]}`).join("; ") || "▲ none"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {coverage.gaps.length > 0 && (
                  <>
                    <h3 style={{ marginTop: 18 }}>Known gaps ({coverage.gaps.length})</h3>
                    <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-muted)", fontSize: 14 }}>
                      {coverage.gaps.map((g, i) => <li key={i}><span className="mono" style={{ color: "var(--signal-amber)" }}>{g.kind}</span> — {g.detail}</li>)}
                    </ul>
                  </>
                )}
              </section>
              <section className="ws-card" aria-label="Recent activity">
                <h2>Recent activity (audit)</h2>
                <ul className="audit-list">
                  {audit.slice(0, 8).map((a, i) => (
                    <li key={i}><time>{a.at}</time><span><b>{a.action}</b> — {a.detail}</span></li>
                  ))}
                </ul>
                <p className="mono" style={{ color: "var(--text-faint)", fontSize: 11.5 }}>Append-only in production design · demo log lives in this browser only</p>
              </section>
            </div>
          </>
        )}

        {tab === "evidence" && (
          <>
            <section className="ws-card" aria-label="Ask a question">
              <h2>Ask with evidence — authorization first, abstention when unsure</h2>
              <p style={{ color: "var(--text-muted)", marginTop: 0 }}>Pick a preset (deterministic demo claims) or type freely. Free-form questions retrieve authorized spans but the demo adapter <strong style={{ color: "var(--text)" }}>abstains</strong> rather than invent citations.</p>
              <div className="preset-row" role="group" aria-label="Preset questions">
                {DEMO_QUESTIONS.map((q) => (
                  <button key={q.id} className="preset-btn" aria-pressed={presetId === q.id}
                    onClick={() => { setPresetId(q.id); runPreset(q.id); }}>
                    {q.prompt}
                  </button>
                ))}
              </div>
              <p className="mono" style={{ fontSize: 12.5, color: "var(--text-faint)" }}>Expected: {DEMO_QUESTIONS.find((q) => q.id === presetId)?.expectation}</p>
              <form className="form-row" onSubmit={(e) => { e.preventDefault(); if (freeText.trim().length >= 3) runFreeText(); }}>
                <label style={{ flex: 1, minWidth: 240 }}>Your question
                  <input className="ws-input" value={freeText} onChange={(e) => setFreeText(e.target.value)} placeholder="e.g. How does token rotation work?" />
                </label>
                <button className="btn btn-primary" type="submit" disabled={freeText.trim().length < 3}>Ask (demo)</button>
              </form>
              <button className="btn btn-ghost btn-small" style={{ marginTop: 14 }} onClick={() => runPreset(presetId)}>Re-run preset with current permissions</button>
            </section>

            {askResult && (
              <>
                {askResult.disposition === "abstain" && (
                  <div className="banner banner--amber" role="status"><span aria-hidden>▲</span><span><b>Northstar abstains.</b> No claim is currently supported by fresh, authorized evidence — so no answer is presented as fact. See the blocked/stale reasons below, then re-check source permissions and ask again.</span></div>
                )}
                {askResult.disposition === "partial" && (
                  <div className="banner banner--cyan" role="status"><span aria-hidden>◐</span><span><b>Partial answer.</b> Some claims are supported; conflicting or blocked claims are labelled, not smoothed over.</span></div>
                )}
                {askResult.disposition === "answered" && (
                  <div className="banner banner--mint" role="status"><span aria-hidden>●</span><span><b>Answered with evidence.</b> Every claim below resolved to a current, authorized source version.</span></div>
                )}
                {askResult.questionId === "free" && (
                  <div className="banner banner--amber" role="status"><span aria-hidden>◆</span><span><b>Demo adapter abstention:</b> free-form questions get retrieval only in this slice — no fabricated citations.</span></div>
                )}
                {askResult.validated.map((v) => (
                  <article className="ws-claim" key={v.claim.id}>
                    <p>{v.claim.text}</p>
                    <span style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                      {statusChip(v.status)}
                      <span className="cites">
                        {v.claim.citationSpanIds.map((id) => {
                          const s = spansById.get(id);
                          return s ? <span key={id} className="loc">{s.locator} @ {s.revision}</span> : <span key={id} className="loc" style={{ color: "var(--danger)" }}>⚠ {id} (unresolved)</span>;
                        })}
                      </span>
                    </span>
                    {v.reasons.length > 0 && <p className="reasons">{v.reasons.join(" · ")}</p>}
                  </article>
                ))}
                {askResult.ranked.length > 0 && (
                  <section className="ws-card" aria-label="Retrieved authorized spans">
                    <h2>Authorized evidence retrieved ({askResult.ranked.length})</h2>
                    {askResult.ranked.map((r) => (
                      <p key={r.span.id} style={{ margin: "8px 0", fontSize: 14, color: "var(--text-muted)" }}>
                        <span className="loc">{r.span.locator}</span> @ {r.span.revision} · score {r.score} · <span style={{ color: "var(--text-faint)" }}>{r.span.text.slice(0, 110)}…</span>
                      </p>
                    ))}
                  </section>
                )}
                {askResult.excluded.length > 0 && (
                  <section className="ws-card" aria-label="Excluded evidence">
                    <h2>Excluded before ranking — authorization gate held</h2>
                    {askResult.excluded.map((e) => (
                      <p key={e.span.id} style={{ margin: "8px 0", fontSize: 14, color: "var(--text-muted)" }}>
                        <span className="loc" style={{ color: "var(--signal-amber)" }}>▲ {e.span.locator}</span> — {e.reason}
                      </p>
                    ))}
                    <p className="mono" style={{ fontSize: 12, color: "var(--text-faint)" }}>Try the Sources tab: re-checking the stale runbook (simulated) makes its evidence usable again. Revoked stays revoked.</p>
                  </section>
                )}
              </>
            )}
          </>
        )}

        {tab === "plans" && (
          <>
            <section className="ws-card" aria-label="Work plan">
              <h2>Plan v3 — “Harden token rotation after generation change” <span className="chip chip--cyan" style={{ marginLeft: 8 }}>risk: medium</span></h2>
              <p className="mono" style={{ fontSize: 12.5, color: "var(--text-faint)" }}>base {DEMO_BASE_COMMIT} · plan digest {planDigest} · policy {POLICY_VERSION}</p>
              <h3>Acceptance criteria</h3>
              <table className="ws-table">
                <thead><tr><th>ID</th><th>Criterion</th><th>Evidence</th></tr></thead>
                <tbody>{DEMO_CRITERIA.map((c) => (
                  <tr key={c.id}><td className="mono">{c.id}</td><td>{c.text}</td><td>{c.evidenceSpanIds.map((id) => spansById.get(id)?.locator).join(", ")}</td></tr>
                ))}</tbody>
              </table>
              <h3 style={{ marginTop: 20 }}>Planned changes (toggle scope to see approval invalidate)</h3>
              {changes.map((ch) => (
                <p key={ch.path} style={{ margin: "6px 0", fontSize: 14.5, color: "var(--text-muted)" }}>
                  <span className="loc">{ch.path}</span> rationale {ch.rationaleCriterionIds.join(", ")} — {ch.summary}
                </p>
              ))}
              <label className="checkline">
                <input type="checkbox" checked={includeAuditLogChange} onChange={(e) => setIncludeAuditLogChange(e.target.checked)} />
                <span>Include <span className="loc">src/auth/audit.ts</span> in scope — changing scope changes the plan digest and invalidates any existing approval.</span>
              </label>
            </section>

            <section className="ws-card" aria-label="Capability request and approval">
              <h2>Capability request &amp; deterministic policy decision</h2>
              <dl className="kv">
                <dt>Writable roots</dt><dd>{CAPABILITY.writableRoots.join(", ")}</dd>
                <dt>Commands</dt><dd>{CAPABILITY.commands.join(" · ")}</dd>
                <dt>Network</dt><dd>deny by default (no destinations)</dd>
                <dt>Limits</dt><dd>{CAPABILITY.maxRuntimeSec}s · sandbox-only · no prod credentials</dd>
              </dl>
              <p>{capDecision.allowed
                ? <span className="chip chip--verified">● Policy allows this exact request</span>
                : <span className="chip chip--red">■ Denied: {capDecision.deniedReasons.join("; ")}</span>}</p>
              {approval && approvalCheck && !approvalCheck.valid && (
                <div className="banner banner--red" role="alert"><span aria-hidden>■</span><span><b>Approval no longer valid.</b> {approvalCheck.reasons.join(" · ")} Approval is bound to the exact plan and scope — request a fresh one.</span></div>
              )}
              {approval && approvalCheck?.valid && (
                <div className="banner banner--mint" role="status"><span aria-hidden>●</span><span><b>Approved</b> by {approval.approvedBy} · {approval.id} · binds plan {approval.planDigest} + capability {approval.capabilityDigest} · expires in 24h on the fixture clock.</span></div>
              )}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn btn-primary" onClick={approve}>Approve this exact plan (demo)</button>
                <button className="btn btn-ghost" onClick={() => { setApproval(null); log("plan.approval_revoked", "demo approval revoked by user"); }} disabled={!approval}>Revoke approval</button>
              </div>
              <p className="mono" style={{ fontSize: 12, color: "var(--text-faint)" }}>In production: approvals are server-checked, short-lived, and re-authorized against every source permission immediately before execution.</p>
            </section>
          </>
        )}

        {tab === "runs" && (
          <>
            <section className="ws-card" aria-label="Run validation">
              <h2>Sandbox run</h2>
              <div className="stepper" aria-label={`Job state: ${jobState}`}>
                {STATE_ORDER.map((s, i) => {
                  const cur = STATE_ORDER.indexOf(jobState);
                  const cls = jobState === "policy_blocked" || jobState === "failed" ? "" : s === jobState ? "now" : i < cur ? "done" : "";
                  return <span key={s}><span className={`st ${cls}`}>{s}</span>{i < STATE_ORDER.length - 1 && <span aria-hidden> → </span>}</span>;
                })}
                {jobState === "policy_blocked" && <span className="chip chip--red">■ policy_blocked</span>}
              </div>
              {!execGate.allowed && (
                <div className="banner banner--red" role="alert"><span aria-hidden>■</span><span><b>Execution gate closed:</b> {execGate.reasons.join(" · ")}. Fix approval/permissions in the Plans and Sources tabs, then run again.</span></div>
              )}
              <button className="btn btn-primary" onClick={runJob} disabled={jobState === "executing" || jobState === "validating" || jobState === "preparing_sandbox"}>
                {jobState === "executing" || jobState === "validating" ? "Running in sandbox…" : "Run approved plan in demo sandbox"}
              </button>
              <span className="chip chip--muted" style={{ marginLeft: 10 }}>cancel disabled in demo · merge is external</span>
              {runLog.length > 0 && <div className="logbox" style={{ marginTop: 18 }} role="log" aria-label="Sandbox log">{runLog.join("\n")}</div>}
            </section>

            <div className="ws-grid2">
              <section className="ws-card" aria-label="Validation checks">
                <h2>Validation results — failures stay visible</h2>
                {checks.map((chk) => (
                  <div className="check-row" key={chk.id}>
                    <span aria-hidden style={{ color: chk.status === "passed" ? "var(--fiber-mint)" : chk.status === "failed" ? "var(--danger)" : "var(--signal-amber)" }}>{chk.status === "passed" ? "●" : chk.status === "failed" ? "■" : "▲"}</span>
                    <span className="grow"><b>{chk.label}</b> · covers {chk.criterionIds.join(", ")}</span>
                    <span className={`chip ${chk.status === "passed" ? "chip--verified" : chk.status === "failed" ? "chip--red" : "chip--amber"}`}>{chk.status}</span>
                  </div>
                ))}
                <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Coverage {coverage.coveragePct}% — {coverage.coveredCriterionIds.join(", ") || "none"} fully traced. A passing suite is evidence, not proof of correctness.</p>
              </section>
              <section className="ws-card" aria-label="Demo diff">
                <h2>Patch preview <span className="chip chip--amber">◆ Demo only</span></h2>
                <div className="diffbox" aria-label="Synthetic unified diff">
                  <span className="diff-meta">diff --git a/src/auth/session.ts b/src/auth/session.ts</span>{"\n"}
                  <span className="diff-meta">--- a/src/auth/session.ts</span>{"\n"}
                  <span className="diff-meta">+++ b/src/auth/session.ts</span>{"\n"}
                  <span>{"  if (token.generation < current.generation) {"}</span>{"\n"}
                  <span className="diff-del">{"-    return issueSession(token); // legacy: silently re-issue"}</span>{"\n"}
                  <span className="diff-add">{"+    throw new StaleTokenError(token.generation); // AC-1"}</span>{"\n"}
                  <span className="diff-add">{"+  auditRotation(actor, deviceId, token.generation); // AC-2"}</span>
                </div>
                <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Rollback: discard the disposable demo branch — base commit {DEMO_BASE_COMMIT} is untouched.</p>
              </section>
            </div>

            {receipt && (
              <section className="ws-card" aria-label="Execution receipt">
                <h2>Execution receipt <span className="chip chip--verified">● Tamper-evident record</span></h2>
                <dl className="kv">
                  <dt>Receipt</dt><dd>sha256:{receipt.receiptDigest}</dd>
                  <dt>Patch</dt><dd>sha256:{receipt.patchDigest}</dd>
                  <dt>Base</dt><dd>acme/billing-api @ {receipt.baseCommit} · plan {planDigest}</dd>
                  <dt>Toolchain</dt><dd>{receipt.imageDigest}</dd>
                  <dt>Policy</dt><dd>{receipt.policyVersion} · approval {receipt.approvalId}</dd>
                  <dt>Results</dt><dd>{receipt.results.passed} passed · {receipt.results.failed} failed · {receipt.results.skipped} skipped · coverage {receipt.coveragePct}%</dd>
                </dl>
                {receipt.gaps.length > 0 && <p style={{ fontSize: 14, color: "var(--signal-amber)" }}>▲ Known gaps: {receipt.gaps.join(" · ")}</p>}
                <button className="btn btn-ghost btn-small" onClick={exportReceipt}>Export receipt JSON (demo)</button>
                <p className="mono" style={{ fontSize: 11.5, color: "var(--text-faint)" }}>Recompute the hash over the exported JSON fields to verify integrity. This proves the record hasn&rsquo;t been edited — not that the code is correct.</p>
              </section>
            )}
          </>
        )}

        {tab === "sources" && (
          <section className="ws-card" aria-label="Sources and permissions">
            <h2>Connected sources — permission freshness is re-checked, never assumed</h2>
            <table className="ws-table">
              <thead><tr><th>Source</th><th>Revision</th><th>Permission</th><th>Actions (demo)</th></tr></thead>
              <tbody>
                {DEMO_SOURCES.map((s) => {
                  const o = observations.find((x) => x.sourceId === s.id)!;
                  const d = evaluateAccess(o, NOW, MAX_PERMISSION_AGE_MS);
                  return (
                    <tr key={s.id}>
                      <td><b>{s.name}</b><br /><span style={{ fontSize: 12.5 }}>{s.kind} · {s.note} · {fmtAge(o.checkedAt)}</span></td>
                      <td className="mono">{s.revision}</td>
                      <td>{permChip(o)}<br /><span style={{ fontSize: 12 }}>{d.reason}</span></td>
                      <td>
                        <button className="btn btn-ghost btn-small" onClick={() => recheck(s.id)}>Re-check</button>{" "}
                        <button className="btn btn-ghost btn-small" onClick={() => revoke(s.id)} disabled={o.state === "revoked"}>Revoke (demo)</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mono" style={{ fontSize: 12, color: "var(--text-faint)" }}>Re-check simulates a connector permission refresh: stale becomes usable, revoked stays revoked. Deleting a source in production propagates tombstones to blobs, indexes and caches — see docs/DATA_MAP.md.</p>
          </section>
        )}

        {tab === "settings" && (
          <section className="ws-card" aria-label="Workspace settings">
            <h2>Workspace settings <span className="chip chip--amber">◆ Demo — not persisted</span></h2>
            <div className="form-row" style={{ alignItems: "start" }}>
              <label>Retention profile
                <select className="ws-select" value={settings.retention} onChange={(e) => setSettings({ ...settings, retention: e.target.value })}>
                  <option value="standard">Standard (30d artifacts)</option><option value="strict">Strict (7d, no prompt retention)</option><option value="ephemeral">Ephemeral (session only)</option>
                </select>
              </label>
              <label>Model / data route
                <select className="ws-select" value={settings.model} onChange={(e) => setSettings({ ...settings, model: e.target.value })}>
                  <option value="hosted-eu">Hosted model · EU region</option><option value="hosted-us">Hosted model · US region</option><option value="no-model">No-model deterministic mode</option>
                </select>
              </label>
              <label>Data region
                <select className="ws-select" value={settings.region} onChange={(e) => setSettings({ ...settings, region: e.target.value })}>
                  <option value="eu-central">EU (Frankfurt)</option><option value="us-east">US (Virginia)</option>
                </select>
              </label>
            </div>
            <div style={{ marginTop: 22, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button className="btn btn-primary" onClick={() => { setSavedNote(`Demo settings updated locally: retention=${settings.retention}, route=${settings.model}, region=${settings.region}. Nothing was sent anywhere.`); log("settings.updated", `retention=${settings.retention} route=${settings.model} region=${settings.region} (demo, local only)`); }}>Save (demo)</button>
              <span aria-live="polite" style={{ color: "var(--fiber-mint)", fontSize: 14 }}>{savedNote}</span>
            </div>
            <p className="mono" style={{ fontSize: 12, color: "var(--text-faint)" }}>Production settings are server-enforced per tenant: model allowlist by sensitivity, training opt-out default, export &amp; deletion workflow. See docs/PRIVACY.md and docs/DATA_MAP.md.</p>
          </section>
        )}

        <p className="sr-only" aria-live="polite">Workspace tab: {tab}. Audit entries: {audit.length}.</p>
      </main>
    </div>
  );
}
