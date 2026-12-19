# Northstar design system

Tokens live in `tokens.css` and are imported by the web app. The landing palette is the
"living evidence field" system from the product brief: deep blue-black stage, cyan evidence
strands, mint for verified states, amber only for stale/conflict warnings, red only for blocked.

Rules:
- Status is never colour-only: every state also has a shape glyph (● verified, ▲ stale, ■ blocked, ◐ partial, ? unsupported) and a text label.
- Fonts: the brief calls for a locally bundled licensed WOFF2 family (e.g. Geist). This slice uses a local system sans stack so the demo has zero external requests; swapping in licensed WOFF2 files (with `font-display: swap`) is a drop-in via `--font-sans`.
- Motion respects `prefers-reduced-motion` and the in-page Pause-motion toggle.
