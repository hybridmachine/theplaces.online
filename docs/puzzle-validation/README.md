# Jigsaws at the library desk: how they were checked

The [design](../superpowers/specs/2026-12-21-library-jigsaw-design.md) says what they should be. This page says what was tried, what was measured and what nobody has done yet.

## Still to be done by a person

**None of these has happened.** They wait for the owner.

| | State |
| --- | --- |
| Half an hour at a puzzle, on a real phone and on a laptop | NOT DONE |
| A visit with a screen reader | NOT DONE |
| Listening to the sounds | NOT DONE |
| Safari, Firefox and any real phone | NOT DONE |

A check can show that a piece goes where it is dragged. It can't show whether that is restful.

### Trial sheet: half an hour

Use your own browser, not a private window, so that the puzzle is there next time. Turn sound on for some of it.

1. Walk in at the front door and turn right into the library. Stand near the desk and choose **Sit at the desk**.
2. Open any box and work at it for fifteen minutes as you like. Don't try to test anything.
3. Step back, look at the desk, and walk about for a minute. Sit down again and go on for ten minutes.
4. Choose another box, look at it, and come back to the first.
5. Do it once on a laptop and once on a phone, held both ways up. Come back the next day and see what is on the desk.

What to notice, in a few words each:

- Did you stop thinking about the controls? When?
- Did a piece ever go somewhere you didn't put it, or turn when you didn't mean it to?
- On the phone: could you see the piece under your finger? Were the pieces large enough? Did you lose your place while zooming?
- Did a join feel right, too eager or too fussy? It closes within 6 mm of exact.
- Did a wrong piece ever seem to be told off, or a right one praised?
- Could you tell the pieces apart in the evening light? Try **Night** under **Study the light** in The Sealed Sea, along the dark plinth.
- Did anything hurry you, count you or ask you to come back?
- Was it pleasant to find the puzzle on the desk?

### Listening, about three minutes

Turn sound on at the top of the table. Put a piece down on its own (a light tap), join two (a soft wooden knock), and open a new box (card, then pieces settling). The last piece brings four quiet notes. Then listen with rain falling, using **Rain** under **Study the light**. Is any of it too loud, too often or too much like a reward?

### VoiceOver, about five minutes

Use Safari or Chrome with sound on. Command F5 turns VoiceOver on and off. VO means Control and Option together.

1. *The room.* In the study, read the page's description with VO and the arrow keys. It should mention the boxes, and a puzzle or frame only if you can see one.
2. *Sitting down.* Tab to **Sit at the desk** and press Return. You should hear the first box, by name and state.
3. *A box.* Press Return, and Return again on **Open this box**. You should hear "Jigsaw table", the title and how the keys work.
4. *Choosing.* Press arrows one at a time. Each should give one short description. Hold one down: it should stay quiet until you let go. If VoiceOver takes the arrows for itself, press VO Shift Down Arrow to go into the table, or turn Quick Nav off (left and right arrow together). Note which was needed.
5. *Moving.* Press Space, a few arrows, then Space. You should hear "Lifted.", a place, and "Put down." R gives "Turned." Escape with a piece lifted should put it down and stay at the table.
6. *Joining.* Bring two neighbours together, with someone watching if need be. "Joined." should be heard once.
7. *The lid and leaving.* Tab to **Look at the lid**, press Return, then Escape. Focus should come back to the button. **Step back** should end on **Sit at the desk**.

Listen for anything said twice or cut off, and whether "Inner piece, loose" is what you would call it.

## What a script has checked

`scripts/check-puzzle-browser.mjs` drives a real page with real pointer, touch and key events, and looks at what is saved and what is on the screen. It has 93 numbered checks.

```sh
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
PUZZLE_VALIDATION_DIR="$(mktemp -d)" node scripts/check-puzzle-browser.mjs            # everything, about half an hour
PUZZLE_VALIDATION_DIR="$(mktemp -d)" node scripts/check-puzzle-browser.mjs --visits   # one group
```

| Group | Checks | What it tries | Time |
| --- | --- | --- | --- |
| `--visits` | 1–24 | A visit by mouse, by touch and by keys, and what is there after a reload | 25 s |
| `--finishing` | 25–36, 90, 91 | All three boxes, starting again, the last piece, the wall, and two tabs on one puzzle, one of them only looked at, or both used at the same moment | 2 min |
| `--page` | 37–47 | The page round the table: buttons, focus, Escape, sound, pause, the lids' light, Forget visit memory, slow frames, and 60 runs of taps on **Step back** in ten windows | 3 min |
| `--motion` | 48–51 | Reduced motion from the start, and turned on or off part way through 56 movements | 2 min |
| `--layouts` | 52–54 | One, two and three boxes in 17 sizes of window | 2 min |
| `--presses` | 55–58, 87 | 1,800 runs of five taps in one place, by fingers of three sizes in ten windows | 14 min |
| `--failures` | 59–70, 88, 89 | Every row of the design's table of failures, storage that is blocked, full or damaged, puzzles kept by a later version, and `?puzzle=0` | 3 min |
| `--requests` | 71–75 | What is asked for, where, and by whom | 30 s |
| `--budgets` | 76–82 | Draws and times. It runs last and alone, so leave the machine quiet | 5 min |
| `--captures` | 83 | 72 pictures to look at: six views, four lights, three sizes | 65 s |
| `--details` | 84–86 | The question in the lowest windows, a lid stopped on its way, and the outline of the chosen piece | 40 s |
| `--edges` | 92, 93 | Turn for pieces low on the window, and carrying a piece to the edge of a table slid partly out of sight | 30 s |

