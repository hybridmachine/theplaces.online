# A View

A full-window, living oil painting. The first scene is **The Lakeside Cottage**, in the fictional Stillwater Valley.

![The Lakeside Cottage, a painted landscape with an old oak, a stone cottage, and a quiet lake](public/assets/lakeside-day.png)

## Run locally

Node.js 24 or newer is required. There are no third-party runtime dependencies or installation steps.

```sh
npm start
```

Open **http://127.0.0.1:4173**. `PORT` selects a different port. `A_VIEW_DB` selects a different SQLite file. The default world is saved in `data/world.sqlite`; retain this file and its SQLite sidecars when backing up a running world. Restarting the application preserves the world epoch and history.

```sh
npm run check
npm test
```

## Deploy to the web

The [Ubuntu deployment guide](docs/deployment.md) configures **theplaces.online** on standard HTTP/HTTPS ports using Caddy, Node.js 24, and systemd. It includes SSH deployment scripts, persistent world data, daily SQLite backups, health checks, and application rollback.

```sh
bash scripts/deploy.sh setup YOUR_SSH_TARGET
bash scripts/deploy.sh deploy YOUR_SSH_TARGET
```

HTTP redirects to HTTPS; Caddy obtains and renews certificates automatically. See the guide for DNS and firewall prerequisites before running setup.

## What works in this first prototype

- Full-viewport daytime and nighttime oil paintings, with subtle GPU water/foliage movement and authored night illumination.
- Server-authoritative calendar: exactly 365 world days per 30 elapsed real days. Daylight varies seasonally at a fictional latitude of 49° north.
- Continuous seasonal sun paths, an inclined lunar orbit with daytime phases, and a rotating star field, sampled from shared world time. Celestial disks pass behind clouds, hills, and oak leaf gaps. Rain, smoke, reeds, and birds use displayed real time.
- Selective wind motion in six painted grass tufts and four oak leaf clusters, with fixed attachments, shared passing gusts, and restrained leaf flutter.
- Persistent surface moisture: a damp foreground path, a shore stone, a small puddle, and sparse oak drips after rain. These traces dry over elapsed real minutes.
- Occasional shared lake ripples: a reflection briefly breaks and settles at one of three fixed water locations. Weather and light permit sparse opportunities; opening the page never starts one.
- A quiet cottage routine: two independent room lights, a casement that opens in fair weather, and smoke from a persisted hearth. A single implied resident completes short interior tasks before each change.
- One persisted nest-building study: a bird collects strands and delivers them before material is added. Its action position agrees across visitors. Nine deliveries complete the initial nest; there is no fabricated subsequent breeding cycle.
- A familiar bird that returns to a fixed oak perch after construction, rests behind the trunk, and sometimes visits the cottage roof. Its sparse opt-in call follows the same committed action across visitors.
- Transactional SQLite state and event records. Catch-up after downtime produces the same nest, cottage, surface state, and causal event order as continuous execution.
- Field notes open from the labeled header button. A first visit leads with observations at the oak and cottage. Returning visitors see a recap derived from committed events, with browser-local visit memory. Local follows, opt-in synthesized sound, fullscreen where supported, and a local pause that does not stop the world.
- Private light studies available through the **a view.** mark. They do not change server state. **Return to live** restores the current shared time.
- Narrow-screen panning by dragging the landscape, keyboard-accessible controls and dialogs, and reduced-motion support.

Controls fade after 12 seconds of inactivity. Move the pointer, tap, or use the keyboard to reveal them. The page remains available as a static painting when WebGL is unavailable.

## Dynamic sky

Cloud positions are derived directly from the shared elapsed time and the analytic integral of the existing wind model. Reloading, resuming, or reconnecting samples the current arrangement without replaying frames. Light studies change the calendar and weather while clouds continue moving. Local pause freezes all displayed inputs. Reduced motion holds the current cloud position while weather and illumination continue to change; turning it off rejoins shared time.

Sun, moon, and stars use a common sky coordinate system at 49° north. The camera faces east with a 100° horizontal field of view; viewport cropping happens after projection. Bodies rise behind the painted ridge and can travel above or outside the frame. The orbital approximation follows the fictional 365-day year and a 29.53059-day lunar phase cycle, including inclination and slow nodal motion. A half-degree disk receives a constant 1.5× artistic size multiplier for readability. Moon phase shading faces the sun and its dark hemisphere conceals stars. Reduced motion holds celestial geometry and phase while contrast follows live illumination. The original calendar lighting, bird/cottage schedules, and surface-weather rules are preserved.

The renderer composites clear sky, celestial light, two cloud layers, and a landscape with shared day/night coverage. Thin clouds attenuate celestial light spatially; opaque clouds and foreground hide it completely. The lake receives a small broad sky tint. The alpha mask describes sky visibility, not general depth: birds still use the existing overlay order, and cloud-shaped reflections, terrain shadows, and a precise astronomical model remain outside this version.

