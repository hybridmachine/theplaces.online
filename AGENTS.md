# AGENTS.md

Shared instructions for AI coding agents working in this repository. For full architecture details, commands, and conventions, also read [CLAUDE.md](CLAUDE.md) and the workspace skills under [.agents/skills/](.agents/skills/).

## Git & GitHub Workflow

- **Always use HTTPS for `git`:** Keep `origin` on HTTPS (`https://github.com/hybridmachine/a-view.git`) for `fetch`, `pull`, `push`, and `clone`. Do not switch the git remote to SSH.
- **Branch off `main`** for each feature or fix, and keep `git status` clean before committing (never stage stray captures, temporary databases, or unrelated untracked files).
- **Squash-merge PRs** after both `Checks/Node 24` and `Checks/Node 26` pass.

## Core Repository Rules

- **Zero runtime dependencies.** Use Node.js ≥ 24, TypeScript ES modules, `node:sqlite`, and vendored Three.js. Keep all npm packages in `devDependencies`. Build with `npm run build` and publish compiled files from `dist/`.
- **Check every script.** Keep new modules in the TypeScript project and run `npm run check`. Register any new JavaScript configuration script for syntax and type checking. See [Developing A View](docs/typescript.md) for module and comment conventions.
- **Never dirty `data/world.sqlite`:** Always run local dev servers, experiments, and browser validation suites against a throwaway SQLite file via `A_VIEW_DB`.
- **Spec-first workflow:** Write a design spec in `docs/superpowers/specs/YYYY-MM-DD-<slug>-design.md` and an implementation plan in `docs/superpowers/plans/YYYY-MM-DD-<slug>.md` before implementing features, and append an **As built** section with measured metrics on close-out.
- **Local CI parity before pushing:**
  ```sh
  (for f in scripts/deploy.sh deploy/*.sh; do bash -n "$f" || exit 1; done)
  shellcheck scripts/deploy.sh deploy/*.sh
  npm ci
  npm run check
  npm test
  npm run docs
  ```

## 3D geometry and railings

Apply these rules across all 3D spaces, including the cabin, Old Oak and the Celestial.

- **Prevent z-fighting.** Give each exposed surface one owner. Faces may share edges, but overlapping coplanar or nearly coplanar faces can flicker. Cut back or recess the backing behind trim, jambs and inlays. Never mask an overlap with arbitrary offsets, render order, disabled depth testing or camera changes.
- **Separate handrails and guards.** Use the same flight dimensions as the walker. Keep the sloping grip inside the stair opening and the level guard outside it. Check the full width of rails, caps and fittings against the deck edge, nearby rails and walking path.
- **Fit the joints.** Join rail runs at a shared post or fitted return. Stop crossbars at their supports. Seat each baluster on a tread, stringer or deck and fit its top to the underside of the rail. Check both sides of every flight, especially at corners and turns.
- **Test the built meshes.** Add regression checks for [coplanar overlaps](test/oak-overlap.test.ts) or [ray hits at the same depth](test/ship-render.test.ts). Probe gaps between rails and guards and both ends of each baluster. Verify [stair clearances](test/oak-stairs.test.ts), headroom and tread picking.
- **Inspect in motion.** Move past seams at close range and shallow angles from both directions in the browser. Walk up and down, look back from each landing and verify keyboard and tap navigation. For the Celestial, run `node scripts/check-ship-browser.ts --circuits` against the temporary server. Matching visibility frames alone cannot rule out flicker or intersecting rails.

## Workspace Skills

Read the relevant skill under `.agents/skills/` before editing its area:
- `space-and-interior` — 3D yard, cabin interior shell/trim/lighting, furniture recipes, live window views
- `browser-validation` — Playwright browser suites (`scripts/check-space-browser.ts`), visual review captures, ABBA speed checks
- `feature-lifecycle` — spec-driven planning, CI parity, documentation sync, PR hygiene
- `shared-world-simulation` — shared deterministic simulation, SQLite persistence, SSE streaming
- `space-art-assets` — offline yard and interior art asset pipelines
- `deploy-theplaces` — Ubuntu deployment, Caddy, systemd, SQLite WAL backups