The script writes `browser-results.json` with the outcome and every number, and exits with an error if anything fails. The [one kept here](browser-results.json) is from the last complete run, on mains power, after the changes made in review. It met every target below. The times written out here are from an earlier complete run, on battery. One is further off: 150 joined pieces at two pixels to one took 6.9 ms (p95) in the last run, within the 12 allowed.

To see that the groups can fail, each but the captures was run against a copy of the site with a fault put in:

| Group | The fault | Checks that failed |
| --- | --- | --- |
| Visits | Putting a piece down moved another by 0.9 mm | 4, 5, 7, 14–17, 23, 24 |
| Visits | An arrow key moved a piece 4 mm and not 5 | 23 |
| Finishing | A finished picture was still laid out on the desk | 33 |
| Finishing | Getting up saved over what another tab had saved since | 36 |
| Finishing | Zooming in one tab was saved as a new revision, and a new box wasn't saved until a piece moved | 90 |
| Finishing | Two tabs saving at the same moment each wrote the same revision, and the one written over later put its own table back | 91 |
| Edges | Turn stood beneath the bottom buttons where they take two rows, so its middle pressed one of those | 92 |
| Edges | A table that fits the window but was slid partly out of it didn't scroll back | 93 |
| Page | Nothing lay where **Step back** had been, so late taps reached the room | 45 |
| Page | The footer wasn't raised on narrow pages, so late taps pressed two of its buttons | 45 |
| Page | The sounds were not connected | 39 |
| Page | The pause button did nothing | 40 |
| Page | The lids were as bright in rain as by day | 41 |
| Page | The walking keys worked at the table | 42 |
| Page | Slow frames could lower the quality of the room while someone sat | 46 |
| Page | **Forget visit memory** did nothing | 47 |
| Motion | The camera was not told that reduced motion had come on | 49–51 |
| Motion | The camera moved whatever was asked | 48 |
| Layouts | Squarish low windows lost their own layout for answers | 52 |
| Layouts | The zoom buttons were missing | 54 |
| Presses | The question's answers were the other way round, and no rest was asked for after a press in the same place | 55 |
| Presses | An error on the page when a box was picked up | 87 |
| Presses | The room wasn't told what had been on the table | 58 |
| Failures | An unreadable record was deleted | 68 |
| Failures | A later version's record was taken for a damaged one | 88, 89 |
| Failures | The desk was never laid out, so there was nothing to fail | 63, 70 |
| Failures | A study with no desk asked for the puzzles | 64 |
| Failures | A fault while running left the table up | The group stopped, which counts as a failure |
| Requests | The desk's data was fetched from the hall | 72 |
| Requests | Someone's own puzzles were fetched before the cabin was built | 75 |
| Budgets | 13 ms were wasted in every frame at the table | 77–79 |
| Budgets | One frame in 60 at the table took 30 ms | 78, 82 |
| Budgets | One more draw, in the hall alone | 76 |
| Budgets | R turned nothing | 81 |
| Budgets | A dragged piece didn't move | 77–79, 82 |
| Details | A lid on its way up was not hurried | 85 |

Checks 33 and 45 let these faults through at first and were made stronger. The first fault tried on the layouts only made a lid smaller, so another was used.

A review then found more checks that couldn't fail for what they claimed. Checks 46 and 47 passed with their faults in, 75 and 76 left out part of what they measured, and 45 tried one window. Reading the others for the same thing led to changes in 23, 36, 40–42, 48, 54, 58, 63, 64, 70, 77–79, 81 and 82. Each was then seen to fail with a fault from the table, and to pass without it.

The presses have two defences: where the answers lie, and a rest before the same place can tip pieces out. With either one taken away alone, no run tipped out pieces it shouldn't. With both gone, taps on **Start again** did at once. (The run with only the rest removed used all ten windows. The other two used three. The faults for 41 and 58 were tried on shortened groups.)

**Of the 630 runs on a raised lid, 54 got the visitor up from the desk.** The other 1,170 were on boxes and on **Step back** itself. All 54 were on upright phones (390 × 844 and 320 × 480), where **Step back** comes to lie where **Put it down** or **Tip them back in** was. Nothing is lost and nothing of the page is pressed, so the checks allow it and count it.

## Measured

