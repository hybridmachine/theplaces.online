# The Celestial · A working weather deck

[Phase 3](https://github.com/hybridmachine/theplaces.online/issues/68) · [Visit design](2026-12-18-celestial-design.md) · [Frames 05–08](../../storyboards/celestial/plate-2.jpg)

Keep the hull moored, compass steady, camera on the walking plan and room at true scale. Make each working station legible at arm’s length, with brass on high points, worn timber, rope under tension and a trace of an absent sailor. Offer nearby named controls and direct picks. Returning from a close view restores the walking pose. The two bells retain distinct labels and sounds.

- **05 · Quarterdeck** (#89). A signed helm value moves the spokes, rope drum, pointer, tiller and curling wake. Show both stops, release and centering. Look aft from the stern bench across the gold lettering. Keep a mitten by the compass.
- **06 · Main deck** (#90). Three trim marks drive a bounded rig, cloth and running lines. Use displayed wind and time. Let the same shade travel across the grating and mess. Dress the boat and pin rail and keep the home pull clear.
- **07 · Forecastle** (#91). One travel fraction moves windlass, links and anchor. Stop at the mark, haul from any point, and let the fish react. Bound the sea to the glass and hull. Retain the safe stop beneath the jibs.
- **08 · Main top** (#92). Return to the climb origin. Connect globe, eye and wave marks to real room geometry through the existing matched cameras. Preserve foreground occlusion, free aiming, reply and atlas failure handling.

The local reducer owns current values and targets. Store only existing moored settings for reboarding. Pause, reduced motion, private light studies, unobstructed tread picks and the 0.90 m route remain supported. No changes to the world, v4 pose record, night passage or release flag.

## As built

The [weather deck review](../../ship-validation/phase-3/README.md) records 31 desktop views and 30 portrait views. The helm is bounded at ±24° and the chain travels 5 m. The 45-position rig sweep gave 2.518 m minimum weather-deck clearance and 2.758 m over the main top. The ladder landing at station 15.82 m, 0.75 m to starboard, clears the three sight lines at all trim marks. The separate foreground and mapped-room tests cover the mizzen obstruction and the missing atlas.

Both keyboard circuits, both 30-tap circuits, mid-flight reload, exact ladder return and 87 visibility comparisons passed. The dusk reply changed 23,073 pixels from the lookout. All 59 ship tests and 1,160 local tests passed, including the existing trim and companionway checks. The [measurement record](../../ship-validation/phase-3/browser-results.json) covers Chrome on Metal with phone emulation. Frame 08 still costs 141 calls and 278,404 triangles, and the 3× telescope view draws 558,582 triangles. The transparent shoal and enclosed chain trunk are local visual approximations. Release profiling remains in Phase 6.
