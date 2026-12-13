# Keep this view in the yard, cabin and telescope

**Implemented · 12 December 2026** · [Implementation plan](../plans/2026-12-12-keep-view-3d.md)

## The visit

From the living room, frame the lake through the mullion. Choose **Keep this view**, write a line about the weather, and download a PNG. The window, light and world date should still agree even if evening has arrived while you were writing.

Upstairs, follow Saturn to the edge of the telescope. Keep the view. The image should show the same off-centre planet, the brass rim and the darkness around it. Close the preview and keep looking through the glass at the same aim. The sky continues to move unless already paused.

The requested block covers all three places in one release. The following choices are proposed defaults. They extend the [existing painting export](../../../README.md#keep-this-view) and the [telescope experience](2026-12-12-sky-room-telescope-design.md).

## What goes in the picture

| Where | Keep | Leave out |
| --- | --- | --- |
| Yard, including `?interior=0` | Current framing, weather, life and the active render tier, including the painted finish where present | Any change of camera or upgrade to a higher tier |
| Cabin, on either floor | Furnishings, light, live window and doorway views exactly as drawn, including any fallback materials | Additional window renders or loading a missing asset for the picture |
| Telescope | Full rectangular viewport, circular field, dark surround, brass rings and radial shading | Sky outside the lens, aiming hint, target labels and the ordinary edge gradient |
| Painting, including automatic fallback | Current crop, opacity blend, animation layers, edge shading and existing labels | Any dependency on the 3D modules |

Keep the ordinary edge gradient once in yard and cabin views. Exclude controls, help, dialogs, status messages and cursor everywhere. Preserve the canvas aspect ratio and current resolution up to the existing 2,560-pixel long edge. The paper border and caption sit outside the image. No square crop, zoom, additional sky detail or reconstructed view.

Keep the cottage title, region and displayed calendar. Add **Yard**, **Cabin** or **Telescope** to the existing mode line and accessible preview description. For example, a paused private study reads “Telescope / Private light study: Night / Paused view”. Preserve reduced motion and connection qualifiers. Never infer an object name, room, or date from a later snapshot. Leave the painting's labels and filename conventions intact.

## One deliberate action

- Use the existing camera button, held preview, optional 160-character note, **Download image**, **Open image** and retry controls. Keep the camera accessible by touch and keyboard wherever the toolbar is available. Keep **Step back** reachable when controls fade.
- Stop any walking route, return glide, held movement or drag when opening the preview. Keep the walking pose and telescope aim. The first Escape closes the dialog and restores focus to the camera. At the eyepiece, a subsequent Escape returns to the room.
- Capture the next complete frame of the requested view. Temporarily disable capture during 3D startup, doorway fades, telescope loading and solar shading. Explain a shaded lens through the existing aiming hint. Never export a blank lens or bypass shading. A change of renderer or view before the copy cancels that request with an explicit retry for the newly visible view.
- Freeze the pixels and caption together. Editing, rotating the device, a late texture, loss of connection or loss of WebGL after the copy cannot change the held image. Encoding and download retries reuse it. Keep images and notes in page memory only. No gallery, uploads, Field notes events, or new place-memory fields.

## Why the toolbar needs attention

An offline layout probe at `a8d0e55` used the current HTML and CSS in headless Chrome 158 with touch emulation and system fallback fonts. It toggled the existing button in memory with **Back to view** visible. It did not run the renderer.

| CSS viewport | Current walking toolbar | With camera revealed | With camera at telescope |
| --- | --- | --- | --- |
| 320 × 568 | 1 row | 2 rows | 2 rows |
| 390 × 844 | 1 row | 2 rows | 1 row |
| 568 × 320 | 1 row | 1 row | 1 row |

At widths up to 400 px, two selectors can also hide both the Follow icon and its text. Use the camera icon with its accessible name on narrow screens, keep Follow visible and allow a compact Return icon where needed. Prefer a single row with 44 px touch targets. Check the actual controls with loaded and fallback fonts, including the telescope exit, before settling breakpoints.

## Capturing a complete frame

The existing pending request in `public/app.js` already runs synchronously after rendering. Keep that timing. The 3D canvas contains the finished yard or room, including the stencil window views. The telescope draws a rectangular sky. CSS supplies the circular aperture and hides the surrounding sky. Copying the canvas alone would reveal objects outside the eyepiece.

Use a single on-demand canvas copy with a renderer-specific composition step. Match the mask to the rendered diameter in CSS pixels, scaling to the destination from the actual viewport and backing buffer. The renderer caps pixel ratio at 1.6. Use the cottage's authored scene record for metadata because `SpaceView.scene` is a Three.js scene. Keep the painting compositor isolated.

No persistent drawing buffer, second scene render, additional frame loop, ordinary-frame pixel copies, new runtime package or server change. Preserve tier and live-window budgets. A failed copy must leave the live view usable.

## Release test

Compare a stable rendered frame to the preview and the preview to the decoded download for the yard, a cabin window and the eyepiece. Include a bright daytime sky to reveal mask leaks and a planet near the rim to catch a crop error. Confirm that a visitor can keep a view, type a note, save it and resume from the same place by keyboard and touch. Verify the original painting independently. Record the measurements and any device gaps in **As built** after implementation.

## Review follow-up

If capture becomes unavailable while the camera has focus, move focus to Step back at the eyepiece or Follow while walking. Keep the toolbar on one row just above 480 px. A retry during shading should explain that capture is temporarily unavailable. The eyepiece compositor must leave the original canvas scale and clip intact.

## As built

The camera now works in the yard, cabin, telescope and painting. The dialog binds each request to the renderer and view kind. If either changes before capture, the visitor must explicitly retry. The 3D path copies the finished canvas once, drawing the CSS edge shading or the eyepiece in capture coordinates. No persistent drawing buffer, runtime dependency, network upload or database change was added.

[Validation results and example downloads](../../keep-view-validation/README.md) cover 49 passing 3D checks and 62 passing painting checks. Six 3D downloads preserved the preview pixels exactly. The three yard tiers made zero idle copies. The first preview took 22–37 ms and the initial download became available in 34–107 ms across the six recorded examples. These are individual observations on this machine. The telescope's CSS and canvas rim antialiasing differs slightly. No sky leaked into the surround in the three comparisons.

All 925 Node tests, 137 syntax checks, per-file Bash parsing and ShellCheck 0.12.0 passed. The HTTP catch-up test required loopback access. Browser coverage used headless Chrome on macOS with emulated touch. Physical phones, native mobile save dialogs, Firefox and Safari remain unverified.

The [wider run and timing repeats](../../keep-view-validation/README.md#wider-regression-and-timing-repeats) recorded 142 of 147 checks passing with no page errors. The study and sky-room medians missed their budgets by 0.3 ms and 0.2 ms, and three comparisons between furnishing levels exceeded frame-time limits at one or more poses. All affected measurements met the original limits in isolation. The study and sky room took 34.2 ms and 32.3 ms in the repeat, compared with 34.4 ms and 32.6 ms on the original branch.

The [PR #50 follow-up](../../keep-view-validation/README.md#pr-50-follow-up) passed 53 of 53 3D checks. The camera uses its compact icon up to 600 px. Disabling the focused camera preserves keyboard navigation, shaded retries explain temporary unavailability, and drawing the eyepiece restores the canvas state.
