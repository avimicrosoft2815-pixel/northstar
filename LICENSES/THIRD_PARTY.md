# Third-party licenses

Northstar code in this repo is MIT (see `LICENSE`). Runtime/build dependencies and their
licenses are enumerated in `SBOM.spdx.json` (generated from `package-lock.json` — regenerate
per release with `npm run sbom` and review this file when deps change).

Current direct dependencies: react, react-dom (MIT), zod (MIT), vite + @vitejs/plugin-react
(MIT), typescript (Apache-2.0), vitest (MIT), @types/* (MIT), electron + electron-builder
(MIT / Apache-2.0 — desktop scaffold only). Fonts: no bundled webfont in this slice (system
stack); if a licensed WOFF2 family is added later, record its license + copyright notice here
before shipping. Icons/marks: original inline SVG authored for this repo.
