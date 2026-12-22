# The Celestial · Scale and glass

[Helm repair and whole-ship depth check](depth/README.md) · [Before](depth/before.jpg) · [After](depth/after.jpg)

**Phase 6 · [Moored release review](phase-6/README.md)** · [Seven updated views](phase-6/sightlines/README.md) · [Initial storyboard review](phase-6/frames/README.md) · [Entry and rendering](phase-6/performance/README.md) · [Failure recovery](phase-6/recovery/README.md)

**Boarding is available by default.** Approach the upstairs Sky Room pedestal and choose **Step aboard**. Use `?ship=0` to disable boarding. [Release qualification](phase-6/release/README.md) covers the ordinary URL, saved places, emulated touch, failures and walking costs. All 21 moored views meet the visual criteria. At phone width, pan for the outer deck, desk and casks. See the [earlier loading measurements](phase-6/loading/README.md) for the change in entry cost.

On Apple M1, the full-detail repeat ran at 30.03 fps with 97.8 ms cold construction and first update. The [release measurements](phase-6/release/README.md#release-measurements) retain the earlier long frames and both cottage timing misses alongside their repeats.

**Phase 0 archive.** For the original boarding route, see [The first visit](phase-2/README.md). The captures and costs below describe the earlier scale study.

Continue to the [weather deck](phase-3/README.md) and the [living deck](phase-4/README.md) for the furnished rooms and working stations.

The [lower hold and unseen watch](phase-5/README.md) cover frames 15–20, including the two depths and the crew’s response to tea service.

[Phase 0](https://github.com/hybridmachine/theplaces.online/issues/65) · [Plan](../superpowers/plans/2026-12-18-celestial.md) · [Storyboard](../storyboards/celestial.html) · [Cabin measurements](baseline.json) · [Deck measurements](study.json)

**Decision.** Keep the live Sky Room and two independent cameras. The plain view preserves the telescope, chart, glass edge and scale change. The full view adds a small bend toward the edges. The red rope slides across the cabin as you move, while the chart and brass telescope stay fixed in the room. The water surface stops at the curved wall. Looking forward, the cork blocks the end of the neck.

| [04 · Full](04-rail-full.jpg) | [04 · Plain](04-rail-plain.jpg) |
| --- | --- |
| ![Red rope, telescope and chart](04-rail-full.jpg) | ![Same rail without the color target](04-rail-plain.jpg) |
| [One second later](04-wave-full.jpg) | [After a keyboard strafe](04-strafe-full.jpg) |
| ![The wave changes below the rope](04-wave-full.jpg) | ![The knot moves to the left edge](04-strafe-full.jpg) |

### Original controls

The first study used a short deck strip and four preset views from the Sky Room pedestal. The walkable preview replaces those presets with continuous movement and a climb action.

### 0A · Approach and inactive cost

The keyboard route starts just inside the [doorway](01-doorway-day-ship0.jpg) at [7.6, 9.5]. It passes the [telescope at dusk](01-approach-dusk-ship0.jpg) and [stops by the stand](02-walk-day-ship0.jpg) at [2.00, 10.34] using the usual collision checks. The harness separately poses a [room overview](01-room-day-ship0.jpg) and the [day](02-broadside-day-ship0.jpg) and [dusk broadside](02-broadside-dusk-ship0.jpg) at [1.93, 10.32]. A second keyboard move turns the [glass obliquely](02-oblique-day-ship0.jpg). The [day](telescope-day-ship0.jpg) and [dusk eyepiece](telescope-dusk-ship0.jpg) have their own camera.

All 16 paired canvas JPEG hashes matched with the flag off and on before boarding. The eyepiece comparison excludes the page controls and circular mask. The saved eyepiece images include both. The default and disabled-interior checks also found no entry action. The ordinary furniture recipe requests the shared dimensions module. The preview and study modules load only on entry.

Chrome 159.0.8154.110, Apple M1 Metal via ANGLE, full tier, 1440 × 810 at DPR 1. Day 135 at 15:30, 19:42 and 00:30, motion enabled and sampled at 1,234 s. The night fixture lights only the Sky Room lamp and extinguishes the fire. The Sky Room was seventh of 18 furnished rooms in both runs, with 11,880 vertices and eight meshes. Queue build times were 35.9 ms off and 35.1 ms on.

| Upstairs u1 | Calls | Triangles | Geometries | Textures | Programs | Median off | Median on |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Day | 41 | 372,130 | 73 | 26 | 35 | 1.975 ms | 1.880 ms |
| Night | 43 | 377,890 | 74 | 26 | 36 | 1.655 ms | 1.760 ms |

Each median uses the last five of six warmed 20-draw batches with GPU readback at the boundaries. No measured resource count grew during the batches. Timing varied under concurrent testing, so this table uses a separate browser run with the Node suite stopped. These samples measure cabin draws only.

### 0B · What lines up

The original model still has 1,905 vertices and 2,538 triangles across five material ranges. Tests check bounds, tips, basis directions and the inverse at the knot, transom, three mastheads, bowsprit and two off-axis points. The local eye is 1.60 m above the deck, or 10.67 mm on the model. The camera matrices agree to less than 0.001 CSS pixels at all 15 aimed landmarks per tier before optical distortion. This tests projection math. The images show visibility and occlusion separately.

| Plan bearing, degrees toward port | Stern | Station 17 m | Bow |
| --- | ---: | ---: | ---: |
| Telescope | −127.1 | −130.1 | −134.0 |
| Daybed | −62.7 | −65.3 | −68.9 |
| Storm painting | +154.2 | +155.9 | +157.9 |
| Globe | −177.2 | −177.4 | −177.6 |
| Paired dials | +96.0 | +101.6 | +109.1 |

The study records the plan centers and the built targets separately. On the 390 × 844 portrait screen at 75° vertical FOV, a left turn from the [telescope](04-portrait-telescope-full.jpg) reveals the [daybed](04-portrait-bed-full.jpg) without moving the eye. The desktop vertical FOV was 67.67°.

### 0C and 0D · Motion, glass and recovery

The rail strafe moved the eye from station 18.00 m to 17.00 m and shifted the projected telescope pivot from x = 878.2 to 875.4 CSS pixels while the knot crossed much of the frame. At a fixed eye, the sampled water vertex rose from −4.405 m to −4.263 m in one second. The [mast](05-mast-full.jpg) grows when [walking forward](05-forward-full.jpg). Turning to port frames the [real painting behind the lines](06-painting-full.jpg).

| Posed view | Full calls | Full triangles | Plain calls | Plain triangles |
| --- | ---: | ---: | ---: | ---: |
| Rail | 130 | 187,984 | 129 | 187,982 |
| [Mast](05-mast-full.jpg) · [plain](05-mast-plain.jpg) | 23 | 122,922 | 22 | 122,920 |
| [Cork](07-cork-full.jpg) · [plain](07-cork-plain.jpg) | 24 | 125,358 | 23 | 125,356 |
| [Sky Room skylight](08-roof-full.jpg) | 99 | 489,254 | 98 | 489,252 |

Counts include every pass. The skylight is the only live opening aboard. Full tier uses a single 1440 × 810 room target at this viewport. Disabling the optical pass mid-visit kept the [direct skylight view](08-direct-full.jpg). A separate forced interruption with the skylight active returned both tiers to [the same pedestal pose](02-recovery-full.jpg) with the miniature present. The [telescope reopened](telescope-reentry-full.jpg). A furniture test checks that the original ray hits, bell jar and stand survive a throw during the index override.

**Limits for the next phase.** The initial rail misses the proposed 120-call budget by 10 on full. The live roof view exceeds 250,000 triangles on both tiers, as does the existing u1 cabin camera. Profile doorway visibility and the yard through the skylight before adding more rigging. This study establishes parallax and depth order. It does not validate sustained frame rate, mobile GPU performance, the full ship layout, the boarding transition, or finished storyboard detail. The open strip has one mast and no cabins, helm, crew events or night voyage. Keep the preview opt-in.

### Reproduce

Use separate terminals, a disposable database and the repository's development Playwright installation. Set `BROWSER_EXECUTABLE` to a local Chrome binary if needed. Set `SKY_GPU=metal` on a Mac to reproduce the hardware run.

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
```

```sh
SHIP_VALIDATION_DIR="$(mktemp -d)" node scripts/check-ship-browser.mjs --study
node --test test/ship*.test.js
```

The default browser command without `--study` captures the cabin only. Use `--study-only` for the deck. The harness prints the output directory. The JSON files retain the full matrix including filenames for uncommitted frames. Only the review selection is tracked.
