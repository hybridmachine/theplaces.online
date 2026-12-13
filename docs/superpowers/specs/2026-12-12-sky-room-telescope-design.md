# Looking through the sky-room telescope

**One telescope block · 12 December 2026**

[Implementation plan](../plans/2026-12-12-sky-room-telescope.md)

## Why this block

The [upstairs furnishing brief](2026-11-24-cabin-interior-part-4e-upper-living-bedrooms-furnishing-design.md)
saved one request for after the cabin was complete. Visitors should be able to look through the brass telescope and see stars and planets.
With all eighteen rooms furnished, the [observatory](2026-11-30-sky-room-explorer-observatory-design.md) is a good place to give people a reason to return at night.

The first release includes **Venus, Mars, Jupiter, Saturn, Uranus and Neptune** together. Each needs a reachable sighting,
a distinct appearance, a documented image decision and a repeatable browser check. They share one clock and one eyepiece.

The test of the idea is a quiet minute at the eyepiece. A small group of stars drifts across the glass. A cloud takes the faintest stars first.
On another evening Jupiter's cloud bands or Saturn's rings might come into view. Looking away leaves the visitor standing exactly where they were.

## A visit

1. Walk upstairs into the sky room. Within 1.75 m of the built tripod, a small **Look through telescope** button appears beside Walking help.
   Use the button by touch, click or keyboard. Keep floor taps and walking keys unchanged on approach. There is no automatic entry.
2. A circular field fills most of the shorter screen dimension, surrounded by a dark edge with a fine brass rim. Start along the tube.
   Drag or use the arrow keys to aim within the roof opening. Keep a single 12° field for the first version. Stop at the frame without snapping to objects.
3. In daylight the view shows sky and clouds. Venus can linger in the brightening sky before sunrise.
   At night the visitor can pick out faint stars and occasionally the moon or another planet.
   Keep the existing private Night study available for a daytime visit, clearly labelled as a study. Opening the telescope never changes time or weather.
4. **Step back** or Escape immediately restores the room, focus and walking controls. Keep the exit visible even when the usual controls fade.
   Return to arrival still goes home. Neither aiming nor opening the eyepiece changes the remembered walking pose.

Keep the accessible description specific to the mode, controls and displayed conditions. Do not announce a body behind clouds or off screen.
Preserve pause, reduced motion, connection status and study labels. The visitor can aim a still sky. No automatic camera travel, target list,
rewards, observations written to Field notes, or new server events.

## What fits through the skylight

The present tripod points almost due north. I tested a mirrored placement on an in-memory copy of the blueprint at `064eb89`.
This is a proposed layout change. It still needs a visual review from the doorway and beside the daybed.

| Measure | Current | Proposed |
| --- | ---: | ---: |
| Tripod plan position and turn (radians) | [4.9, 9], −1.91 | [2.1, 9], +1.91 |
| Stool with its atlas | [4.22, 9.72] | [2.78, 9.72] |
| Bearing in the yard, clockwise from north | 359.4° | 140.6° |
| Elevation | 38.4° | 38.4° |
| Dark samples with moon centre in the resting field | 0 | 10 |
| Dark samples with no catalog stars in the resting field | 631 | 1,051 |

Both layouts passed `validInterior` with obstacles rebuilt. The proposed axis hits the outer pane near [3.92, 9.64, 5.72].
The initial 12° cone fits at both faces of the reveal. Derive the axis from the actual mount (1.19 m above floor 1, tilt 0.90 rad),
then use the sky-room opening and `carryDirection` to rotate it into the yard. Limit aiming so the whole circular field clears the inner
and outer edges. Check the finished trim in the rendered room. Keep the roof, named walking spots and furniture mesh count unchanged.

**Sampling method.** For days 0–364, sample `sampleCelestial` at world hours 0, 1, 2, 3, 21, 22 and 23 with seed 617.
Keep solar altitude below −16° (2,205 samples). Count directions within 6° of the axis, using the apparent direction for the moon.
The counts measure geometry only, before clouds, phase, brightness and pixel size. They are neither visit probabilities nor browser measurements.

## What the optics reveal

- **Stars.** Preserve the original 320 IDs, directions and brightness ordering. Extending the same seeded catalog to 4,096 gave
  **4–23 stars per proposed resting field, averaging 11.5** in that sample. Make the extra stars fainter. Keep points small under
  magnification. Generate the extra catalog on first use and rotate it as a group using the shared sidereal angle. Leave normal sky costs unchanged.
