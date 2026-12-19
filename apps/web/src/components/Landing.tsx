import { useEffect, useMemo, useState } from "react";
import { useEvidenceScene } from "../scene/useEvidenceScene";
import DashboardPreview, { type WorkspaceTab } from "./DashboardPreview";

function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <circle cx="7" cy="26" r="3.2" fill="#64D9F5" />
      <circle cx="27" cy="8" r="3.2" fill="#7AF0C3" />
      <path d="M7 26 C 15 11, 19 20, 27 8" stroke="#64D9F5" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="17" cy="17" r="2" fill="#F4FBFF" />
    </svg>
  );
}

const CheckIcon = ({ color = "#7AF0C3" }: { color?: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5 6 12 13.5 4" stroke={color} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export default function Landing({ onOpenWorkspace }: { onOpenWorkspace: (tab?: WorkspaceTab) => void }) {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [paused, setPaused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { canvasRef, backend, tau } = useEvidenceScene({ reducedMotion, paused });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fn = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);

  // Synthetic approval demo toggle (Beat 4) — local only, invokes nothing real.
  const [demoApproved, setDemoApproved] = useState(false);
  // Synthetic validation runner (Beat 5)
  const [runState, setRunState] = useState<"idle" | "running" | "done">("idle");
  const [runStep, setRunStep] = useState(0);
  const runValidation = () => {
    if (runState === "running") return;
    setRunState("running"); setRunStep(0);
    const steps = reducedMotion ? 1 : 4;
    let i = 0;
    const tick = () => {
      i++;
      setRunStep(i);
      if (i < steps) window.setTimeout(tick, 650);
      else setRunState("done");
    };
    window.setTimeout(tick, reducedMotion ? 0 : 500);
  };

  const beatLabel = useMemo(() => {
    if (tau < 1.4) return "Beat 0 · Source signals";
    if (tau < 3.8) return "Beat 1 · Fragmentation";
    if (tau < 6.4) return "Beat 2 · Evidence capture";
    if (tau < 8.2) return "Beat 3 · Permission gate";
    if (tau < 10.8) return "Beat 4 · Plan & approval";
    if (tau < 14.1) return "Beat 5 · Isolated execution";
    if (tau < 16.4) return "Beat 6 · Evidence receipt";
    return "Beat 7 · Workbench";
  }, [tau]);

  const navLinks = [
    ["PRODUCT", "#product"], ["HOW IT WORKS", "#how"], ["TRUST", "#trust"], ["FOR TEAMS", "#teams"], ["DOWNLOAD", "#download"],
  ] as const;

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      {backend === "static" ? (
        <div className="scene-canvas static-fallback" aria-hidden="true">
          <svg width="720" height="420" viewBox="0 0 720 420" style={{ maxWidth: "90vw", opacity: 0.8 }}>
            <g stroke="#64D9F5" strokeWidth="1" fill="none" opacity="0.55">
              <path d="M60 340 C 220 120, 300 260, 360 200" /><path d="M120 380 C 300 180, 420 320, 470 190" />
              <path d="M660 60 C 520 220, 460 140, 360 200" /><path d="M700 300 C 560 200, 480 260, 420 220" />
              <path d="M60 60 C 200 160, 280 120, 340 180" stroke="#7AF0C3" />
              <path d="M640 380 C 520 300, 460 330, 400 240" stroke="#F4B860" />
            </g>
            <g fill="#F4FBFF"><circle cx="360" cy="200" r="5" /><circle cx="60" cy="340" r="4" fill="#64D9F5" /><circle cx="660" cy="60" r="4" fill="#64D9F5" /><circle cx="470" cy="190" r="4" fill="#7AF0C3" /></g>
          </svg>
        </div>
      ) : (
        <canvas ref={canvasRef} className="scene-canvas" aria-hidden="true" />
      )}
      <div className="scene-vignette" aria-hidden="true" />

      <header className="topnav">
        <a className="brand" href="#product" aria-label="Northstar home"><Logo />NORTHSTAR</a>
        <button className="btn btn-ghost btn-small nav-toggle" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>Menu</button>
        <nav className={`nav-links${menuOpen ? " open" : ""}`} aria-label="Primary" onClick={() => setMenuOpen(false)}>
          {navLinks.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <div className="nav-cta">
          <a className="btn btn-ghost btn-small" href="#trust">How trust works</a>
          <button className="btn btn-primary btn-small" onClick={() => onOpenWorkspace()}>Open demo</button>
        </div>
      </header>

      <main id="main" className="page">
        {/* Beat 0 — Boot */}
        <section className="beat hero" id="product" aria-labelledby="hero-h">
          <div className="hero-copy">
            <p className="eyebrow">Evidence-to-change assurance</p>
            <h1 id="hero-h">From scattered context to <span className="grad">verified engineering work.</span></h1>
            <p className="lede">Northstar links engineering questions to current sources, reviewable plans, isolated changes and test evidence — while your team stays in control.</p>
            <div className="cta-row">
              <button className="btn btn-primary" onClick={() => onOpenWorkspace()}>Explore the demo</button>
              <a className="btn btn-ghost" href="#trust">How trust works</a>
            </div>
            <p className="trust-caption">Synthetic demo data · No repository is connected in this preview</p>
            <details style={{ marginTop: 18, maxWidth: 560 }}>
              <summary style={{ cursor: "pointer", color: "var(--fiber-cyan)", fontSize: 14, fontWeight: 600 }}>Text summary of the animated story</summary>
              <p style={{ color: "var(--text-muted)", fontSize: 14.5 }}>
                Fine luminous strands stand for source artifacts — a repository, documentation, an issue, tests.
                They start scattered, drift apart (one goes stale, amber), then converge into a versioned evidence
                graph where each connection carries a revision. At a transparent permission gate, authorized strands
                pass and a revoked one stops. Verified evidence assembles into a plan that waits for a person&rsquo;s
                approval, runs through an isolated sandbox where tests braided to each requirement pass or fail
                visibly, and resolves into a reproducible receipt — then the Workbench itself. The animation is a
                visualization only; it does not enforce permissions or prove correctness.
              </p>
            </details>
          </div>
          <div className="hero-side" aria-hidden="true">
            <span className="node-label"><span className="dot" />repo · <b>src/auth/session.ts</b> · rev 9f3c1a7</span>
            <span className="node-label node-label--stale"><span className="dot" />doc · checked 3d ago · <b>STALE SOURCE</b></span>
            <span className="node-label node-label--verified"><span className="dot" />tests · session.test.ts · <b>verified</b></span>
          </div>
          <div className="scroll-hint" aria-hidden="true">Scroll<span className="sr-only"> — the story follows your scroll position</span></div>
        </section>

        {/* Beat 1 — Fragmentation */}
        <section className="beat" aria-labelledby="frag-h">
          <div className="beat-inner beat-grid">
            <div className="beat-copy">
              <span className="beat-marker">01 · The problem</span>
              <h2 id="frag-h">Engineering knowledge is scattered. A confident answer can still be wrong.</h2>
              <p>Requirements live in issues, behaviour in code, intent in docs, proof in tests — at different revisions, owned by different systems. A summary that blends them without provenance hides exactly the disagreements a reviewer needs to see.</p>
            </div>
            <div className="glass" role="note" aria-label="Illustration of fragmentation">
              <h3><span aria-hidden style={{ color: "var(--signal-amber)" }}>▲</span> STALE SOURCE</h3>
              <p style={{ color: "var(--text-muted)", margin: "0 0 6px", fontSize: 15 }}>A runbook last permission-checked 3 days ago. Its claim may still be quoted — but only <em>labelled stale</em>, never silently treated as current.</p>
              <p style={{ fontSize: 13.5, margin: 0 }}><span className="loc">docs/auth-rotation.md:12-18</span> <span style={{ color: "var(--text-faint)" }}>· revision doc-982</span></p>
              <ul>
                <li><span aria-hidden style={{ color: "var(--fiber-cyan)" }}>◆</span><span>Two issue revisions disagree on retry behaviour — surfaced as a <strong style={{ color: "var(--text)" }}>conflict</strong>, not averaged away.</span></li>
                <li><span aria-hidden style={{ color: "var(--fiber-cyan)" }}>◆</span><span>One source&rsquo;s grant was revoked. Its content stays out of the evidence set.</span></li>
              </ul>
            </div>
          </div>
        </section>

        {/* Beat 2 — Evidence capture */}
        <section className="beat" id="how" aria-labelledby="ev-h">
          <div className="beat-inner beat-grid flip">
            <div className="glass" role="note" aria-label="Citation example">
              <h3>Trace every claim to the version it came from.</h3>
              <dl className="kv">
                <dt>Claim</dt><dd style={{ fontFamily: "var(--font-sans)" }}>refreshSession rejects older token generations after rotation.</dd>
                <dt>Source</dt><dd><span className="loc">src/auth/session.ts:40-58</span> @ 9f3c1a7</dd>
                <dt>Checked</dt><dd>permission re-verified 12 min ago · <span style={{ color: "var(--fiber-mint)" }}>● verified_current</span></dd>
                <dt>Status</dt><dd><span className="chip chip--verified">● Supported</span></dd>
              </dl>
            </div>
            <div className="beat-copy">
              <span className="beat-marker">02 · Evidence capture</span>
              <h2 id="ev-h">One chain from source to decision.</h2>
              <p>Retrieval runs only over sources your team authorized — and only while that authorization is fresh. Each answer carries exact file, line and revision citations that a validator re-resolves before anything is shown as supported.</p>
              <p>When evidence is stale, conflicting or missing, Northstar <strong style={{ color: "var(--text)" }}>abstains</strong> and says why, instead of filling the gap with a confident guess.</p>
            </div>
          </div>
        </section>

        {/* Beat 3 — Permission gate */}
        <section className="beat" id="trust" aria-labelledby="perm-h">
          <div className="beat-inner beat-grid">
            <div className="beat-copy">
              <span className="beat-marker">03 · Permission gate</span>
              <h2 id="perm-h">Permissions are checked as work happens.</h2>
              <p>Re-check access before the model sees evidence — and again before a job runs. If a grant is revoked, stale or simply unprovable, the gate fails closed and approval is invalidated rather than stretched.</p>
              <p style={{ fontSize: 14.5 }}>(This gate is a visualization. Enforcement lives in the policy engine — deterministic rules, tested in the open demo workspace.)</p>
            </div>
            <div className="glass" aria-label="Permission freshness examples">
              <h3>Freshness, not a one-time boolean</h3>
              <ul>
                <li><CheckIcon /><span><strong style={{ color: "var(--text)" }}>● verified_current</strong> — checked inside its freshness window. Passes.</span></li>
                <li><span aria-hidden style={{ color: "var(--signal-amber)", fontWeight: 800 }}>▲</span><span><strong style={{ color: "var(--text)" }}>stale</strong> — last check older than the approved maximum age. Blocked.</span></li>
                <li><span aria-hidden style={{ color: "var(--danger)", fontWeight: 800 }}>■</span><span><strong style={{ color: "var(--text)" }}>revoked</strong> — grant withdrawn or check failed. Blocked.</span></li>
                <li><span aria-hidden style={{ color: "var(--text-muted)", fontWeight: 800 }}>?</span><span><strong style={{ color: "var(--text)" }}>unknown</strong> — cannot prove access. Blocked.</span></li>
              </ul>
            </div>
          </div>
        </section>

        {/* Beat 4 — Plan & approval */}
        <section className="beat" aria-labelledby="plan-h">
          <div className="beat-inner beat-grid flip">
            <div className="glass" aria-label="Synthetic plan approval demo">
              <h3>Work plan v3 <span className={`chip ${demoApproved ? "chip--verified" : "chip--cyan"}`} style={{ marginLeft: "auto" }}>{demoApproved ? "● Approved (demo)" : "◐ Awaiting approval"}</span></h3>
              <div className="trace" aria-label="Plan structure">
                <span className="trace-node">goal</span><span className="trace-arrow" aria-hidden>→</span>
                <span className="trace-node">AC-1 · AC-2 · AC-3</span><span className="trace-arrow" aria-hidden>→</span>
                <span className="trace-node">2 files</span><span className="trace-arrow" aria-hidden>→</span>
                <span className="trace-node">3 checks</span>
              </div>
              <p style={{ color: "var(--text-muted)", fontSize: 14.5 }}>Approval binds to this exact plan, scope and policy version. Change any of them and approval expires — renew it, don&rsquo;t stretch it. <em>(Demo toggle only — no real action.)</em></p>
              <button className="btn btn-ghost btn-small" aria-pressed={demoApproved} onClick={() => setDemoApproved(!demoApproved)}>
                {demoApproved ? "Revoke demo approval" : "Approve synthetic demo plan"}
              </button>
              <span aria-live="polite" className="sr-only">{demoApproved ? "Demo plan approved locally. No real action was taken." : "Demo plan awaiting approval."}</span>
            </div>
            <div className="beat-copy">
              <span className="beat-marker">04 · Plan &amp; approval</span>
              <h2 id="plan-h">Plans are reviewable. Writes are gated.</h2>
              <p>A structured plan names acceptance criteria, affected files, evidence links, risks and the exact capabilities requested — writable roots, permitted commands, runtime. Nothing writes until a person approves that precise scope.</p>
            </div>
          </div>
        </section>

        {/* Beat 5 — Sandbox & validation */}
        <section className="beat" id="teams" aria-labelledby="exec-h">
          <div className="beat-inner beat-grid">
            <div className="beat-copy">
              <span className="beat-marker">05 · Isolated execution</span>
              <h2 id="exec-h">A green test is evidence — not a guarantee.</h2>
              <p>Approved work runs in a disposable sandbox with no production credentials and deny-by-default networking. Validators are deterministic: the model never marks its own homework. Failures stay on screen.</p>
              <button className="btn btn-ghost" onClick={runValidation} disabled={runState === "running"}>
                {runState === "running" ? "Running synthetic validation…" : "Run synthetic validation"}
              </button>
              <span className="chip chip--amber" style={{ marginLeft: 10 }}>◆ Demo data</span>
            </div>
            <div className="glass" aria-label="Synthetic validation results" aria-live="polite">
              <h3>Sandbox prune <span className="mono" style={{ color: "var(--text-faint)", fontWeight: 400 }}>isolated · no prod creds</span></h3>
              {[
                ["session unit tests", "AC-1, AC-3", "passed"],
                ["legacy contract check", "AC-2", "failed"],
                ["lint", "—", "skipped"],
              ].map(([label, crit, outcome], i) => {
                const shown = runState === "done" || (runState === "running" && runStep > i);
                const running = runState === "running" && runStep === i;
                return (
                  <div className="check-row" key={label}>
                    <span aria-hidden style={{ color: outcome === "passed" ? "var(--fiber-mint)" : outcome === "failed" ? "var(--danger)" : "var(--signal-amber)" }}>
                      {running ? "…" : shown ? (outcome === "passed" ? "●" : outcome === "failed" ? "■" : "▲") : "○"}
                    </span>
                    <span className="grow"><b>{label}</b> · {crit}</span>
                    <span className={`chip ${running ? "chip--cyan" : shown ? (outcome === "passed" ? "chip--verified" : outcome === "failed" ? "chip--red" : "chip--amber") : "chip--muted"}`}>
                      {running ? "Running" : shown ? outcome : "queued"}
                    </span>
                  </div>
                );
              })}
              {runState === "done" && <p style={{ color: "var(--text-muted)", fontSize: 13.5, margin: "12px 0 0" }}>1 passed · 1 failed · 1 skipped — the failure is reported, not rewritten.</p>}
            </div>
          </div>
        </section>

        {/* Beat 6 — Receipt */}
        <section className="beat" aria-labelledby="rcpt-h">
          <div className="beat-inner beat-grid flip">
            <div className="glass" aria-label="Example execution receipt">
              <h3>Execution receipt <span className="chip chip--mint chip--verified" style={{ marginLeft: "auto" }}>● Tamper-evident</span></h3>
              <dl className="kv">
                <dt>Base</dt><dd>acme/billing-api @ 9f3c1a7</dd>
                <dt>Patch</dt><dd>sha256: demo-patch-digest…</dd>
                <dt>Toolchain</dt><dd>image digest recorded · lockfile hash recorded</dd>
                <dt>Policy</dt><dd>policy-2026.12.1 · approval appr_demo_7f2</dd>
                <dt>Result</dt><dd>1 passed · 1 failed · 1 skipped · coverage 66%</dd>
                <dt>Gaps</dt><dd>AC-3 validation missing — see report</dd>
              </dl>
              <p style={{ color: "var(--text-muted)", fontSize: 13.5, margin: "14px 0 0" }}>Rollback: discard the disposable branch. Merge remains a human action outside Northstar.</p>
            </div>
            <div className="beat-copy">
              <span className="beat-marker">06 · Reproducible receipt</span>
              <h2 id="rcpt-h">Results show what passed, what failed and what remains unknown.</h2>
              <p>Every run emits a receipt linking base commit, patch hash, toolchain digest, policy version, validation results and known gaps — reproducible by a reviewer, without exposing secrets. It is a tamper-evident record, not a promise that the code is correct.</p>
            </div>
          </div>
        </section>

        {/* Beat 7 — Workbench reveal */}
        <section className="beat" id="download" aria-labelledby="wb-h">
          <div className="beat-inner" style={{ textAlign: "center", marginBottom: 36 }}>
            <span className="beat-marker" style={{ textAlign: "center" }}>07 · Workbench</span>
            <h2 id="wb-h">Every answer has evidence. Every action has permission. Every result has verification.</h2>
            <p style={{ color: "var(--text-muted)", maxWidth: 640, margin: "0 auto" }}>
              The panel below is the real demo surface — synthetic data, safe local controls, no repository connected.
              Desktop builds are unsigned test artifacts until platform signing exists; see the download notes.
            </p>
          </div>
          <div className="dash-wrap">
            <DashboardPreview onOpen={(tab) => onOpenWorkspace(tab)} />
          </div>
          <p className="sr-only" aria-live="polite">Current story beat: {beatLabel}</p>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div>
            <a className="brand" href="#product" style={{ marginBottom: 14 }} aria-label="Northstar"><Logo />NORTHSTAR</a>
            <p>Evidence-to-change assurance for engineering teams. A change is not ready for review until its evidence map, permission snapshot, diff, validation and known gaps are linked in one reproducible record.</p>
          </div>
          <div>
            <h4>Product</h4>
            <ul>
              <li><a href="#how">How it works</a></li>
              <li><a href="#trust">Trust &amp; permissions</a></li>
              <li><button className="btn btn-ghost btn-small" style={{ paddingLeft: 0, border: 0, background: "none" }} onClick={() => onOpenWorkspace("evidence")}>Open the demo workspace</button></li>
            </ul>
          </div>
          <div>
            <h4>Downloads</h4>
            <ul>
              <li><a href="#download">Desktop distribution notes</a></li>
              <li><a href="#download">Source bundle (this repo)</a></li>
              <li><span style={{ color: "var(--text-faint)", fontSize: 13.5 }}>No signed installer is published from this preview build.</span></li>
            </ul>
          </div>
        </div>
        <div className="footer-base">
          <span>NORTHSTAR WORKBENCH · DEMO BUILD 0.1.0</span>
          <span>Synthetic data · No customer data · {backend === "static" ? "static scene fallback" : `${backend} scene`} · τ {tau.toFixed(1)}/20</span>
        </div>
      </footer>

      <button className="motion-toggle" aria-pressed={paused || reducedMotion} onClick={() => { if (reducedMotion) setReducedMotion(false); else setPaused(!paused); }}>
        {paused || reducedMotion ? "Motion paused — final frame" : "Pause motion"}
      </button>
    </>
  );
}
