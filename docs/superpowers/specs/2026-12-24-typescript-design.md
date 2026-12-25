# TypeScript, lint and API reference

Type checking must cover the HTTP server, deterministic world, browser views,
workers, developer studies, command-line tools and tests. Check the installed
types for the exact vendored Three.js release without editing the vendor file.
Keep the production release self-contained, preserve the service entry point
and don't change the persisted world or require npm packages on the host.

The owner approved a browser build. Migrate first-party modules to TypeScript.
Use erasable syntax for native Node tools and tests. Compile the runtime to
ES modules, keeping existing JavaScript URLs. Type-check all sources without
emitting as a separate CI gate. Generated documentation and tooling dependencies stay out of the release.

Use flat ESLint configuration for module scope, correctness and size. Split
large units at natural ownership boundaries and prevent new oversized modules.
Document contracts, units, failure modes and surprising decisions. TypeDoc
should produce a navigable reference from the sources with one local command.

Verify both supported CI Node versions, check that a deliberate bad type and
lint violation fail, and test the existing release entry point on a disposable
database. Measure coverage and record remaining limitations below.

## As built

The migration converted 339 JavaScript modules and pulled the inline study
code into checked modules. The main project includes 364 files. These cover
3 server files, 54 shared modules, 137 browser files, 63 scripts, 104 test
and fixture files and 3 type files. The separate tools project also checks
the ESLint configuration. The vendored Three.js distribution is unchanged.

The furniture module went from 4,221 lines to 371 plus thirteen modules for
materials, geometry and recipes. The default ESLint cap is 500 code lines.
Twenty-two older files have individual limits. Further splits should follow
the responsibilities in each file.

The compiler and type-aware ESLint passed. An in-memory script with an
unused string assigned a number failed with TS2322 and
`@typescript-eslint/no-unused-vars`. This first pass left three checks for
the [strict migration](2026-12-24-strict-typescript-design.md). They are
now enabled across the project.

TypeDoc generated 1,138 HTML pages. The final reference builds with warnings
treated as errors. Chrome loaded 115 modules for the full 3D scene, 33 for
the painting and 26 for the sky study without page or HTTP errors. Both
Celestial keyboard circuits and both 30-tap touch circuits completed.
All 88 visibility comparisons matched.

A clean install succeeded. Bash syntax checks and ShellCheck passed. The
284-entry release archive includes the compiled server and browser entry
points and excludes development studies, TypeScript source, the data
directory, npm packages and generated documentation.

Both Ubuntu suites ran 1,544 existing tests. Each passed 1,543 on the full
run. The year-long HTTP and streaming catch-up case exceeded its five-second
request deadline, including during an initial isolated retry. The unchanged
case passed on both Node versions on native Windows and in a fresh Ubuntu
session. In the latter session the compiled server took 8.93 s on Node
24.24.0 and 13.42 s on Node 26.15.1 for the whole case. The original server
also passed. These are single runs, not a performance benchmark.

The two new distribution regressions passed separately on both Node
versions. The six Linux deployment tests passed, including backups and
rollback. No deployment or production database changes were made.
