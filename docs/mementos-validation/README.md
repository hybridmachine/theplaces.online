# The map and the things to carry: how they were checked

The [design](../superpowers/specs/2026-12-27-mementos-and-map-design.md) says what they should be. This page says how to try them, what each group of checks looks at, and what was measured.

## Still to be done by a person

**None of these has happened.** They wait for the owner.

| | State |
| --- | --- |
| Twenty minutes of exploring by someone who hasn't read the design. Do they find one without being told, and know where it leads before they use it? | NOT DONE |
| A visit with a screen reader | NOT DONE |
| Listening to the sounds | NOT DONE |
| Safari, Firefox and any real phone | NOT DONE |

## Running the checks

`scripts/check-mementos-browser.ts` drives a real page with real pointer, touch and key events. It looks at what is on the screen and at what is saved. It has 107 numbered checks in seven groups, and needs at least one group named. Its visitors come by the ordinary address, with `?check` for the fixtures. Only what tries the switches passes `?mementos=0`, or `?mementos=1` as an older link would.

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
MEMENTOS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-mementos-browser.ts --faults   # one group, or several
```

| Group | Checks | What it tries | Time |
| --- | --- | --- | --- |
| `--map` | 1–28, 107 | The visitor's map: what is asked for, what grows on it, every page early and full at three sizes, keys and focus, starting again, blocked storage, `?map=0`, what Field notes says of it, and how fast it opens | 50 s |
| `--travel` | 29–45 | Between every two places, cold and once built, by fade or by boarding. Reduced motion, pause, and a place that won't load or is switched off | 2.5 min |
| `--carry` | 46–76, 103, 105 | Finding, carrying, setting down and using the objects by mouse, touch and keys, in the yard, the cottage, the Old Oak and the Celestial. The light on them, that none is offered before it is there to be seen, the buttons at three sizes, the bag, the lists on the map, and looking down at what was set down | 3 min |
| `--faults` | 77–90, 104, 106 | Every row of the design's table of failures, the switches, blocked or full storage, damaged and later records, reduced motion, a lost graphics context, and a connection that drops for a while, wherever the visitor is when it comes back | 90 s |
| `--tabs` | 91–93 | The same visitor with two pages open | 20 s |
| `--budgets` | 94–100 | What is sent, draws and times. Run it alone on a quiet machine | 3 min |
| `--homes` | 101, 102 | The twelve at home and away, in four lights on three tiers, as contact sheets to look at | 80 s |

Serve the checks from a copy of the built site if anything else might build here meanwhile. `npm test` and `npm run build` empty `dist/` first, and for four seconds or so the server answers every new file with "not found". A page that opens just then goes without some of its parts for a while or for the whole visit, and checks fail for it.

Visits that aren't timed run up to six at once, so run one group at a time on a machine with 8 GB. Two together filled its disk once. The script writes `browser-results.json` with the outcome and every number, and exits with an error if anything fails. The [one kept here](browser-results.json) is from a run of all seven groups, which took twelve minutes and passed all 107. The figures below are from it unless another run is named.

With `?check`, `&mementoFail=` breaks one part of a page on purpose. It does nothing without `?check`.

| | What fails |
| --- | --- |
| `load` | The code for the objects, as it opens |
| `model` | The shape of the lake stone |
| `draw` | The program that draws the sparks |
| `map` | The map's panel, at the first press only |

## When something fails

| The design's row | Checks |
| --- | --- |
| A request for the objects' code fails | 106 |
| It never comes, or fails as it starts or while running | 77, 78, and 87 aboard |
| One object can't be drawn | 79 |
| A request for the map's record fails | 80, 106 |
| The map's panel won't load | 18, 80 |
| Not in the table: the code for the ways between places isn't sent | 104 |
| The 3D view is lost | 81, and 89 aboard |
| The furniture an object lies on is missing | 82 |

The records saved before each failure are compared letter for letter afterwards. 83 and 84 try `?mementos=0`, `?map=0`, `?ship=0`, `?oak=0` and `?interior=0`, 85 storage that is blocked or full, 86 reduced motion, 88 a crossing cut short with things already laid on deck, and 90 records that are damaged or from a later version.

To see that these checks can fail, each was run against a copy of the site with a fault put in. Every one of 75 to 101 failed with a fault of its own, but for 100, which only gathers errors, as 102 does. Check 87 let its fault through at first and was made stronger. It had counted what was in the scene, and now looks at the picture. 78, 81 and 89 were made stricter later and failed again with faults of their own. 81 and 89 now look at the painting without the page's words over it, and fail when it is blank. Both halves of 103, the cottage and the yard, failed with the old way of offering put back, and so did 104 and 105 with what they are about. 77, 78, 80, 81, 106 and 107 were changed or added last. Each failed on at least one of two copies of the site. In one, nothing was asked for again and Field notes always spoke of a map. In the other, parts were asked for without end, even after an error, and nothing was kept of where the visitor walked meanwhile.

## Measured

A KB here is 1,024 bytes.

On an Apple M1 laptop (8 cores, 8 GB) on mains power, in Chrome 159 without a window, on 28 December 2026. "Load" is the machine's own one-minute average, and includes the checks. Phones are emulated: 390 × 844, two pixels to one, with the processor slowed to a quarter. Slowing the processor doesn't slow the graphics card, so a real phone may do worse.

| Target | Measured | Load | Met |
| --- | --- | --- | --- |
| Nothing asked for before the first view | The first of their files after it | | Yes |
| At most 60 KB compressed for the objects | 56.3 KB, counting every file a visit without them doesn't load | | Yes |
| At most 30 KB compressed for the map | 29.7 KB | | Yes, by 259 bytes |
| At most two more draws for each object in view, none where there are none | 24 for twelve, and none left over. Before live glass two more, however many there are | | Yes |
| All twelve in one place: at most 1 ms more a frame | Yard 0.34, cottage 0.41, Old Oak 0.05, ship 0.54 | 6.0 | Yes |
| They don't cost a phone a tier | `full` with and without. A frame every 15.6 ms with them and 17.0 without | 3.4 | Yes |
| Adding a place's objects: under 8 ms of any frame, never one that builds a room | Worst in the yard 7.1, the cottage 7.5, the Old Oak 7.1 and boarding 5.5 | 3.0 | Yes, narrowly |
| **Go** to a place already built: fading within 100 ms | 62 to 85 | 2.4 | Yes |
| **Go** to the Old Oak or the cottage from cold: within 3 s | 0.84 to 1.8 s. To the ship, at most 2.0 | not noted | Yes |
| The map opens within 200 ms after its first time | Lower rooms 20, Heartwood 40 at worst | not noted | Yes |

**All twelve in one place** are drawn with and without, by turns, 400 times each way, to the last pixel. The figure is the middle one of the differences.

**Adding** is what is done for the objects in a frame, one object at a time. It was timed three times over with all twelve: two at home in the yard, two in the cottage, five in the Old Oak, each seen from where one stands to pick it up, and three aboard. The frame that makes ready the programs they are drawn with is counted apart, since it does nothing else for them. It takes 7 to 16 ms in the yard, and 5 to 6 in the cottage and the Old Oak. Three more are made with the first live view through a window of the Old Oak, in a frame of 187 to 189 ms with everything in it. Aboard it comes with the ship's own first two pictures, up to 63 and 46 ms with everything in them, out of sight behind the crossing.

Two pictures keep the visitor waiting with or without any objects, and work for the objects can fall in the same frames. The longest wait between two pictures was measured in three visits with the objects and three without. In the first three seconds of a visit to the yard it was 450 ms with them and 450 to 683 without. On coming into the Old Oak, where the first live view through a window is drawn, it was 300 ms with them and 300 to 317 without. The objects in the yard are seen through that window.

The times depend on the machine being quiet. At a load of 16, with another program on every core, adding once took up to 9.6 ms and check 98 failed. The results of that run were not kept.

## Contact sheets

`--homes` puts someone where they would stand to pick each object up, and looks at it. Away from home they stand as far off as when they have just set it down, which is the steepest view anyone gets. Each place has three that don't belong there, on different ground: grass, the path and beneath the oak; a rug, and boards on both floors; the hall, the bridge and the Crown; and the ship's three decks.

Their light could be seen in every picture. At home all twelve could be told for what they are. Away from home, from right above, all but one could: the copper lantern on the great cabin's carpet reads as an orange square, since only its roof is seen. None was moved or changed. The least any showed was 449 dots of the object, on average 55 of 255 from what lay behind it, and 3,911 dots of light. The bell in the hold is the next least like itself: a dome with a knob.

![The twelve where they belong, by day and at night](homes-by-day-and-night.jpg)

The same twelve [away from home, in all four lights](homes-full-away.jpg). The other sheets are made afresh by each run and not kept.

The map's pages kept here are described in the [design](../superpowers/specs/2026-12-27-mementos-and-map-design.md#the-map).