On an Apple M1 laptop (8 cores, 8 GB) in Chrome 159, **on battery**, with nothing else running. An earlier run on mains power met the same targets. Phones are emulated: 390 × 844, two pixels to one, and the processor slowed to a quarter. Slowing the processor doesn't slow the graphics card, so a real phone may do worse. Milliseconds unless named.

| Target | Median | p95 | Worst | Met |
| --- | --- | --- | --- | --- |
| One piece of 200, dragged on a laptop: under 8 a frame | 0.2 | 0.5 | 1.6 | Yes |
| The same at two pixels to one | 0.2 | 0.4 | 1.1 | Yes |
| 150 joined pieces, dragged on a laptop: under 12 a frame | 0.8 | 1.5 | 5 | Yes |
| The same at two pixels to one | 0.8 | 4.3 | 28.3 | Yes by p95. The worst is explained below |
| One piece on a phone: under 16 a frame | 0.9 | 2.2 | 4.7 | Yes |
| 150 joined pieces on a phone: under 16 a frame | 2.7 | 3.9 | 5.7 | Yes |
| Opening a box on a laptop, from its picture's arrival: under 600 | 120 | 141 | 141 | Yes |
| The same on a phone (no target of its own) | 294 | 301 | 301 | |

Each drag is 600 frames drawn as fast as they will go, and a frame is the time from one to the next. The graphics card can finish later than that, so the whole run was also timed until its last pixel could be read back. That comes to a mean of 0.3 to 2.9 a frame. Boxes were opened seven times at each size.

**The worst frame**, 28.3 with 150 pieces at two pixels to one, seems to come from the way it is timed. Frames are asked for faster than the graphics card can draw them, and now and then the page waits for it to catch up. A trace of one such frame of 24.4 showed 23.5 of it spent in that wait. No screen asks for frames that fast. At 60 a second, three runs of the same drag took at worst 2.1, 2.2 and 2.2 of script a frame, and check 78 holds that under 12 too. Real mouse and finger drags at 60 a second missed no frames: 16.8 between them at worst, in the two heaviest cases as well.

**Draws.** The boxes, the puzzle on the desk and the pictures on the wall are one draw together, and the frames' wood is one more, against a target of four. A puzzle on the desk adds none of its own. There are none in the living room or upstairs. Looking into the study **from the hall** adds the same one, or two with a frame up, because the desk is in view. The design allowed none outside the study, so by the letter that is missed.

**Turning 150 joined pieces** has no target. All of them are painted again, and that one frame takes 12 on a laptop at p95, 31 at two pixels to one, and 16 on a phone. It can cost a frame or two as they begin to turn.

**The rest of the cottage.** This was measured earlier, on mains power, and isn't in the kept results. Compared with the version before the jigsaws, six runs each in turn, the cabin is not slower outside the study: the difference was within what the older version shows against itself. In the study by day it takes about 0.004 of a yard frame longer, some 0.03 to 0.05 ms, for the draw that shows the boxes. The limit is 0.010. With `?puzzle=0` the difference goes.

## Beside the mockups

The [three approved pictures](../superpowers/specs/2026-12-21-library-jigsaw-design.md) fix the look. These are the same views as built, afternoon light unless named. Pieces and groups lie differently because the puzzles differ.

| | |
| --- | --- |
| ![The desk from the chair by day](laptop-day-chair.jpg) | ![The table by day](laptop-day-table.jpg) |
| ![Three boxes](laptop-day-boxes.jpg) | ![A lid picked up](laptop-day-lid.jpg) |
| ![The front wall with one frame](laptop-day-wall.jpg) | ![The desk at night, standing](laptop-night-room.jpg) |
| ![The table at night](laptop-night-table.jpg) | ![From the chair in rain](laptop-rain-chair.jpg) |

| On a phone | | |
| --- | --- | --- |
| ![The table, portrait](portrait-day-table.jpg) | ![From the chair at dusk, portrait](portrait-dusk-chair.jpg) | ![A lid at night, portrait](portrait-night-lid.jpg) |

![Three boxes in rain, on a phone held sideways](landscape-rain-boxes.jpg)

**From the chair.** The mockup stood the current lid at the back of the desk. Here the three boxes are stacked at the right, and the lamp stands at the left. The desk takes up less of the view, and all of the working area can be seen. Only **Step back** is offered until the camera has leaned in, where the mockup had all three buttons and the hint.

**The table.** It is close to the mockup: the same wood, lid and hint. The lid leaves off the "200". There are zoom buttons and **Whole table**, and sound, pause and fullscreen at the top left. Pieces are spread more loosely, not in rows, and a few overlap.

**The boxes.** The same row, captions and leaning lid. The mockup's wood fell almost to black towards the bottom. Here it is lit as the room is, and darkens only slightly.

**By light.** Day is warm and bright. Dusk is greyer, before the lamp is lit. Night turns to lamplight. Rain is a flat, paler day. Pieces stay easy to see in all four, apart from the dark plinth in The Sealed Sea.

**On phones** the table opens near the middle at a size for fingers, so the edges of the window cut through pieces. In portrait, the boxes stand in a column and the answers to a lid are at the bottom.
