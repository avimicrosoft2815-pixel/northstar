import type { ReactNode } from "react";

export type WorkspaceTab = "overview" | "evidence" | "plans" | "runs" | "sources" | "settings";

const NAV: { id: WorkspaceTab; label: string; icon: ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <span aria-hidden>◎</span> },
  { id: "evidence", label: "Evidence map", icon: <span aria-hidden>⛓</span> },
  { id: "plans", label: "Work plans", icon: <span aria-hidden>☰</span> },
  { id: "runs", label: "Runs & receipts", icon: <span aria-hidden>▣</span> },
  { id: "sources", label: "Sources", icon: <span aria-hidden>⌂</span> },
  { id: "settings", label: "Workspace settings", icon: <span aria-hidden>⚙</span> },
];

/** Functional sample dashboard (Beat 7 end-state). Synthetic fixture data, clearly labelled. */
export default function DashboardPreview({ onOpen }: { onOpen: (tab: WorkspaceTab) => void }) {
  return (
    <div className="dash-frame" role="region" aria-label="Northstar Workbench demo dashboard preview">
      <div className="dash-topbar">
        <span className="dash-dots" aria-hidden><i /><i /><i /></span>
        <span className="demo-badge">DEMO WORKSPACE</span>
        <span className="dash-title">acme-billing-api · synthetic fixture · base 9f3c1a7</span>
        <span style={{ marginLeft: "auto" }}><button className="btn btn-primary btn-small" onClick={() => onOpen("overview")}>Open interactive demo</button></span>
      </div>
      <div className="dash-grid">
        <nav className="dash-side" aria-label="Demo workspace preview navigation">
          {NAV.map((n, i) => (
            <button key={n.id} className={i === 0 ? "active" : ""} onClick={() => onOpen(n.id)} aria-label={`Open demo at ${n.label}`}>
              {n.icon}<span>{n.label}</span>
            </button>
          ))}
          <p className="mono" style={{ marginTop: "auto", color: "var(--text-faint)", fontSize: 11, padding: "0 10px" }}>
            Every control is safe &amp; local to this demo.
          </p>
        </nav>
        <div className="dash-main">
          <div className="kpi-row" role="list" aria-label="Evidence health (fixture values)">
            <div className="kpi" role="listitem"><div className="k-label">Sources verified</div><div className="k-value">3<span style={{ fontSize: 15, color: "var(--text-faint)" }}> / 5</span></div><div className="k-note">▲ 1 stale · ■ 1 revoked</div></div>
            <div className="kpi" role="listitem"><div className="k-label">Open conflicts</div><div className="k-value">1</div><div className="k-note">retry behaviour, ISSUE-412</div></div>
            <div className="kpi" role="listitem"><div className="k-label">Plan status</div><div className="k-value" style={{ fontSize: 17, paddingTop: 6 }}>AWAITING APPROVAL</div><div className="k-note">plan v3 · risk: medium</div></div>
            <div className="kpi" role="listitem"><div className="k-label">Evidence coverage</div><div className="k-value">66%</div><div className="k-note">fixture — gaps listed, not hidden</div></div>
          </div>
          <div className="dash-cards">
            <section className="dash-card" aria-label="Traceability sample">
              <h4>Evidence → change trace <span className="chip chip--amber" style={{ float: "right" }}>▲ 1 gap</span></h4>
              <div className="trace" aria-label="AC-1 traced to evidence, file and test">
                <span className="trace-node">AC-1</span><span className="trace-arrow" aria-hidden>→</span>
                <span className="trace-node">session.ts:40-58</span><span className="trace-arrow" aria-hidden>→</span>
                <span className="trace-node">auth/session.ts</span><span className="trace-arrow" aria-hidden>→</span>
                <span className="trace-node" style={{ color: "var(--fiber-mint)" }}>● unit: passed</span>
              </div>
              <p style={{ color: "var(--text-muted)", fontSize: 13.5, margin: "14px 0 0" }}>
                AC-3 has no passing validation yet — shown as a gap, and the full graph has a keyboard-accessible list in the workspace.
              </p>
            </section>
            <section className="dash-card" aria-label="Latest run sample">
              <h4>Latest run</h4>
              <div className="check-row"><span aria-hidden style={{ color: "var(--fiber-mint)" }}>●</span><span className="grow"><b>session unit tests</b></span><span className="chip chip--verified">Passed</span></div>
              <div className="check-row"><span aria-hidden style={{ color: "var(--danger)" }}>■</span><span className="grow"><b>legacy contract check</b></span><span className="chip chip--red">Failed — visible</span></div>
              <div className="check-row"><span aria-hidden style={{ color: "var(--signal-amber)" }}>▲</span><span className="grow"><b>lint</b></span><span className="chip chip--amber">Skipped</span></div>
            </section>
          </div>
          <p className="mono" style={{ margin: 0, color: "var(--text-faint)", fontSize: 11.5 }}>
            Fixture values for illustration · reviewer disposition required · merge stays outside Northstar
          </p>
        </div>
      </div>
    </div>
  );
}
