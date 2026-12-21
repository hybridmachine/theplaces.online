# Moored ship qualification

See the [design](../specs/2026-12-20-celestial-qualification-design.md) and [matrix](2026-12-18-celestial.md#6-measure-and-release-the-moored-ship).

1. #103 Capture fixed views, moves, control pairs, off-axis and reverse views. Review each numbered frame against its plate. Walk keyboard and touch routes.
2. #104 Measure entry, all passes, resident art, steady motion and repeated visits. Address avoidable work without compromising culling pairs. Rerun on the integrated code.
3. #105 Exercise interruption, failure, opt-outs, accessibility and fallback paths. Correct failures and record retries.
4. #106 Register scripts, run linked suites against disposable SQLite, retain selected evidence and record limits. Apply the release gate before changing defaults. Recheck defaults and overrides after any switch. Run parity and both Node jobs before squash merge. Keep unresolved items visible on the board.

## As built · 20 December 2026

[Results and known limits](../../ship-validation/phase-6/README.md) · [Measured design](../specs/2026-12-20-celestial-qualification-design.md#as-built--20-december-2026)

1. Scored all 21 views. Fourteen qualified. All 88 route and 233 storyboard visibility comparisons matched.
2. Profiled five cold entries and ten repeat visits. Full-detail walking stayed within the 120-call and 250,000-triangle limits. Cold construction and first update exceeded 100 ms.
3. Passed the 19 recovery scenarios and both keyboard and emulated phone circuits.
4. Recorded 225/226 space checks, the isolated passing repeat of the missed timing and 1,202 passing Node tests. Left the preview opt-in. Default-on and subsequent opt-out confirmation remain on [#106](https://github.com/hybridmachine/theplaces.online/issues/106).
