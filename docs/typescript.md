# Developing A View

Use Node 24 or 26 and run `npm ci`. The lockfile includes the compiler, ESLint,
TypeDoc, Playwright and Sharp. The deployed application uses Node built-ins
and the vendored Three.js distribution.

## Commands

| Command | Result |
| --- | --- |
| `npm run build` | Stage assets and emit browser, server and offline painter modules in `dist/` |
| `npm start` | Build and start the server |
| `npm run dev` | Build, watch TypeScript and static files, and restart Node on server changes |
| `npm run typecheck` | Check all first-party modules, including browser studies, scripts and tests, without emitting |
| `npm run lint` | Check correctness, imports, scope and module size |
| `npm run check` | Run both checks |
| `npm test` | Build and run the Node tests |
| `npm run docs` | Generate this reference in `docs/api/index.html` |

The HTTP catch-up integration test simulates a year of downtime with
real request deadlines. `npm test` runs `test/integration/*.test.ts` first
so the CPU-intensive mesh tests cannot delay the server's responses.
It then runs `test/*.test.ts` with the usual Node test concurrency.

Build before running a standalone tool that launches the compiled server or
serves a painter in Chromium. Use a temporary `A_VIEW_DB` for local experiments.
Edit sources outside `dist/`. A build replaces that directory.

## Type checking

All first-party modules share TypeScript's `strict` settings, including the
browser, workers, scripts, development pages, and tests. The tools project
inherits those settings and enables JavaScript checking for the ESLint
configuration. ESLint uses the TypeScript project service for rules that
need type information. Three.js stays vendored with declarations pinned
to the matching release.

Keep `noImplicitAny`, `strictNullChecks`, and `useUnknownInCatchVariables`
enabled. Let TypeScript infer local values and callback parameters. Give
module boundaries explicit types where they help callers. Check input
from storage, JSON, and browser APIs before using it. Handle missing values
where recovery is possible. For a required lookup, fail with a message
that identifies the missing resource. Narrow caught errors before reading
their properties. Avoid suppression directives and unchecked casts.

## Module boundaries

Keep deterministic rules in `shared/`. Pass in the clock, scene data and any
external state. The browser owns drawing, input and disposable graphics
resources. Only the server owns the database. Keep test instrumentation in
test helpers or the browser validation scripts.

Use explicit relative `.ts` import paths for local source files. Node can run
the tests and tools directly and TypeScript rewrites these relative paths on
emit. URL strings, worker URLs and absolute browser imports use the published
`.js` paths. Use `import type` for type-only imports. Keep Node syntax erasable.

Give a module one responsibility and export the smallest useful interface.
Keep functions and mutable state local to their owner. Extract related
helpers when a change would mix data, I/O and policy in the same module.
New modules have a 500-line limit excluding comments and blank lines.
ESLint caps the larger existing files individually. Remove a file's entry
from `existingLimits` when its responsibilities have been split.

## Comments and reference pages

Use a short `/** … */` comment on an exported contract. Describe the observable
result and explain units, time domains, ownership, side effects or failure
conditions when a caller needs them. Use `@param` for non-obvious arguments,
`@returns` for significant alternatives and `@throws` for errors callers
should handle. Let the signature carry the types.

Inside a function, explain why an invariant matters or why a plausible
alternative would break it. Keep that explanation beside the relevant code.
Remove comments that repeat the statement or describe obsolete behavior.
Run `npm run docs` after changing a public API and check the rendered page.
