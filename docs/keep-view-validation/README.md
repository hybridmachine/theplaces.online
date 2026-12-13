# Keep this view validation

## 3D capture · 12 December 2026

The [3D report](space-browser-results.json) records **49 passing checks** and no page errors in headless Chrome 158 on macOS with Node 26.13.1. The [painting regression](painting-regression.json) passed all 62 checks, including panning, static fallback, retries and download cleanup. Both used temporary data.

The six downloaded PNGs each matched their held preview exactly inside the caption border. These times are single observations from button activation until the preview was populated and the initial download enabled. The wider regression suite was also running. Different hardware, browser load and image sizes will change the timings.

| View | CSS viewport | Preview | Download ready |
| --- | --- | ---: | ---: |
| Yard, full | 1280 × 800 | 22 ms | 107 ms |
| Yard, light | 1280 × 800 | 37 ms | 91 ms |
| Yard, plain with interior disabled | 1280 × 800 | 32 ms | 86 ms |
| [Living room window](living-window.png) | 1280 × 800 | 25 ms | 75 ms |
| [Saturn](lens-Saturn.png) | 1280 × 800 | 24 ms | 42 ms |
| [Venus near the rim](lens-Venus.png) | 390 × 844 touch | 24 ms | 34 ms |

The yard and living-room comparisons against the visible world averaged under 0.49 intensity levels per channel on a 0–255 scale. All three yard tiers made zero idle copies. Each request copied the space canvas once.

For the telescope, the test compares a browser screenshot of the masked field with the preview. The mean absolute channel differences inside the lens were 0.22 for Saturn, 0.31 for Venus and 0.30 for the landscape daylight view. The corresponding rim differences were 1.41, 4.58 and 0.89 because CSS and Canvas smooth the circular edges differently. All three surrounds were opaque with zero stray sky pixels beyond the rim. The outer radii stayed within one output pixel of the expected values at desktop, phone and capped high-DPI sizes.

The checks also cover keyboard and touch input, Escape and focus, a late planet texture, rotation, solar shading during capture, doorway fade, private study, pause, reduced motion and WebGL loss before or after the copy. The four toolbar states were checked at 320 × 568, 390 × 844, 568 × 320, 844 × 390 and 1280 × 800.

### PR #50 follow-up

The [review run](review-results.json) passed all 53 checks with no page errors. The four toolbar states also held one row at 481 × 800 with the compact camera button. The new checks verify that focus moves from the camera to Follow during a door fade and to Step back during solar shading, that retrying during shading explains why capture is unavailable, and that the high-DPI lens leaves the canvas transform and clipping region intact.

### Wider regression and timing repeats

The [full space suite](space-regression.json) passed **142 of 147** checks on an Apple M1 with no page errors. All five misses involved timing. Its draw-call assertions passed. The table preserves the original results alongside isolated measurements taken after the suite finished.

| Check | Measurement | Limit | Full run | Isolated repeat |
| --- | --- | ---: | ---: | ---: |
| 90 | Study build | 40 ms | 40.3 ms | 34.2 ms |
| 116 | Sky-room build | 35 ms | 35.2 ms | 32.3 ms |
| 107 | Living room at night against 4c | +0.010 | +0.012 | +0.004 |
| 119 | Living room by day against 4d | +0.010 | +0.019 | +0.004 |
| 119 | Second pose at night against 4d | +0.010 | +0.011 | −0.007 |
| 128 | Living room at night against 4e | +0.010 | +0.013 | −0.004 |
| 128 | Second pose at night against 4e | +0.010 | +0.012 | 0.000 |

The [room repeat](isolated-builds.json) alternated three fresh visits per version with the original public files from `a8d0e55`. The original study and sky-room medians were 34.4 ms and 32.6 ms. The [frame repeats](isolated-frames.json) used the suite's `measureAbba` helper for both day and night at the affected poses, with four balanced context pairs (24 paired measurements per case). The signed numbers measure the difference between furnishing levels as a fraction of a yard frame. The isolated measurements met the original limits. They cover the affected cases only.

## Original painting validation

The original study used Windows, Node.js 24, headless Chrome and a disposable SQLite world.

### Experience and rendering

The [desktop dialog](desktop.png), [portrait dialog](portrait.png), [download error](download-error.png), and [downloaded PNG](keepsake.png) show the implemented flow. The painting and caption in these images come from deterministic test fixtures.

The core [browser report](browser-results.json) records 43 passing checks with no page errors. It covers:

- Comparison with the actual displayed WebGL painting, Canvas animation overlay, and scene shading.
- A preview whose pixels and metadata survive note edits, advancing world time, and viewport resizing.
- A real browser download whose bytes match the prepared PNG. The painted region of the postcard matches the held preview exactly.
- Live, paused, private-study, reduced-motion, expired-connection, and static-fallback labels, including combined modes and fallback without a world date.
- Controls and dialogs at 320, 390, 800, and 1440 CSS pixels, plus short viewports, Escape, and focus restoration.
- Failed capture, failed PNG encoding, blocked download dispatch, retry, cancelled asynchronous work, and object-URL cleanup.

The [additional browser report](extra-browser-results.json) checks visitor panning in both GPU and fallback modes, high-DPI sizing, the 2560-pixel capture limit, modal keyboard focus, retained captures during GPU context loss, and removal of the faded download link from the tab order.

The screenshot comparisons allow small compositor rounding differences. At the same output resolution, the postcard's painted area must match its held preview exactly. CSS image rectangles use snapped edges in fallback captures; this preserves the displayed crop rather than independently rounding the destination width.

### Original automated checks

The original five tests in `test/view-capture.test.js` passed, covering calendar conventions, immutable metadata, combined mode labels, undated fallback, and Unicode caption wrapping.

The full unit suite, run serially without browser tests competing for CPU, reports **104 passed, 3 failed, and 1 skipped**. All three failures are in the existing Bash-based deployment tests and also reproduce from unchanged commit `89aa6ff` on this Windows host. The skipped deployment test requires the unavailable `sqlite3` command. The server catch-up test timed out during concurrent browser work and passed in the final isolated suite. No deployment code changed for this feature.

## Reproduction

Start the server with a temporary `A_VIEW_DB` and `PORT=4176`. With development-only Playwright and Sharp available to Node, run these commands from a second shell.

```sh
export KEEP_VALIDATION_DIR="$(mktemp -d)"
node scripts/check-keep-view-browser.mjs
KEEP_3D=1 node scripts/check-keep-view-browser.mjs
node --test test/view-capture.test.js
npm run check
node --test --test-concurrency=1 test/*.test.js
```

`SKY_PREVIEW_URL`, `BROWSER_EXECUTABLE`, `SKY_GPU`, and `KEEP_VALIDATION_DIR` configure the browser run. `KEEP_EXTRA=1` runs only the additional painting checks and writes `extra-browser-results.json`. An ordinary run includes both painting groups in `browser-results.json`. `KEEP_3D=1` writes `space-browser-results.json` and six PNGs. Browser tests use isolated contexts and pin displayed time locally without changing shared-world actions.

## Coverage limits

Desktop Chrome and emulated viewport/device-pixel ratios were checked. Physical iOS/Android save dialogs, mobile keyboards, Safari, and Firefox still need device review. The page acknowledges download initiation, not successful filesystem saving. The Open image fallback and the retained last-download link support browsers that handle image saving differently.
