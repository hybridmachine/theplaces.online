# Strict TypeScript across the project

All application, worker, study, script and test sources must use the same
strict compiler options. Remove the exceptions for inferred parameters,
nullable values and caught errors. Keep checks enabled for the ESLint
configuration and all first-party files.

Describe data where it enters the program. Narrow unknown inputs, distinguish
absent values from required invariants, and keep state transitions and
release URLs stable. Avoid type and lint suppression directives, unchecked
escape types, and weakening build settings to accommodate individual files.

Verify strict compilation and linting, run the tests with a disposable world,
generate API documentation, and record any remaining gaps here.

The long-idle HTTP test exposed consecutive synchronous database batches.
After an HTTP catch-up response, the server can skip a background batch
for one update interval when no stream has subscribed. This preserves the
simulation order, transaction bounds, HTTP deadlines and retry policy.

## As built

The original strict run reported 18,614 diagnostics across 364 files. The
final project checks 399 TypeScript files, including 3 server files, 56
shared modules, 153 browser modules, 75 scripts, 109 test and fixture
modules, and 3 shared declaration and type files. A separate project checks
the ESLint configuration with the same strict settings. No type or lint
suppression directives, explicit `any` types, non-null assertions, or double
casts were found in the final source audit.

An in-memory negative probe produced TS7006 for an implicit parameter,
TS2322 for an invalid null assignment, and TS18046 for property access
on an unknown caught value in all three compiler configurations. Strict
compilation and ESLint passed on Node 24.24.0 and 26.15.1. The TypeDoc
reference contains 1,527 HTML pages. The default ESLint limit remains 500
code lines. Splitting the bird fixture removed its exception and four
more existing limits were lowered.

Chrome loaded 120 modules on the full scene, 34 on the painting, and 27
on the sky study without page or HTTP errors. Two keyboard circuits, two
30-tap circuits, and 88 visibility comparisons passed for the Celestial.

A fresh Ubuntu installation added 134 development packages. Bash syntax
checks and ShellCheck passed. The 302-entry release archive includes
the compiled server, browser entry point, and ship worker. It excludes
TypeScript source, developer pages, generated reference pages, data and
npm packages.

The first Linux runs picked up changing test fixtures. The rerun covered
115 tests per runtime with no failures, including the deck archive, mesh
disposal, cabin lighting and puzzle export helpers. Both versions passed
the two distribution tests. The year-long HTTP and SSE test exposed a
background timer competing with requests for catch-up work. With the
timer change it passed in isolation on Node 24 (22.56 seconds) and Node
26 (19.89 seconds) without changing the five-second request deadlines.

The clean Node 24 run exposed CPU contention when the year-long
catch-up test ran alongside the mesh suites. The other 1,545 tests
passed. The npm command now runs the HTTP integration test first,
then the parallel tests. Its assertions and deadlines are unchanged.

On a fresh Ubuntu install with Node 24.24.0, the final `npm test` passed
all 1,546 tests with no failures, cancellations or skips. The integration
group took 15.34 seconds and the parallel group took 661.33 seconds.
The Node 26 checks include the full compiler and lint gates, TypeDoc,
the original suite and targeted reruns of its failures. The reordered
suite ran end to end on Node 24. No production database or deployment
was touched.
