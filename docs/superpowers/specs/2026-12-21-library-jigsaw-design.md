# Jigsaws at the library desk

**Status: approved by the owner, 21 December 2026. [Built](#as-built), and waiting for the owner's trial** · [Implementation plan](../plans/2026-12-21-library-jigsaw.md)

Three 200-piece jigsaws at the desk in the room to the right of the front door. Visitors call it the library. The code calls it `study`
(floor 0), and this document uses "study" from here on. It is not the upstairs `nook`, which the code names "library nook".

| Seated, on arrival | Leaning over the table | Choosing a box |
| --- | --- | --- |
| ![The desk seen from the chair, window ahead](2026-12-21-library-jigsaw-seat.jpg) | ![The table from above with loose and joined pieces](2026-12-21-library-jigsaw-table.jpg) | ![Three puzzle boxes on the table](2026-12-21-library-jigsaw-boxes.jpg) |

These are throwaway mockups. They fix the look and layout, not the code. The lantern picture is a rough stand-in.

## Why

The owner wants something relaxing and attractive that brings people back from time to time. In their words, puzzles are "very meditative",
and this is "a world to explore and revisit regularly", not "a video game in the traditional sense". There is no competition.

The test of the idea: someone sits down for ten quiet minutes, joins a few pieces, leaves without thinking about saving, and is pleased
to find the half-made picture on the desk a week later.

## Goals, non-goals and anti-goals

**Goals**

- Three puzzles of exactly 200 pieces, each with its finished picture on a box lid.
- Choose any box at any time. Each keeps its own progress. Leave and return whenever you like.
- Pieces always face up, turned at random. Drag, turn, place, and take back pieces that don't fit.
- The unfinished puzzle is visible on the desk in the room.
- A finished puzzle hangs, framed, on the study wall in that visitor's cottage.
- It works by mouse, touch and keyboard, on a laptop and on a phone.

**Non-goals for this release**

- Sharing progress between devices or visitors. The server stays read-only.
- Other piece counts, visitors' own pictures, or a fourth box.
- Puzzles in the 2D painting (`?space=0`) or when 3D is unavailable.
- Sorting tools, hints, ghost outlines or automatic solving.
- **Keep this view** from above the table. It still works in the room, where the desk and frames appear in the picture.

**Anti-goals.** It has failed, even if it works, when it does any of these:

- shows a timer, piece count, percentage, streak, score, badge or "welcome back" prompt (the lid's "200 pieces" is packaging, not progress);
- marks a wrong placement with colour, sound or movement;
- loses or rearranges someone's pieces;
- slows down or delays the cottage for people who never sit at the desk;
- shows empty frames or hooks that turn the wall into a checklist.

## Approaches considered

1. **Lean in, then flat. Chosen by the owner.** The visitor sits at the real 3D desk with the puzzle lying on it. The camera leans over
   and blends into a flat 2D table. Pieces stay sharp when zoomed, dragging is precise on phones, and the 3D frame cost does not grow by
   200 objects. The cost is matching the light and framing so the blend isn't noticeable.
2. **Fully 3D.** Every piece is an object on the desk. It is the most seamless, but strains phones, softens small pieces, and makes
   precise dragging and keyboard use harder.
3. **Flat only.** A button opens the table over the room. It is quickest, but loses the seated arrival and the puzzle waiting on the desk.

The owner also compared three looks for the table. They chose the open table (A), reached through the view from the chair (C). A felt
tray for loose pieces (B) was rejected.

## A visit

1. **Approach.** Within reach of the desk, a button reads **Sit at the desk**. It behaves like the telescope's button: no automatic entry,
   and floor taps and walking keys are unchanged.
2. **Sit down.** The camera glides to the chair, looking over the desk to the live window. The desk shows the current puzzle, or just the
   boxes if none is open.
3. **Lean in.** After about a second the camera leans over the desk and blends into the flat table. Any tap or key skips ahead. With reduced
   motion both moves become one short cross-fade.
4. **Choose a box.** With no puzzle open, the three boxes lie on the table. A started box has its lid askew and says *Just as you left it*.
   An unopened one says *Still in its box*. A finished one says *On the wall*. Picking up a box shows the lid large, with
   **Open this box** (or **Carry on with this one**) and **Put it down**.
5. **Work.** Opening a new box tips its pieces across the table. **Choose another box** puts the current puzzle away exactly as it is.
6. **Leave.** **Step back** or Escape reverses the arrival: chair, then standing where they were. Escape first closes whatever is open on
   top (a lid, a confirmation, a held piece). Closing the browser loses nothing already put down.
7. **Finish.** See [The last piece](#the-last-piece).

Sitting down never changes the saved walking pose. A reload at the table returns the visitor to where they stood, with the puzzle on the desk.

## The puzzle

**The cut.** 20 columns by 10 rows, making 200 pieces from a 16:9 picture. Each inner edge is one curved tab with small variations, generated
from a fixed seed per puzzle and shared exactly by its two pieces. The cut never changes once released. A test pins it.

**The table.** Positions are whole hundredths of a millimetre on a fixed 1200 × 660 mm table, so a saved puzzle means the same thing on every screen.
The finished picture is 600 × 337.5 mm and each piece is 30 × 33.75 mm before tabs. The picture's top edge faces the window. Nothing can
be dragged off the table: a piece's centre, and the whole of a joined group, stay within its bounds.

**Tipping out.** The first opening spreads all 200 pieces without burying any, in shuffled order and at random quarter turns. The corner
under the lid stays clear. The layout comes from a new random seed each time, so starting again feels fresh.

**Turning.** Pieces turn in quarter turns. A loose piece also rests up to 7° crooked, so it looks tipped from a box. The tilt is only for
show: it comes from the piece's number, never affects fitting, and eases to zero when the piece joins.

**Joining.** Dropping or turning a piece checks its true neighbours. If a neighbour has the same quarter turn and the gap is within 6 mm of
exact, the moved piece or group slides into place with a soft wooden click and the two become one group. The check repeats until nothing
more joins, so one drop can close several gaps. Pieces can join anywhere on the table. There is no target outline.

**Moving and separating.** A group moves and turns as one, about the piece being held. Joins are always correct, so groups never need to come
apart. If turning would push a group past the table's edge, it slides back inside.

**Not fitting.** The piece rests where it was dropped, on top of whatever is there. Nothing else happens. Drag it away again.

**Overlaps.** The last thing put down is on top. The order is saved. Large groups never cover loose pieces: when a group is dropped, any loose
piece whose centre lies beneath it is raised above it.

## Controls

| Action | Mouse | Touch | Keyboard |
| --- | --- | --- | --- |
| Move a piece | Drag | Drag | Space or Enter picks up and puts down. Arrows move 5 mm, or 30 mm with Shift |
| Turn a quarter | Double-click, or right-click while holding | Double-tap, or the **Turn** button by the last-touched piece | R, or Shift+R for the other way |
| Choose a piece | Click | Tap | Arrows move to the nearest piece in that direction |
| Move the view | Drag bare table | Drag bare table | Follows the chosen piece |
| Zoom | Wheel or trackpad pinch, or buttons | Pinch, or buttons | + and − |
| See the whole table | Button | Button | 0 |

- A press becomes a drag after 6 px. A lifted piece rises slightly, casts a softer shadow and draws above everything.
- Dragging to the edge of the screen scrolls the table, so a piece can travel further than the view.
- A second finger arriving mid-drag puts the piece down where it is and starts a pinch. A cancelled touch also puts it down.
- Zoom runs from the whole table to the picture's natural size, one image pixel to one CSS pixel, which makes each piece about 84 px wide
  (or to the whole table, on a screen big enough that this is already larger).
  High-density screens will show slight softness at the closest zoom, which suits brushwork. On a phone the first view shows pieces about
  44 px wide, because the whole table at once would make them about 9 px.
- Touch targets for buttons are at least 44 px.

**The lid** rests in the top right corner of the screen as a reference and stays there while the table moves beneath it. Selecting it, or
**Look at the lid**, enlarges it. On phones only the button is shown. The view can move far enough that no piece is ever stuck under the lid.

**Buttons on the table:** Step back, Choose another box, Look at the lid, zoom out, zoom in, whole table. They use the site's existing button
style. Sound, pause and fullscreen remain available at every size. The other page controls hide. This list differs from the telescope's, so the
table needs its own rules, not the `observing` styles.

**Starting again.** The enlarged lid of a started or finished box offers **Start again**. For an unfinished puzzle it asks once: "Tip these
pieces back in the box?" A frame already on the wall stays there.

## Coming back

Each puzzle saves in this browser under its own key, following the existing `a-view:` naming.

- **What is saved:** a version, the puzzle and cut version, a revision number, every piece's position, quarter turn and group in stacking
  order, the last view, and when it was first finished. One more small record holds which box is open. Expect about 5 KB per puzzle.
- **When:** after each piece is put down or turned, and when the page is hidden or closed. A piece still in the air counts as put down there.
- **Reading back:** a record is checked in full before use: 200 different pieces, positions on the table, valid turns, and groups whose pieces
  truly adjoin at exact offsets. An unreadable record is set aside under a second key, never deleted, and the box opens fresh.
- **Two tabs:** a tab never overwrites a newer revision. It adopts the newer one instead, once any held piece is put down.
- **No storage:** the puzzle still works for this visit. One quiet line says that this browser isn't keeping it.
- **Forget visit memory** in Field notes does not touch puzzles. They can be hours of work, and each box has its own **Start again**. The
  panel's text should say so.

Nothing is sent to the server, added to Field notes or shown to other visitors.

## The last piece

1. The last click is followed by a short, quiet run of notes if sound is on. The seams soften and the picture turns upright.
2. After a moment one button appears: **Hang it on the wall**. Step back does the same. There are no confetti, statistics or congratulations.
3. The camera returns to the chair and turns to the wall, where the frame now hangs. The visitor then stands where they were.
4. The desk is clear and the boxes are ready. The finished box can be started again.

Each puzzle has its own place on the front wall, between the window and the armchair corner. That is to the **left** of the window for someone
in the room facing it, because larger `a` lies to their left. In order from the window: The Lakeside Cottage, The Sealed Sea, Lanterns on the Lake. Only finished ones are drawn. The frames are about 90 × 55 cm in dark oak, centred 1.55 m up,
at `a` 14.72–15.62, 15.72–16.62 and 16.72–17.62. In-memory copies of the blueprint with three `picture-large` pieces (taller, at 80 cm) at
these spans passed `validInterior`. How they look beside the chair and side table still needs checking in the room.

If someone finishes a puzzle and closes the page before hanging it, the frame is on the wall next time and the desk is clear.

## The room

- **The desk** under the front window becomes the puzzle table. It widens from 1.5 to **1.8 m**, still 0.7 m deep and centred on the window at
  `a` 13.8. The two books and the cup leave it. The lamp stays and moves out to its end of the desk. An in-memory blueprint with these changes
  passed `validInterior`. At 1.9 m it fails, so 1.8 m is the limit in this position.
- **The boxes** are a stack about 24 cm wide at the end opposite the lamp. With the lamp's 28 cm shade, that leaves about 1.28 m between them
  for the 1.2 m working area.
- **The puzzle on the desk** is one flat picture of the current table, drawn by the same code as the flat view. It updates when the visitor
  steps back and when the room is first built.
- **Frames** depend on the visitor, so they stay out of the frozen blueprint. Their wall positions are authored data with their own test.
- All new geometry uses the cabin's painted-in light (`face`/`lit`), like everything else indoors.

**Light on the flat table.** Tint the table and pieces from the same daylight, lamp and weather values as the study, with a soft wash from the
window side. Update it gently while the visitor works, so an evening at the desk turns to lamplight. Never let it get so dark that pieces are
hard to tell apart. The private light studies apply here too. Pause holds the light but not the puzzle.

**Sound.** The live rain, water and birds continue unchanged. The cottage doesn't muffle them indoors today, and this work doesn't add that. Add a soft wooden click for a join with slight variation, a light tap
for putting a piece down, a short cardboard shuffle for opening a box, and the closing notes. All are synthesised in `sound.js` like the rest,
and silent unless sound is on.

## The pictures

All three are 16:9, at least 1672 × 941. Export each in two sizes: **full** (1672 × 941, up to 700 KB) for the pieces and enlarged lid, and
**small** (836 × 470, up to 160 KB) for the boxes, desk and frames.

| Box | Source | Status |
| --- | --- | --- |
| The Lakeside Cottage | `public/assets/lakeside-day.png` | Ready at 1672 × 941 |
| The Sealed Sea | Storyboard frame 02, "The sealed sea", in `docs/storyboards/celestial.html` | Composition approved. The frame is only 768 × 512, so it needs repainting larger |
| Lanterns on the Lake | New | Needs painting |

The new paintings come from the owner's image tool, as the earlier art did. Claude Code can't generate them here. Record prompts, dates and
originals in `ARTWORK.md`, and keep the originals under `artwork/`. The owner approves each picture before it is cut.

**The Sealed Sea, prompt.** *Repaint the supplied image as one finished 16:9 oil painting, 2048 × 1152 or larger. Keep its composition: a large
horizontal glass bottle on two walnut chocks over green velvet with gold stitching, on a walnut plinth. The neck is to the right, with a cork and
a red wax seal bearing an eight-pointed star. Inside, a three-masted ship with a navy and gold hull, cream sails and three red pennants faces
right on a turquoise sea with small breaking waves. A powder-blue plaster wall behind has skylight falling across it from the upper left and two
round brass instruments at upper right. Rich oil-on-linen brushwork. Give the wall visible strokes, shifts of colour and light, with no large flat
areas. No text, border, frame or people.*

**Lanterns on the Lake, prompt.** *An oil painting, 16:9, 2048 × 1152 or larger, in the same hand and palette as the supplied night painting of
the lakeside cottage. Blue hour, seen from the far shore of the lake, looking back across the water. Dozens of small paper lanterns drift on the
lake, from large and detailed near the foreground to tiny points in the distance, each with a broken amber reflection. In the foreground, a short
weathered jetty with a few unlit lanterns, reeds and stones. Across the water, small but clear: the stone cottage with two amber windows, and the
great oak beside it with a few warm lights among its branches. Layered hills behind. Moonlit broken cloud and some stars above. Keep shadows
readable, never black. Spread the lanterns, reflections, reeds, clouds and stars so that every part of the picture has something to recognise. No
people, boats, text or border.*

**Checks before cutting.** Overlay the 20 × 10 grid. Reject a picture if more than about 20 pieces look interchangeable, or if the lantern scene
is hard to read at the dimmest table light. These checks are for the two new paintings. The cottage picture is accepted as it is: its sky and
water are the slow, quiet part of that puzzle, and every piece still has its own shape.

## How it fits the code

Names are suggestions. The boundaries matter more.

| Part | Responsibility |
| --- | --- |
| `shared/jigsaw.js` | Pure rules: the cut, tipping out, turning, joining, bounds, completion, and checking saved records. No browser or three.js |
| `shared/lakeside-puzzles.js` | Authored data: the three puzzles, their seeds, titles and images, the desk's working area, the seat view and the wall positions |
| `public/space/jigsaw/` | Loaded only when needed: the table drawing, input, boxes and lid, and saving |
| `SpaceView` | When the desk can be used, the camera moves, the desk picture and the frames |
| `app.js`, `index.html`, `style.css` | The button, the table's layer, focus and Escape, alongside the telescope's |
| `scene-description.js`, `sound.js` | New text and cues |

- The site's security policy allows only its own scripts and styles, so use no inline style attributes. Images may be `blob:` or `data:`.
- While the flat table fully covers the room, skip drawing the room. Keep the world clock, light values and sound running.
- The blend happens with the whole table in view, where the 3D desk picture and the flat table must line up. The flat view then eases to the
  saved zoom. This also holds for portrait phones: keep the camera at a fixed height over the desk and widen its field of view to fit, because
  moving back far enough would put it through the 2.7 m ceiling.
- `captureKind` returns null from sitting down until standing, so **Keep this view** can't capture a half-blend.

**When things fail**

| Failure | What the visitor sees |
| --- | --- |
| The puzzle code won't load, or fails while running | They are returned to the room. The button goes away for this visit, and a short message says that the puzzle is unavailable |
| A full picture won't load | The box stays closed: "This box won't open just now." They can try again |
| A small picture won't load | That box shows its title on plain card. That frame or desk picture isn't drawn |
| No desk (bare or skipped furniture, `?interior=0`, `?space=0`) | No button, and no puzzle requests |
| The 3D view is lost while seated | The table is saved and closed, and the painting appears as it does today |

`?puzzle=0` turns the feature off, like the site's other switches: no button, boxes, desk picture or frames.

**Accessibility.** The table is one focusable area with a spoken label and instructions. Announce the chosen piece by kind (corner, edge or
inner), whether it is loose or joined, and roughly where it lies. Announce *Joined* when it joins. Matching pieces by sight remains the
activity, and the description should not pretend otherwise. The room's description mentions the boxes, an unfinished puzzle and each hung picture
only when they are drawn. Focus returns to the **Sit at the desk** button on leaving.

## Budgets

These are targets to measure and record, not measurements.

- Nothing is requested in the yard, and nothing holds up building the cabin.
- For a visitor with no saved puzzle, nothing is requested until they step into the study. The boxes are drawn at first with their titles on
  plain card, and the lid pictures fade in when they arrive.
- For a returning visitor, only what their own desk and wall need loads after the cabin is built, at low priority. They can then see it from the hall.
- Full pictures load only when a box is opened or an unfinished puzzle is resumed at the table.
- At most four extra draw calls in the study, none elsewhere. The existing interior build, mesh and frame budgets still pass.
- On the reference laptop: dragging a loose piece among 200 stays under 8 ms per frame, and dragging a 150-piece group under 12 ms.
- Opening a box takes under 600 ms once its picture has arrived.
- On an emulated phone, dragging stays under 16 ms per frame at four-times CPU slowdown.

## Proof that it works

**Unit tests:** the pinned cut and matching edges; joining within and beyond the tolerance, at each turn, and closing several gaps at once; no join
between pieces that aren't neighbours; bounds for pieces and groups; a scripted solve of all 200 pieces from several random starts; saved
records that round-trip, and damaged ones that are refused; newer revisions winning; wall positions passing the interior rules.

**Browser checks** in a new `scripts/check-puzzle-browser.mjs`, with captures under `docs/puzzle-validation/`:

- sit, lean, open, drag, turn, join, step back and return, by mouse, touch and keyboard;
- reload with a half-made puzzle and find every piece where it was, on the table and on the desk;
- switch among all three boxes without disturbing any;
- finish from a prepared state one piece short, hang it, reload, and see the frame;
- every failure in the table above, `?puzzle=0`, reduced motion and blocked storage;
- captures by day, dusk, night and rain, at laptop size and on portrait and landscape phones.

Then have a person work a puzzle for half an hour on a real phone and a laptop. A check can't tell whether it is relaxing.

New files join the `npm run check` list. Update `README.md`, `ARTWORK.md` and `CLAUDE.md`, and add an **As built** section here.

## Order of work

1. The rules: cut, tipping out, joining and saving, with tests.
2. The flat table with the cottage picture: drawing, dragging, turning, zoom and pan.
3. Boxes and the lid, switching puzzles, and starting again.
4. The desk in the room: clearing it, the boxes, sitting down, leaning in and stepping back.
5. The puzzle on the desk, the frames and the last piece.
6. Light and sound at the table.
7. Keyboard use, descriptions and reduced motion.
8. The two paintings: generation, approval and export. This can start straight away and run beside the rest.
9. Failures, budgets, the browser checks and documentation.

Release with all three boxes. If a painting is late, its box can be left out until it is ready. The boxes and wall must look right with two.

## Left to the builder

Exact tab curves, shadows and easing; how pieces are cached for drawing; the reach of the button and the seat's camera position; sound design within
the notes above; the shape of the saved record; and tuning the 6 mm tolerance, 7° tilt and timings by feel. Change the behaviour described
above only with the owner's agreement.

## As built

Built between 21 and 23 December 2026, on a branch. **Not yet tried by a person.** The half hour at a puzzle, the visit with a screen reader and
listening to the sounds are the owner's, and none has been done. The [review](../../puzzle-validation/README.md) has a sheet for them, how
everything else was checked, and pictures at three sizes in four lights.

All three boxes are ready. Each part of [How it fits the code](#how-it-fits-the-code) is where it was planned. In `public/space/jigsaw/`,
`index.js` joins the parts, `table-paint.js` does the table's painting, `table-draw.js`, `table-input.js`, `table-keys.js`, `table-light.js` and
`table-view.js` are the rest of the table, `boxes.js` the lids, `memory.js` the saving, `seat.js` the camera, and `desk.js` the boxes, pieces and
frames in the room.

### Measured

On an Apple M1 laptop in Chrome 159, with phones emulated at a quarter of the processor's speed. All of it was on battery, except the cottage's own
frame at the end, which was taken earlier on mains power. Medians, p95 and worst are in the
[review](../../puzzle-validation/README.md#measured).

| Budget | Measured | Met |
| --- | --- | --- |
| Nothing requested in the yard, or by a new visitor before the study | As designed | Yes |
| At most four extra draws in the study | One for the boxes, the puzzle on the desk and the pictures on the wall together, and one more for the frames' wood | Yes |
| None elsewhere | None in the living room or upstairs. **One or two from the hall**, looking into the study | Not by the letter |
| One piece under 8 ms a frame | p95 0.5 ms | Yes |
| 150 pieces under 12 ms a frame | p95 1.5 ms, or 4.3 ms at two pixels to one. At 60 frames a second the worst took 2.2 | Yes |
| A phone under 16 ms a frame | p95 2.2 ms for one piece, 3.9 ms for 150 | Yes |
| A box open within 600 ms | 141 ms at worst, and 301 ms on a phone | Yes |

Turning 150 joined pieces paints them all again, which takes 12 ms on a laptop and 31 ms at two pixels to one (p95). It had no target. In the
study by day the cottage's own frame takes 0.03 to 0.05 ms longer than before (on mains power), within its limit, and is unchanged elsewhere.

### Saving, now and later

- **A later version's records are left alone.** A record with a greater version or cut than this code knows isn't damaged. It may be met in an old
  tab, or if the site is put back. It is never moved, removed or written over, and neither is a later record of which box is open. Its box stays shut:
  "This box won't open just now." It has no caption, and nothing of it is on the desk or the wall. The other boxes work as usual.
- **If that happens to the puzzle on the table**, the visitor goes on for the visit and is told once: "This browser isn't keeping your puzzle."
- **Looking costs nobody a move.** Zooming and sliding the table are saved without a new revision, so another tab's next piece stays where it is
  put. A new box is saved as it is tipped out, so two tabs that open it have the same pieces.
- **Two tabs may save at the same moment.** What one writes takes a millisecond or so to reach another, so both can write the same revision. A Web
  Lock doesn't prevent it: in Chrome a tab holding the lock was seen reading what the last holder had already replaced. So each tab compares the
  pieces and not only the revision, when it saves and whenever the browser tells it that another has written. The one that was written over takes up
  the other's table, though never out of someone's hand. If it was written over by older pieces, it saves its own again. The most that can be lost is
  the one move made at that moment.
- **Version 1 is pinned.** `test/jigsaw-saved.test.js` holds two saved puzzles as text, and the storage keys. They must go on opening.

### Found by the browser suite

Two faults, both put right with a test. The page's greeting played again each time someone got up from the desk. A study with no desk still asked
for the desk's data.

### Found in review

Three more, by the owner, on the pull request. Two tabs could save the same revision at the same moment (above). **Turn** could stand beneath the
bottom buttons on a phone, where they take two rows; it now keeps clear of every other button, wherever they are. A table that fits the window but had
been slid partly out of it didn't scroll back when a piece was carried to that edge.

### Different from the design

None of these has been agreed by the owner unless it says so.

- **The desk is stained darker**, for everyone, so that it matches the table when the camera leans in.
- **Start again** is the last answer on every lid. On phones the answers are at the bottom. No press on a box, or run of presses in one spot,
  can then tip pieces out by accident. Presses near the previous one are ignored for a moment after a lid changes, and for longer before an answer that
  can't be undone.
- **The table's own buttons fade** while a lid is up. Sound, pause and fullscreen move to the top of the page while someone is at the table.
- **While a finished picture is on the table** only **Hang it on the wall** and **Step back** are offered, and both hang it.
- **A picture that is already on the wall starts again without a question**, since its frame stays.
- **With reduced motion** hanging a picture shows a still view of its frame for 1.6 seconds, and then fades back to where the visitor stood.
- **On phones the picture of the table lying on the desk** is smaller, 1024 pixels wide.
- **A covered piece is still called an edge or a corner** aloud. Only its shape is hidden.
- **The jetty lanterns in Lanterns on the Lake are lit.** The prompt asked for unlit ones. The owner accepted this.

### Words the owner hasn't seen

On the page: "Opening the box…", "Leave them as they are", "Tip them back in", "This browser isn't keeping your
puzzle.", "The puzzle is unavailable.", and "Puzzles are kept separately." in Field notes. The new hints are
"Drag a piece. Double-tap to turn it." and "Arrow keys choose a piece. Space lifts it. R turns it."

Spoken: "Jigsaw table: {title}" with its instructions; "Inner piece", "Edge piece" or "Corner piece" with "loose" and one of nine places; "Joined
pieces, {place}." with or without "with an edge" or "with a corner"; "Lifted.", "Put down.", "Turned.", "Joined."; and "The picture is complete. It
can now be hung on the wall."

In the room's description: the sentences for the boxes, an unfinished jigsaw and hung pictures; "At the study desk, leaning over the jigsaw
table."; and "Press Step back to return to the room."

### Known limits

- Tried only in Chrome on one Mac, with phones emulated. Safari before 16.4 ignores the layouts for small windows.
- Matching pieces needs sight. Spoken places are nine parts of the table. Left and Right at the table's edge can move along the edge.
- In windows of about 350 × 360 and under, three boxes scroll. With text at twice its size, a few questions and lids overlap or don't fit in low windows.
- Between 501 and 640 px high, the answers are at the bottom and the raised lid is smaller.
- On upright phones, repeated taps where **Put it down** was can land on **Step back**, which gets the visitor up. Nothing is lost.
- About nine pieces of the dark plinth in The Sealed Sea are hard to tell apart in the dimmest light, which never falls below 0.80.
- The size of the picture on the desk is chosen once per visit. The room notices another tab's save only when the visitor sits down.
- If the study's light fails, the desk and the table are about 25 levels of 255 apart where one turns into the other.
- If a small picture fails, its box still says "On the wall" though no frame is drawn.
- Two tabs that remove and make the same record at the same moment can disagree. If saving has already failed and a load then fails too, the
  stored puzzle is hidden for that visit, though not changed.