The original paintings remain intact. Missing or invalid sky assets, insufficient GPU limits, shader failure, and context loss show the appropriate original day/night painting without a procedural moon over its baked clouds. Restoration replaces the complete GPU resource set and reveals it only after a full frame.

The unlinked developer preview is [http://127.0.0.1:4174/dev/sky-study.html](http://127.0.0.1:4174/dev/sky-study.html). Run it against a temporary database:

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4174 npm start
```

Open that HTTP address in the browser while the server is running. Opening `public/dev/sky-study.html` directly as a `file://` page cannot load the application's modules. With a regular `npm start`, use port 4173 instead.

The preview opens at equinox sunrise and provides a world day/hour scrubber, calendar playback at normal/day/lunar-cycle speeds, seasonal and lunar fixtures, camera calibration, horizon and trajectory guides, and visibility diagnostics. It also retains independent elapsed/motion time, cloud cover, a controlled moon pose, layer visibility, alpha/transmission inspection, context-loss simulation, and production-shader pixel checks. Press **H** to hide its controls. It never writes fixture inputs to the world.

Run `scripts/check-celestial-browser.mjs` with the same optional Playwright setup to check ridge crossings, daytime phases, star occlusion, controls, crops, and moving-sky upload cost. `CELESTIAL_RECORD=1` additionally records rise time-lapses and real-speed motion using FFmpeg; `CELESTIAL_FRAME_DIR` selects a directory for intermediate frames. `SKY_VALIDATION_DIR` selects an output directory for the celestial, sky browser, and display checks. They write `celestial-browser-results.json`, `browser-results.json`, and `display-results.json`, respectively, so all three suites can share a directory. See [celestial validation](docs/celestial-validation/README.md) for results and recordings.

`scripts/check-sky-browser.mjs` automates shader, lifecycle, fallback, viewport, and performance checks using optional development-only Playwright. `scripts/check-sky-display.mjs` exercises visitor controls and clock boundaries. Set `SKY_PREVIEW_URL` for a different local port, `BROWSER_EXECUTABLE` for an existing Chromium binary, and `SKY_LONG_CHECK=1` for a one-minute crossing. The asset exporter uses optional development-only Sharp; neither package is a runtime dependency. See [verification results](docs/sky-validation/README.md) for measurements and remaining physical-device validation.

## Foliage wind

Ten authored patches bend on small meshes while their brush texture stays attached. The base painting contains repaired backgrounds beneath those patches; moving leaf coverage reveals the sky behind it. Trunks, main branches, rocks, the cottage, and most vegetation stay fixed. Motion is sampled directly from shared elapsed real time, with stable variation between patches and a common passing breeze. Reduced motion holds the entire pose, including wind amplitude, while lighting can change.

Foliage uses a separate two-texture WebGL pass. The dynamic sky starts with the intact foreground as soon as its own assets are ready, independently of foliage loading. Once validated, the repaired base and moving foliage activate together in a complete frame. An invalid or missing foliage bundle retains the intact dynamic sky; a draw failure restores it with the same selected sky layers. The original full paintings remain the WebGL/sky fallback. General bird/branch depth ordering and moving foliage shadows remain outside this version.

The existing `/dev/sky-study.html` preview includes calm, breeze, gust, and two-subject pilot fixtures, a rest-pose control, patch/attachment guides, and production foliage pixel checks. `scripts/prepare-foliage-assets.mjs` reproducibly exports the registered layers using optional Sharp; `scripts/check-foliage-browser.mjs` runs optional Playwright validation with the same environment options as the sky suite. See [foliage validation](docs/foliage-validation/README.md) and [artwork provenance](ARTWORK.md).

## Scope and honest limits

This is the first visual and continuity prototype. The spring landscape is painted into registered day/night plates; foliage does not yet grow, lose leaves, or accumulate snow. Blending these plates is an art experiment, not a full relightable 3D scene. The clock and season labels continue advancing, and the interface identifies the spring artwork study.

The nest study ends when construction finishes; the same bird then follows a limited perch/shelter routine. Aging, breeding, generations, visible human inhabitants, squirrels, ecological resource budgets, physical water accumulation, additional scenes, and region transfers remain design work. Ambient distant birds are visual effects. Smoke particles are sampled from persisted hearth activity rather than stored individually; the implied cottage resident has a coarse indoor routine, not a complete life simulation. Surface moisture uses persisted normalized artistic reservoirs, not a conserved physical water budget. The sky is an approximate procedural study, not an astronomical ephemeris. Sound is synthesized ambience, not a spatial ecological soundscape.

The world is shared by browsers connected to the same server. The application binds to loopback; the production configuration exposes it through Caddy. SQLite is a deliberate small-prototype substitute for the planned PostgreSQL infrastructure; this version is a single-process deployment. Every stream update sends a complete bounded snapshot, so a reconnect does not depend on replaying stream deltas. Out-of-order responses cannot replace newer state or rewind the displayed clock. The view holds just before the earliest pending bird, cottage, or routine decision boundary until a committed snapshot includes its effects. Expired snapshots trigger a bounded HTTP refresh even when the stream has silently stalled; overlapping refreshes share one request.

## Structure

- `shared/world.js`: scene registry, clock, environmental functions, and continuous bird trajectories.
- `shared/cottage.js` and `shared/lakeside-cottage.js`: deterministic indoor routines, committed poses, bounded smoke sampling, and authored window geometry.
- `shared/bird.js`, `shared/lakeside-bird.js`, and `public/bird-renderer.js`: persistent bird routines, fixed perches and flights, and subject-only bark occlusion.
- `public/cottage-renderer.js`: neutral window repairs, independent emission, a hinged casement, and atomic optional-asset lifecycle.
- `src/store.js`: transactional state, scheduled action completion, and event history.
- `src/server.js`: static delivery, world snapshot API, and shared event stream.
- `public/painting.js`: WebGL art rendering and lightweight Canvas animation.
- `shared/wind.js` and `shared/sky.js`: pure wind integration, deterministic cloud state, and celestial pose.
- `shared/celestial.js` and `shared/celestial-projection.js`: continuous orbital directions, inclined lunar phases, seeded stars, and projection into the authored sky camera. `shared/solar.js` retains the exact legacy calendar declination curve.
- `public/sky-renderer.js`: premultiplied sky composition, validated assets, cached celestial uploads, and GPU resource ownership.
- `shared/foliage.js` and `shared/lakeside-foliage.js`: deterministic breeze sampling, anchored mesh weights, and the authored patch layout.
- `public/foliage-renderer.js`: validated foliage bundles, registered atlas blending, mesh rendering, and GPU resource cleanup.
- `public/dev/sky-study.html`: isolated fixed-input preview and production-shader assertions.
- `public/app.js`: timing synchronization, controls, field notes, and private preview state.
- `public/field-notes.js`, `public/visit-memory.js`: optional return recaps, displayed-note progress, and local visit memory.
- `shared/field-notes.js`, `src/notes-store.js`: fixed factual wording, validated history intervals, and indexed milestone selection.
- `public/world-client.js`: snapshot ordering, monotonic display time, action boundaries, and reconnect recovery.
- `public/scene-description.js`: precise accessible descriptions and quiet announcements for meaningful changes.
- `public/sound.js` and `public/ambient-score.js`: opt-in water, shared bird calls, sparse distant replies, wind-driven leaves, and action-timed casement sound.
- `test/world.test.js`: timing, causality, restart, catch-up, and shared-state checks.
- `test/world-client.test.js` and `test/sound.test.js`: response races, stalled streams, delivery consistency, announcements, concurrent audio toggles, and bounded automation.

The larger architecture and next milestones are in [DESIGN.md](DESIGN.md). Artwork provenance and generation prompts are in [ARTWORK.md](ARTWORK.md).

## License

This project is available under the [MIT License](LICENSE).

The 3D view uses a vendored copy of three.js 0.170.0 (MIT, [licence](public/assets/vendor/three-LICENSE.txt)) at `public/assets/vendor/three-0.170.0.module.js`.

## Weather traces

Rain fills four normalized surface stores on canonical ten-real-second ticks. Requests and render frames do not change the integration grid. Browsers sample the fractional tick within the snapshot lease; local pause and connection expiry hold the displayed state. Reduced motion removes falling drips and holds ripple motion while surfaces can slowly dry. Private light studies use local dry/wet fixtures and never alter the shared stores.

The version-2 migration preserves the world's epoch, nest, and events, and starts surface memory dry at the upgrade timestamp. Existing history is not backfilled. Keep a pre-upgrade SQLite backup: the old version-1 application cannot read the migrated database. Very long catch-up advances in bounded batches and HTTP returns 503 until the current checkpoint is available.

A small optional two-texture pass draws registered wet paint before moving foliage. Asset failure omits the entire effect and preserves the original landscape. The new **After rain**, **Drying path**, and **Surface memory** controls are in the existing `/dev/sky-study.html` preview. `scripts/prepare-weather-assets.mjs` reproduces the atlases with optional Sharp; `scripts/check-weather-browser.mjs` runs the focused checks with optional Playwright and the same local-server/browser environment variables as the sky suite. See [weather validation](docs/weather-validation/README.md) and [the implementation plan](WEATHER_TRACES_IMPLEMENTATION_PLAN.md).

## Cottage life

The implied resident follows daylight and weather on a fixed 30-real-second decision grid. Independent lights, a fair-weather casement, and a hearth change only after committed 8–20-second interior tasks. Opening takes four seconds, with a fixed hinge and a painted dark recess behind the original panel. Hearth smoke disperses for up to 64 seconds after extinction and follows shared wind. Reduced motion omits smoke and uses the last settled casement pose until completion; pause freezes all displayed state. Private studies use fixed local cottage states.

Version 3 introduces this resident at upgrade time without inventing earlier history. The migration preserves environment, epoch, nest, and existing events, and adds structured event payloads and note visibility. Keep a pre-upgrade SQLite backup: earlier application versions cannot read a version-3 world. Only the first evening main-room light per world day appears in ordinary notes; repetitive routines remain in durable simulation history.

The cottage uses an independent optional two-texture pass after weather and before foliage. Neutral repairs fully cover baked window light, then separate warm emission depicts each room. Invalid assets disable the entire cottage layer and its smoke together; the original static painted cottage remains, and accessible text identifies this fallback. Existing dynamic sky, weather, and foliage continue independently.

The developer study includes six cottage fixtures and individual light/opening controls. `scripts/prepare-cottage-assets.mjs` exports the atlas pair with optional Sharp; `scripts/check-cottage-browser.mjs` checks rendering, lifecycle, and display modes with optional Playwright. All browser suites accept `SKY_GPU=metal` as an opt-in for Chrome's ANGLE Metal backend. See [cottage validation](docs/cottage-validation/README.md), [the implementation plan](COTTAGE_LIFE_IMPLEMENTATION_PLAN.md), and [artwork provenance](ARTWORK.md).

## Familiar bird

After the final nest delivery, the bird departs from the existing nest along an authored route. A thirty-real-second decision grid chooses long rests, fair-weather departures, shelter in rain/wind, and an optional late-afternoon roof visit. Flights last four to nine real seconds. Ordinary oak/shelter rests last five to twelve real minutes, roof pauses twenty to sixty seconds. It settles behind fixed bark at night. No visit starts or accelerates an event.

Version 4 preserves pending legacy deliveries, the completed nest, world epoch, weather, cottage state, and event history. Upgrades introduce the new routine at upgrade time without backfilling earlier habits. Keep a pre-upgrade SQLite backup; rolling back to version-3 code also requires restoring that compatible database. The deployment scripts already create a SQLite backup before activation; the [deployment guide](docs/deployment.md) explains restore and rollback.

Only the first roof arrival and three qualifying branch returns on distinct world days can add bird field notes. Routine action records stay in durable history without creating unread-note signals. The nest remains complete; no eggs or later biological stages are implied. Current bird and nest descriptions follow the displayed snapshot during pause.

The original small Canvas silhouette is retained. A 96 × 96 subject canvas applies a fixed trunk mask without repainting any scenery; roof travel changes scale continuously. This adds no image assets or GPU textures. Invalid bird art omits the subject independently of the other layers. Reduced motion holds the last settled pose until committed arrival; private light studies omit the bird.

The old eight-second local chirp timer is replaced by rare shared phrase actions, committed five seconds ahead. Sound remains off until explicitly enabled. Muting, pause, studies, hidden tabs, or expired timing cancel pending phrases; late arrivals skip missed calls. General water ambience remains cosmetic. The bird's three-note phrase is synthesized and does not claim an authentic species song.

The developer study adds oak, roof, shelter, and flight fixtures, a bird-action time slider, and route/occluder guides. Run `scripts/check-bird-browser.mjs` with the same optional Playwright settings as the other browser suites; `BIRD_RECORD=1` also records real-speed routes using Playwright's optional FFmpeg component. `node scripts/check-bird-state.mjs` measures day/month/year catch-up. See [bird validation](docs/bird-validation/README.md), [combined engagement review](docs/engagement-validation/README.md), and [the implementation plan](BIRD_FAMILIARITY_IMPLEMENTATION_PLAN.md).

## Listening by the lake

The existing sound button now includes a restrained leaf layer, an occasional distant answer to the oak bird, and a soft casement creak. Leaf swells use the same elapsed-real-second gust sampler as the oak artwork; only the crest is audible (roughly 20% of a sampled hour), and rain softens them. A stable action-ID choice lets about 45% of heard bird calls receive a quieter two-note answer 3.4–4.7 real seconds later. This unnamed distant bird is cosmetic ambience, with no added inhabitant, history, or field-note facts. The casement creaks once as an existing committed opening/closing action starts moving; lights and hearth changes do not invent door sounds.

Everything remains off until the visitor enables sound. Mute, hidden tabs, pause, private light studies, and expired world timing cancel the new details; missed sounds are skipped. A brief wait for a committed snapshot silences details but retains a heard call's potential answer while the snapshot lease is valid. That answer requires fresh timing before it can play and is skipped if its start has passed. The existing water bed remains during pause and light studies. Reduced motion suppresses casement sound while its visible pose is held. Voices use a maximum 250 ms look-ahead, deduplicate shared actions, and disconnect on completion or cancellation. Stereo placement is subtle, with a mono fallback. No audio assets, runtime dependencies, world migrations, or server behavior are added.

The private [listening study](http://127.0.0.1:4177/dev/sound-study.html) offers four 20-second fixtures: a distant answer, leaves, the casement, and rain. The selected detail plays on its own by default; **Include lake ambience** adds the quiet background for comparison. Bird and casement cues begin at two seconds, and the breeze fixture starts beside a gust crest. Live event frequency is unchanged. Water now has its own low-gain layer, so it cannot drown out the voices; short noise grains distinguish leaf rustle and rain patter. Run a local server on port 4177 (or use `/dev/sound-study.html` on your existing server), then press **Listen**. The fixtures never write to the world and stop when hidden.

`scripts/check-sound-browser.mjs` uses optional Playwright, `SKY_PREVIEW_URL`, `BROWSER_EXECUTABLE`, and `SOUND_VALIDATION_DIR`; it checks actual study playback, compares each detail against background signal levels, and renders an audio sample. `scripts/check-sound-firefox.mjs` runs the same native signal comparison in installed Firefox with a temporary profile; `FIREFOX_EXECUTABLE` overrides its Windows default. The silent `/dev/sound-check.html` page also exposes those signal checks for manual browser review. See [sound validation](docs/sound-validation/README.md) for results and remaining listening/device review.

## Field notes and return visits

Opening **Field notes** on a return visit shows up to two short observations about recorded changes since the previous live view. Nest completion, the established branch habit, the first roof visit, additional nest material, and a main-room light are eligible. Current observations and the latest 20 notes appear below the recap. Matching observations share an expandable entry with a count and date range. Expanding a group keeps the notebook in place. Its event name stays above the scrolling dates until the group ends, and Close stays in the notebook header. Older milestones are retrieved separately, so a long absence does not lose them behind repeated cottage notes. The writing uses fixed, factual templates.

Visit memory stays in this browser. A new navigation begins a visit, a reload preserves its recap, and returning to an existing tab after 30 real minutes without a live observation starts another. Hidden, paused, disconnected-at-boundary, and private-study views do not advance the saved live observation. Reading progress is separate: a failed or pending recap does not clear the unread dot, and notes arriving while the panel is open remain unread until it is reopened. Pause holds the timeline as well as the painting; studies identify notes as shared-world history. **Forget visit memory** clears the visit history and saved spot. Choose **Undo** before closing Field notes to restore both. Follow stays saved. Storage restrictions leave the notes usable for the current visit.

The read-only `/api/notes` endpoint validates a scene/history identity and event-ID/sequence anchors for an exclusive-start, inclusive-end interval. It returns at most two typed facts with supporting references. Identity metadata and an event index are additive SQLite changes; field notes do not themselves alter simulation rules or event scheduling. A replaced world or incompatible cursor starts a fresh baseline. The endpoint never advances the simulation or stores a visitor profile. Existing snapshots still carry only 20 recent notes plus compact history metadata.

Run `node scripts/check-field-notes-state.mjs` for month/year query measurements. `scripts/check-field-notes-browser.mjs` uses the same optional Playwright, `SKY_PREVIEW_URL`, `BROWSER_EXECUTABLE`, and `SKY_GPU` configuration as the existing suites; its default preview port is 4175. `NOTES_VALIDATION_DIR` selects the output directory. It includes desktop/portrait copy fixtures, reloads, pause, studies, request failure/retry, storage denial, and cross-tab reading. See [field-notes validation](docs/field-notes-validation/README.md) and [the implementation plan](FIELD_NOTES_IMPLEMENTATION_PLAN.md).

## Keep this view

Choose **Keep this view** (the camera icon on narrow screens) in the yard, on either floor of the cabin, through the telescope or in the original painting. The next complete frame opens in a held preview. Add an optional note of up to 160 characters, then choose **Download image**. The PNG keeps the viewport crop, with the place, displayed world date, view mode and note beneath it. The image is limited to 2560 pixels on its longest edge. Controls, dialogs and notifications stay out of the picture.

In 3D the picture shows the current rendering quality, including live windows as drawn. Through the telescope the full circular field, shaded edge, brass rim and dark surroundings stay in the image. Opening the preview stops walking. Escape closes the preview at the same spot and aim. At the eyepiece a second Escape steps back.

The camera is unavailable while the lens is shaded against the sun, the telescope is opening or the doorway is fading. If the camera had keyboard focus, focus moves to **Step back** when the lens shades or **Follow** during a doorway fade. If a capture is interrupted, use **Try capture again** once the view you want is visible.

In the original painting the renderer copies the visible WebGL painting, Canvas inhabitants and weather, and scene shading together before the GPU drawing buffer clears. The original image participates when the painting is fading in or running in fallback mode. The captured pixels and calendar stay fixed while the visitor types, the viewport resizes, or the world advances. No extra capture readbacks run during ordinary viewing.

Paused views keep their held time. Private light studies identify the selected study and its displayed study time. Disconnected views and static fallback carry explicit labels, including combinations of these modes. A fallback without a world snapshot has no invented world date. Reduced motion keeps the pose already on screen. Closing the dialog preserves the previous viewing mode and returns focus to the control.

Failed capture offers an explicit recapture. Failed encoding or download dispatch retains the image and note for retry. **Open image** lets the browser handle saving directly; after a download starts, **Open last downloaded image** remains available in the dialog until the next download or navigation. The acknowledgement says “Download started,” because the page cannot confirm that the browser saved a file. Notes and images stay in memory for this visit, with no upload, database change, saved-view gallery, or new dependency.

The [storyboard](docs/storyboards/keep-this-view.pptx) records the intended experience. `public/view-capture.js` handles compositing, caption layout, and immutable metadata; `public/keep-view.js` owns the dialog and asynchronous export lifecycle. `scripts/check-keep-view-browser.mjs` checks the real renderer, downloads, modes, retries, keyboard focus, and narrow layouts using optional development-only Playwright and Sharp. It accepts `SKY_PREVIEW_URL` (default port 4176), `BROWSER_EXECUTABLE`, `SKY_GPU`, and `KEEP_VALIDATION_DIR`. Use `KEEP_3D=1` for the yard, cabin and telescope. See [validation results](docs/keep-view-validation/README.md).

## Quiet coincidences

A small disturbance occasionally spreads through the painted lake reflection and disappears over 8–12 real seconds. Three authored open-water locations preserve shoreline and reed clearance. A one-minute decision grid considers fair-weather, daylight opportunities at a 1-in-24 chance, with at least twelve minutes of rest after an episode. Three simulated months averaged roughly one ripple every two real hours; long empty stretches are expected. This is a sparse artistic response model, not a fish population or feeding simulation.

Accepted episodes and their timing persist in version-5 world state. Restart, catch-up, and different visitors agree on the same phase; late visitors skip completed episodes. Migration introduces the feature at upgrade time without backfilling past ripples, preserving the existing world and note identity. Version-4 code cannot open a version-5 world. If activation fails after the migration has committed, the release script restarts the previous release and, when that release is unhealthy with the migrated world, puts back the backup it took just before activation and keeps the replaced files under `failed-activation-*` in the backup directory. A manual `rollback` to version-4 code after a healthy upgrade still requires restoring a compatible database with the procedure in [the deployment guide](docs/deployment.md).

The shader locally displaces existing lake paint with subdued broken arcs, using the existing seven sky textures. An optional shader failure redraws the original sky program; context loss retains the original-painting fallback. Local pause holds the phase; reduced motion and private light studies omit it. There is no sound, field note, unread signal, or automatic announcement. Current descriptive text mentions a ripple only while the effect is being drawn within the crop. The default narrow portrait crop can exclude all three sites; panning reveals the lake without relocating events.

`shared/coincidences.js` owns decisions, state validation, boundaries, and phase sampling; `shared/lakeside-coincidences.js` records the fixed water geometry. The [developer study](http://127.0.0.1:4181/dev/sky-study.html?fixture=Quiet%20ripple) has location/phase controls, a one-ripple playback button, and footprint guides. Use the port of your running server; start it against a temporary database for testing. `node scripts/check-coincidences-state.mjs` measures cadence and day/month/year catch-up. `scripts/check-coincidences-browser.mjs` defaults to port 4181 and accepts the existing optional Playwright/browser settings plus `COINCIDENCE_VALIDATION_DIR`; `COINCIDENCE_RECORD=1` records a short real-speed clip with Playwright's optional FFmpeg component. See [validation evidence](docs/coincidences-validation/README.md) and [the implementation plan](QUIET_COINCIDENCES_IMPLEMENTATION_PLAN.md).

## Walking the yard and cabin

**[The Old Oak preview](http://127.0.0.1:4173/?oak=1)** opens a curved stair on the garden side of the oak. Walk forward at the little door, climb three shallow steps and circle the trunk in the Great Fork. On touchscreens tap a tread, floor or door and drag to look. Return by the same stair or use Return to arrival. [Storyboard](docs/storyboards/old-oak-treehouse.pptx) · [Plan](docs/superpowers/plans/2026-12-13-old-oak-treehouse.md) · [Walk checks](docs/oak-validation/README.md)

From the Great Fork, turn right for the Workshop, Cottage Lookout and Nest Hide. The low window looks onto the same branch and bird as the yard. Leaves may cross the east edge and visiting never summons the bird. Follow Fern Passage to the Lake Gallery and Water Porch. To the left the Library leads to a Reading Nook and Lantern Walk. Return by the Tea Room or Little Kitchen. The Old Gallery is beyond the trunk. The upper rooms and root stair are still closed. A missing exterior leaves the original yard. A failed hall load keeps the little door closed. A failed window shows opaque glass. The preview requires the 3D view and interiors, and a saved treehouse place falls back to arrival with the preview off.

Open **http://127.0.0.1:4173/** to walk the yard and enter the cabin in 3D under the shared sky. The 3D view is the default and falls back to the painting if it cannot start. **http://127.0.0.1:4173/?space=0** opens the painting directly; that page never loads three.js, the 3D view's modules or its art. **http://127.0.0.1:4173/?interior=0** opens the 3D yard alone with the cabin door kept shut (no stencil buffer, no interior built).

The yard is built to look painted: ground, lake, drystone wall, the stone cabin under its slate roof, the old oak, the woods and a small grove beyond the wall, grass, reeds and flowers, and four rings of far hills, all textured from a painted art bundle, then drawn through a painterly pass that lays brush and canvas over the near and middle distance. Cards are fixed in the world and never turn to face you. The yard is alive as the painting is: wind moves the oak, woods, grass and reeds (toward the south); the cottage's two front windows glow when their rooms are lit and the main room's casement swings open and shut; smoke rises from the chimney when the hearth burns; rain falls round you and darkens the path and shore stones, leaves a small puddle and drips under the oak; a fish now and then leaves rings on the lake; and the small bird of the oak rests, flies and brings twigs to its nest while three distant birds cross the far sky. All of it is the same world the painting shows (the same snapshot and samplers, so the lit rooms, the casement, the bird's place and the rain's wetness agree with the 2D page); only the rain's streaks and the distant birds are yours alone. The light studies and reduced motion behave as in the painting, and nothing you do changes anything. The bird is small and the oak's leaves hide its nest and its shelter from the arrival view, so it takes some finding.

- **On a touchscreen**, tap a clear spot on the path or cabin floor to walk there. Drag to look around. Tap the front door to enter or leave. **Walking help** beside the weather and time shows the controls for your current location. The instructions open above the caption, or beside it in short landscape windows. Tap or click the same link again to close them.
- **W A S D** walk; hold **Shift** to walk faster. Walking follows key positions, not letters: on other layouts use the keys in the same places, such as **Z Q S D** on French AZERTY. Where the browser reports the keyboard layout (Chromium), the on-screen hint names the keys as printed; elsewhere it says W A S D.
- The **arrow keys** turn and tilt: left and right turn, up and down tilt. **Q** and **E** also turn, and dragging looks around.
- The **Return** button (**Back to view** on phones) appears after you move or look around and goes back to the painting's view (fading out and in from indoors).
- Walking up to the cabin's front door opens it on its own; walking through fades into the entry hall, and walking back out returns to the yard. The interior and its realistic material textures (`lakeside-interior-v1`) are loaded and built lazily when first needed (approaching the door, or on load when returning to a remembered indoor spot), so yard arrival and `?space=0` pay no extra downloads. Inside the cabin, the painterly post-process is turned off so rooms draw crisply straight to the WebGL2 canvas with realistic wood grain, floorboards, dark timber baseboards, bright white glazed porcelain, woven fabric and rugs, heritage painted lime plaster and four seamless matte wallpaper patterns (ticking stripe, willow botanical, meadow wildflower sprig, and block-print diamond trellis), dressed hearthstone, brushed/cast metals, and woven wicker, with subtle surface sheen under vertex-baked light and zero runtime scene lights. Six windows and the open door show the live painted yard outside, drawn into the frame itself (at most three at once on `full`, two on `light` and `plain`). Daylight through the windows by day, and the lamps' and the fire's light after dusk, all follow the shared world and its clock, so every visitor sees the same lamps lit at the same moment. All eighteen rooms are furnished: the whole ground floor (entry hall, living room, kitchen, dining room, study, closet passage, master bedroom, ground-floor bathroom, laundry and pantry) and the whole upper floor (landing, library nook with roof-pitch sloped bookcases, second and third bedrooms, sky room, upstairs bathroom, box room and linen cupboard). Queued rooms build in two stages — floor 0 one a frame after the door is wanted (flushed on entering), then floor 1 quietly in background frames (flushed when approaching or climbing the stair, or on load when starting upstairs). A queued room's furniture is drawn only when the visitor is in that room or it can be seen from the visitor's room, one of its doorways is in view, and — across floors — the stairwell opening itself is in view.
- **Pictures in the cabin.** Twenty-two public-domain works hang in eleven rooms. Look for blue seaweed prints along the stairs, two views of Mount Fuji in the third bedroom and photographs of the Moon just outside the sky room. [See the collection](docs/superpowers/specs/2026-12-12-cabin-wall-art.jpg) or [browse the museum records](docs/superpowers/specs/2026-12-12-cabin-wall-art-design.md#hanging-schedule). The frames show plain paper while the pictures load or if the image file is unavailable.
- **Look through the telescope** upstairs in the sky room. Come close to the brass tripod and choose **Look through telescope**. Drag or use the arrow keys to aim through the skylight. Choose **Step back** or press Escape to return to the same spot. Try **Night** under **Study the light** for a private night sky. The lens shades itself near the sun.
- The eyepiece follows the shared sky and clouds. Look for Venus in twilight and for Mars, Jupiter, Saturn, Uranus and Neptune on clear nights. The 12° field reveals fainter stars. The planets move on the cottage's accelerated calendar, so Earth's observing dates won't predict a sighting here. Each planet is enlarged for legibility. Four use stills from [NASA Goddard's Hubble tour](https://svs.gsfc.nasa.gov/14022), while Venus and Mars are drawn in code. See [artwork credits](ARTWORK.md#sky-room-telescope).
- Standing still for a few seconds remembers where you stopped (in the yard or inside the cabin, with its floor), in this browser only; the next visit starts there. **Forget visit memory** in Field notes also forgets the place. Your position never reaches the server.

Without WebGL2, if any file of the yard art bundle is missing or broken, or if the 3D context is lost, the page returns to the painting. If the interior texture bundle fails to load, the cabin falls back to the yard's textures and stays enterable; if the interior itself fails to build, the door stays shut and the yard carries on.

**Tiers.** A browser that cannot render to half-float colour buffers cannot run the painterly pass and starts on `plain` for good. Otherwise the view starts on `full` (the painterly pass at full resolution in the yard). After a short settling time it measures frame intervals (an interval over 2 seconds is a stall or a hidden tab and is set aside, though a run of more than eight in a row counts as a very slow device); if their median is clearly slower than 24 fps (more than 8% over a 24 fps frame, so below about 22 fps) it steps down to `light` (the pass at 0.6 of the resolution) and measures again, then to `plain` (no pass, the scene drawn straight to the screen). It only ever steps down, and locks once a tier holds. Indoors always renders directly to the canvas without the painterly pass. For captures and checks, `?check&tier=full|light|plain` starts locked on a tier.

**The art bundles.** `public/assets/lakeside-space-v1/` holds thirteen WebP files at quality 0.9 (about 1.8 MB; the budget is 4 MB) described by `export.json`: nine surfaces, the door, window and lit-window panels, and one atlas of cards (oak sprays, woods, dabs, grass, reeds, flowers). Every yard slot is painted in code from fixed seeds by `scripts/space-painter/`, so two exports on one machine are identical. Re-export with `node scripts/prepare-space-assets.mjs` (`--only slot,slot` for some slots); it also writes the contact sheet `docs/space-validation/art-sheet.png`. To supply a generated plate instead, save it as a PNG at `artwork/lakeside-space-v1/plates/<slot>.png` with that slot's dimensions and alpha convention (see `artwork/lakeside-space-v1/plates/README.md` and [ARTWORK.md](ARTWORK.md)), then re-export; plates are never overwritten. No yard slot uses a plate yet. Inside the cabin, `public/assets/lakeside-interior-v1/` holds 15 WebPs totalling 2,384,368 bytes within the 2.5 MB budget. Fourteen use quality 0.9, including six photographic-realism plates under `artwork/lakeside-interior-v1/plates/` (`plaster`, `floorboards`, `wood`, `fabric`, `hearthstone`, `wicker`), three deterministic procedural surfaces (`porcelain`, `metal`, `rug`), four procedural matte heritage wallpaper patterns (`wallpaper-stripe`, `wallpaper-botanical`, `wallpaper-sprig`, `wallpaper-trellis`), and one clamped 2048 × 2048 explorer cartography & specimen atlas (`explorer-atlas`, compositing the `storm-ship.png` maritime oil painting plate with procedural world/star/coastal charts, butterfly specimen plate, and brass instrument dials, lazy-loaded on stair approach or floor-1 start for the upstairs sky room). The fifteenth is a separately loaded 2048 × 2048 picture atlas at quality 0.82. Re-export with `node scripts/prepare-interior-assets.mjs`, which also writes [a contact sheet](docs/interior-validation/art-sheet.png) showing each repeating surface tiled 2 × 2 and each atlas once.

**Honest limits.** Both the 3D yard and the cabin interior are on by default, yet no frame rate has been measured on a phone or an integrated GPU, and touch navigation has been checked in Chromium phone emulation, while Safari, Firefox and physical phone walking remain unverified; the only numbers are from an Apple M1 in headless Chromium/Chrome. The painting's living things (wind, the cottage's lights, casement and smoke, rain and its traces, the lake's rings, the bird and its nest, distant birds) are in the 3D view, but the bird and its nest are hard to find among the oak's unchanged leaves and are weakest there. Saved views use the displayed resolution. The exported telescope rim can differ slightly at antialiased edges. Indoors, rugs use a procedural flatweave texture rather than a patterned woven rug plate, wallpapers are procedural heritage prints rather than scanned paper plates (and bathrooms have no ceramic wall tile), grounding uses soft darkened floor strips rather than cast shadows, and switches, taps and interior doors remain non-interactive. The telescope's stars are synthetic and its planetary portraits have fixed detail and orientation. The narrow skylight and weather can leave all six planets out of sight for long stretches. `scripts/check-space-browser.mjs` (152 checks; for the cabin's clear-noon capture it starts its own second server on a free port (`NOON_PORT` sets one), on a temporary database with its clock moved to a clear noon) and `scripts/capture-space-review.mjs` (the owner's review pack; `--life` takes the living things) default to port 4190. See [yard validation evidence](docs/space-validation/README.md) and [interior validation evidence](docs/interior-validation/README.md), which list plainly what still looks weakest.