- **Six planets.** Use approximate orbits based on
  [JPL's planetary elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html). Anchor the model once to the cottage's seasonal cycle.
  Advance all six continuously in accelerated world time, using Earth-relative directions and the shared latitude, obliquity and
  sidereal rotation. Visitors share the same sky. Positions are illustrative and can differ from tonight's Earth sky. Allow long absences.
  Use a documented enlargement for small screens. Keep resolved detail exclusive to the eyepiece.
  Fade planets individually with sky brightness. Venus should remain visible in clear twilight after the faint stars fade.
- **Continuity.** Use the same displayed celestial time, moon phase and limb, twilight fade, weather and cloud layers as the live roof window.
  Clouds pass in front of all bodies. Mask stars behind opaque discs. Keep the solar disc out of the viewing field, including during studies.
  If a changing sky brings it into view, shade the field and leave aiming and exit available.

## Six sightlines to reproduce

An in-memory sweep found a usable direction for every planet with the proposed tripod and a 12° field.
These are candidate clear-weather test cases. They verify the opening geometry only. Final trim, sky contrast,
clouds, image rights and legibility on a phone still need separate checks.

| Planet | World day | World time | Aim bearing / elevation | What to check |
| --- | ---: | --- | --- | --- |
| Venus | 1,403 | 07:00 | 132.5° / 32.5° | Pale, sunlit phase near the lower rim in morning twilight |
| Mars | 806 | 20:10 | 137.1° / 52.5° | Rust-coloured disc with restrained surface markings |
| Jupiter | 311 | 03:00 | 133.7° / 55.3° | Broad cloud bands visible at phone size |
| Saturn | 1,703 | 03:00 | 138.4° / 51.6° | Complete rings with sky visible through the gaps beside the globe |
| Uranus | 332 | 21:30 | 134.9° / 53.9° | Small pale blue-green disc |
| Neptune | 1,680 | 02:00 | 153.6° / 40.8° | A dimmer blue disc, distinguishable without exaggerated saturation |

Days count from zero without wrapping at New Year. Bearings run clockwise from north. For this study, sample every ten world
minutes for five 365-day years. For fractional world day `d`, use JPL Table 1 with centuries from J2000
`T = 0.25 + (d × 365.25 / 365 − 0.5) / 36525`. This proposed epoch keeps the planetary year aligned with the cottage's seasons.
Subtract the Earth–Moon barycentre position, then use the cottage obliquity and the sidereal angle from `sampleCelestial`.
Use geometric directions without refraction. Check the full 6° radius against the four edges at each face of the roof opening.
Exclude samples within 8° of the moon's apparent centre. Use solar altitude below −16° for the five outer targets and
below −3° for Venus in this search. These thresholds select fixtures only.

Venus is the exception to centring. At the listed instant the sun is about 3.05° below the horizon. Venus is at
131.7° bearing and 27.6° elevation, about 4.94° from the specified aim. The full field clears the reveal by about 1.2°.
Check the illuminated edge survives the vignette. Requiring every planet to sit at the centre would miss this sighting.

## NASA imagery and public-domain requirement

Use only NASA imagery with documented public-domain status for each selected file. The
[Scientific Visualization Studio FAQ](https://science.nasa.gov/svs/svs-faq/) states that its content is public domain
unless an exception is noted. Check the exact item and its credits against
[NASA's media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/), which flag third-party material.
NASA hosting or broad reuse permission alone is insufficient.

The first candidate for Jupiter, Saturn, Uranus and Neptune is [Hubble’s Grand Tour of the Outer Solar System](https://svs.gsfc.nasa.gov/14022),
credited to NASA's Goddard Space Flight Center. Look for isolated, unobstructed stills or frames. Exclude the licensed soundtrack,
titles, logos and any imagery with unresolved partner rights. Check each planet's source frame individually. Other candidates follow.

| Candidate | Published credit | Visual review |
| --- | --- | --- |
| [Venus from Mariner 10](https://science.nasa.gov/photojournal/venus-from-mariner-10/) | NASA/JPL-Caltech | This is a false-colour composite. Prefer visible-light cloud cover and compute the phase toward the shared sun. |
| [Hubble Observations of the Red Planet](https://svs.gsfc.nasa.gov/31044) | NASA, ESA and STScI for the 2018 view | Credits vary by year. Check the exact Mars observation and avoid labels or comparison panels. |
| [Jupiter Globe from Cassini](https://svs.gsfc.nasa.gov/30319) | NASA/JPL/University of Arizona | Europa's shadow is baked into the globe. Prefer a clean disc. |
| [True Saturn](https://svs.gsfc.nasa.gov/30348) | NASA/JPL/Space Science Institute | The oblique spacecraft view shows partial illumination. Prefer an Earth-facing view with complete rings. |

No file has been selected for inclusion. Record the exact source, credit, public-domain evidence and edits in `ARTWORK.md`
before importing any image. Omit unresolved files. For a planet without a verified image, draw an original simple disc with
its characteristic colour, phase or rings. A failed texture request falls back to that same depiction without affecting the other five.
Treat photographic detail as an illustration from a specific observation, with no claim of live cloud patterns or ring tilt.

## Boundaries and acceptance

Use the existing WebGL renderer and one sky draw sequence in place of the room while looking. Keep the walking camera, stencil views,
tier timing and saved place independent of the eyepiece. Load telescope resources on demand. A failed optional load or shader returns
to the furnished room with controls working. Context loss follows the existing painting fallback. No prompt in the yard, other rooms,
bare or skipped furniture, `?interior=0` or `?space=0`.

The block is ready when a keyboard or touch visitor can enter, aim and leave, two clients agree at the same displayed instant and aim,
and reproducible captures show clear stars, all six planets in their respective fields, a cloud crossing and daylight.
Require a separate passing result for every planet in this block. Verify that the room still reads well, the new placement
is reachable, and ordinary rendering stays within the [interior budgets](../../interior-validation/README.md). Keep the wider cabin,
3D image export and a general system for interactive furniture outside this block.

## As built

Implemented December 12, 2026. The tripod and atlas stool use the mirrored layout. One native button changes
from **Look through telescope** to **Step back**, preserving keyboard focus. The 1.75 m reach, 12° field,
4,096 stars and six fixtures above shipped together in the working tree. The telescope loads on demand and
reuses its camera and GPU objects. Stepping away leaves the walking pose intact. Aim resets along the tube on each entry.

The [art record](../../../ARTWORK.md#sky-room-telescope) documents the four Goddard exports (26,652 bytes total).
Venus and Mars use original shading. Each other planet has a procedural fallback. The shader derives coverage
from black around the photographed discs and between Saturn's rings. Texture widths in angular degrees are
0.78 for Venus, 0.72 for Mars, 1.24 for Jupiter, 1.85 for Saturn including the rings, 0.58 for Uranus and 0.51 for Neptune.
These are deliberate enlargements. The 2021 outer-planet views keep the same orientation and weather patterns.
The JPL Table 1 approximation uses the epoch above. Beyond 1800–2050, only mean longitude continues changing,
with the other orbital elements held at the applicable boundary.

The five-year sweep also tested the resting axis at day 0 midnight (no planets or moon) and day 19 at 01:10
(moon in view). A manual two-context Chrome comparison at both times gave matching readback hashes with clouds
disabled. For the five outer targets the longest gaps between **centred** dark-sky opportunities in this sample
were 563 world days for Mars, 221 for Jupiter, 227 for Saturn, 201 for Uranus and 347 for Neptune. These gaps exclude
partial fields and weather. The Venus fixture uses the edge of the eyepiece at dawn.

The [focused report](../../interior-validation/telescope-results.json) passed all 12 browser checks, including
six pixel comparisons per rendering configuration. The full-tier desktop opening took 64 ms including input.
The median forced frame took 0.81 ms versus 13.60 ms in the yard. See [measurements and captures](../../interior-validation/README.md#telescope-december-12)
for the other tiers. Unit tests cover solar shading, an invisible frozen Sun at night and star alignment. All 923 Node tests and
136 syntax checks passed. The deployment scripts passed individual Bash syntax checks and ShellCheck 0.11.0.
Touch coverage is Chrome emulation. Physical phones, Safari and Firefox have not been measured.

The [broader regression run](../../interior-validation/telescope-regression.json) passed 145/145 including the
original ten telescope checks. The two later browser checks passed in the separate 12-check run.
The room used 8 furniture meshes, built in 32.9 ms median (35 ms limit) and kept the upper queue at 102.9 ms
(120 ms limit). No runtime packages, new world events, database changes or server requests for orbital data were added.

After review, the mask and accessible aiming hint follow the rendered frame. A separate idle check in Chrome
confirmed the controls fade near the tripod and Step back stays clickable at the eyepiece. The updated captures
show the twilight sky through Venus's unlit side and softer edges on the four photographed planets.
