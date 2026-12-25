# TypeScript migration

1. Inventory scripts, runtime entry points and tooling. Pin compatible development
   tools in the lockfile and measure the initial compiler diagnostics.
2. Configure no-emit checking and ESLint across first-party code. Keep the
   service and rollback entry points stable while moving first-party code to TypeScript. Build browser modules locally.
3. Type the storage, history and HTTP boundaries. Resolve diagnostics across
   shared, browser, test and command-line modules. Keep data and rendering
   behavior stable. Split large modules by responsibility.
4. Add source documentation, TypeDoc generation and contributor guidance.
   Install development tools in CI and wire in the gates.
5. Verify coverage, negative checks, documentation generation, runtime and test
   behavior using temporary databases. Record measured results and limits.

## As built

The approved build covers Node, browser and offline painter modules.
Tests and developer tools use Node's native TypeScript support. See the
[design and measured results](../specs/2026-12-24-typescript-design.md#as-built)
and [development guide](../../typescript.md) for validation. The
[strict follow-up](2026-12-24-strict-typescript.md) closes the initial compiler gaps.
