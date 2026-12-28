# Mementos and the map

**Status: approved by the owner on 27 December 2026. Built, and on by default since 28 December. Nobody new to the place has [tried it](#not-done-yet) yet.**

Twelve ordinary objects lie about the world. Each belongs to one place worth returning to. A visitor who finds one can put it in a bag,
carry it anywhere and set it down. From then on, using it takes them back to the place it came from. A private map fills in as they walk
and shows where they left each one.

| After a first visit | After several |
| --- | --- |
| ![A map page showing only the Great Fork, Entrance Hall and Workshop](2026-12-27-mementos-map-early.jpg) | ![The same page with most of the lower rooms filled in, and a list of objects below it](2026-12-27-mementos-map.jpg) |

These are throwaway mockups drawn from the real plans. They fix the layout and the direction, not the finish.

"Memento" is the name in the code and in this document. Visitors never see it. The page only names the objects themselves, "your bag" and
"your map". ("Keepsake" already means the picture saved by **Keep this view**.)

In this document **the owner decided** marks what they chose. Everything else was proposed here and approved with the document. The main ones
are gathered in [Calls made for the owner](#calls-made-for-the-owner).

## Why

The owner wants "to reward exploration and make it easy to move back to places of interest without always having to walk through the entire
world space". The world now has a yard, a two-storey cabin, an oak of about thirty rooms on several levels, and a ship with three decks. The
Crown is a long climb each time.

The test of the idea: someone climbs to the Crown for the first time, finds the acorn, and leaves it by the cottage door. A week later they
open the page, see it there, and are back at the Crown in a moment. They know why it goes there because they carried it.

## Goals, non-goals and anti-goals

**Goals**

- Twelve objects, each at home in the place it leads to, each recognisable at standing height.
- Pick up, carry several, set down, use, and pick up again, in all four places: yard, cabin, Old Oak and the Celestial.
- A map with a page for each floor, showing where the visitor is, where they have been and where they left things.
- Everything is as they left it on the next visit in the same browser.
- Mouse, touch and keyboard, on a laptop and a phone.

**Non-goals for this release**

- Travelling from the map. **The owner decided** it is "just a guide".
- Two-way objects, or choosing where an object leads.
- Setting things on tables, shelves or stairs. Only floors, decks and ground.
- Sharing objects or maps between visitors or devices. The server stays read-only and learns nothing of this.
- Objects or the map in the 2D painting (`?space=0`).
- Moving existing furniture or props.

**Anti-goals.** It has failed, even if it works, when it does any of these:

- shows a count, percentage, checklist, badge, or any sign of how many objects or rooms are left;
- moves someone who did not press a button to travel;
- loses an object, or strands one where its owner can't reach it;
- makes the rooms look like a game level, with markers seen through walls or arrows to follow;
- slows the first view of the yard or the building of any room.

## Approaches considered

**How the objects are built**

1. **One shared set. Chosen by the owner.** Each object is modelled once as a small separate piece. When a visitor enters a place, the objects
   there are added to its scene and lit to match the spot. Picking up, setting down, travel and saving are written once. The cost is
   matching the light in four places.
2. **Built into each place.** Each room makes its own object with its own materials. They would look perfect at home, but any object can end up
   anywhere, so each would need four versions.
3. **Painted cut-outs** that always face the visitor. The quickest and lightest, but they would look like stickers beside the cabin's
   furniture, most of all from above, which is how an object on the floor is seen.

**The map.** The owner chose a page for each floor over a single cutaway picture (most charm, but shows only the room and is tiny on a phone)
and tilted, stacked floors (shows how places connect, but is the busiest and hardest to read).

**Carrying.** The owner chose several in a bag over one at a time in the hand.

## The twelve

**The owner decided** on about a dozen, and saw this list. Sizes are a little larger than life where the real thing would be lost on a floor.

| Id | Object | Leads to | Lies at home |
| --- | --- | --- | --- |
| `brush` | Paintbrush, 26 cm | The painting's viewpoint | On a flat stone beside the path at the arrival spot |
| `stone` | Smooth lake stone, 18 cm | Water's edge | On the bank among the reeds, clear of the water |
| `seeds` | Seed packet, 14 cm | Kitchen garden | On the soil of the raised bed, in the corner nearest the path |
| `candlestick` | Brass candlestick, 24 cm | Living room hearth | On the living room's low table |
| `glasses` | Reading glasses, 15 cm | Study | On the study cabinet, away from the jigsaw desk |
| `compass` | Pocket compass, 11 cm | Sky Room | On the trunk |
| `bell` | Handbell, 15 cm | Great Fork | On the hall table |
| `feather` | Fallen feather, 28 cm | Nest Hide | On the floor below the viewing slot |
| `boat` | Toy boat, 24 cm | Water Porch | On the boards beside the settle |
| `lantern` | Small copper lantern, 20 cm | Foot of the Heartwood | On the Root Landing floor |
| `acorn` | Carved oak acorn, 14 cm | The Crown | On the deck beside the bench |
| `rope` | Knotted rope, 16 cm | The Celestial's lookout | On the lookout's boards, in the far corner below the coat |

The compass, stone and rope need shapes that differ from the instruments, shore stones and rigging already near them.

The lantern replaced an iron key. The Root Landing has a carved door that never opens, and a key at its foot would promise that it does. **The
owner decided** on the lantern. It is unlit, so it adds no light to the landing, and must look unlike the lanterns fixed in the oak.

Each object has two authored positions: where it lies at home, and where the visitor arrives. They arrive standing about 1.2 m from its
home spot, facing the thing that makes the place worth visiting (the lake, the fire, the view from the Crown), not facing the empty spot.
The painting's viewpoint uses the existing arrival pose.

## How it works

### Finding one

An object looks like part of the place it lies in, with one thing that sets it apart: a soft light on the ground round it and a few golden
motes that drift up from it. **The owner decided** on it from these three.

![Three cues on a stone by the lake and an acorn on the Crown: a paper tag, a glint, and a soft light with motes](2026-12-27-mementos-cues.jpg)

Left to right:

1. **A paper tag on red string.** It carried the name of the place, so it also said where the object leads. It was chosen first and built, and
   replaced once it had been tried.
2. **A glint** that comes and goes every few seconds. It is easier to notice from across a room, but it says nothing, and can be missed.
3. **A soft light with drifting motes. Chosen.** On 2026-12-27, having seen the tags, the owner said: "I think the magic sparks around objects
   would be better than the label though, let's go with that." It is the most magical, and the easiest to see at night.

What is lost with the tag is the name of the place. An object no longer says where it leads by looking at it: its row in the **Bag** does, and so
does the **Go to …** button when it lies away from home. Nothing else was added to make up for that.

The sparks are the same warm gold for all twelve, at home and when set down elsewhere, and nothing else in the world has them. They don't show
which object it is, whether it has been found, or how many are left.

- **The light** is a pool about 25 cm round the object, strongest beside it and gone at its rim. It is smaller on small furniture and beside a
  wall, so it is never cut off in a line and never hangs past an edge. Where one side is held in the others draw in too: no side goes more than
  1.5 times as far as the one across, but for up to 12 cm right up against something. It is as strong beside the object where it is small. At
  home each object lies where the light shows past it on every side.
- **Eight motes** rise from round the object to between 35 and 50 cm, swaying a little. Each fades in low and out high and takes four to seven
  seconds.
- They read against sunlit grass at noon and pale boards indoors, and at night are no brighter than a lit path light in the same place.
- In a few places in the Old Oak the sun lies in patches of the same yellow, where more light can't be seen: in the Great Fork and its high
  gallery, on the high bridge, in the garden and on the Crown. There, by day, the light and each mote have a deeper amber glow under them,
  which falls away evenly and has no line round it, and is a little stronger from four metres off than from near to. It goes with the sun: it
  fades as cloud comes over, rain cloud too, and there is none under full cloud or at night. The place decides it, never the object. In the
  yard, the cabin, the rest of the oak and aboard the Celestial the sparks are light alone, by day too.
- From across the yard they fade away before the object is no longer drawn.
- With reduced motion, or while the view is paused, the motes hang where they are, spread over their height, and the light stays.
- When the object is picked up the light goes first and the motes rise with it. With reduced motion all of it goes at once.

### Picking up

Within 1.6 m of an object, on the same floor, with it in view and roughly ahead, a button appears in the caption row where **Step aboard** and
**Sit at the desk** appear: **Pick up the lake stone**. If several are in reach, the one nearest the middle of the view is offered.

Pressing it lifts the object for about a third of a second and it is gone from the floor. Under reduced motion it goes at once. A short message
says "The lake stone is in your bag." Its place at home stays empty while it is away. There is only one of each.

Tapping an object walks to it, like tapping the floor beside it. It never picks up or travels.

### The bag

The **Bag** button joins the page's tools after the first find, and stays from then on. It opens a small panel listing what is carried. Each row
has a drawing of the object, its name, where it leads, and **Set it down here**. The bag has no limit. An empty bag says "Your bag is empty."

An object does nothing while it is in the bag. It has to be set down before it can be used, so using one always leaves it behind.

### Setting down

**Set it down here** closes the panel and puts the object on the floor about 70 cm ahead. The spot must satisfy all of these:

- the same floor, deck or ground the visitor stands on, with nothing solid between them and it;
- ground or floor that can be walked on, with 12 cm clear of furniture and walls. Slopes are fine, such as the bank and the High Bridge, and the
  object tilts to match;
- not on any stair, ladder or flight, not in a doorway, not in the swing of a door;
- at least 25 cm from another object.

If the first spot fails, try nearer and to each side, then beside the visitor's feet. If nothing fits, the button is disabled with the reason
beside it: "There's no room to set anything down here." On a stair it reads "Find level ground first."

Objects don't block walking. In long grass an object must still show at least half of itself from standing height, and its light and motes.

Then the view tips down, gently and in about half a second, until the object can be seen clear of the caption, the buttons and the tools, and as
much of the light round it as can be: all of it for one straight ahead. **The owner decided** on this on 2026-12-27: "yes, tip the view down when I
set something down." Before, the view was left as it was, and an object set down from a level gaze lay below the picture. It follows these rules:

- If they can already be seen, nothing moves. With reduced motion, or while the view is paused, it is there at once.
- Only the view moves, never the feet. It turns to the side only for the object itself: when tipping alone can't show it whole, or when it lies
  too far aside to be offered. It turns no further than it must for that. The light alone never turns it, so to one side some of the light may
  stay covered.
- It never looks further down than the visitor could. Where not all fits, the object comes before its light.
- Anything the visitor does ends it at once, wherever it has got to: looking, walking, a press on the view, **Go**, **Pick up** or opening a
  panel. It doesn't start again by itself, and the view stays where it ends.
- **Put it back** does the same when the home is roughly ahead. It never turns the visitor round.
- It follows only the visitor's own press: not another tab's change, a reload, an arrival or a pick up.

Set down within 1.6 m of its own home, as far as it can be picked up from, the button reads **Put it back**, and the object returns to its exact home spot. At home it can be picked
up but offers no travel, as it would lead nowhere.

### Using one

An object that is away from home and on the floor offers two buttons: **Go to the water's edge** first, then **Pick up the lake stone**.
Pressing **Go**:

1. The destination is made ready, if it isn't already. The button reads **Cancel** meanwhile, and nothing else changes. Walking away also cancels.
2. The view fades out and in, as at the cottage door. With reduced motion it is a cut.
3. The visitor stands at the object's arrival pose. The object stays where it was. The bag comes along.
4. The new place is announced to screen readers: "At the water's edge."

If the destination can't be made ready within 10 seconds, or fails, the visitor stays where they are: "The way there is closed just now."

**The Celestial.** The ship can only be boarded beside the bottle in the Sky Room. So the rope fades to the Sky Room and boards from there without
another press, ending at the lookout. The visitor may see the Sky Room for a moment while the ship is prepared. If boarding fails they are
left standing in the Sky Room, with the ship's usual message. Used from elsewhere on the ship, the rope is a simple fade to the lookout.
Leaving the ship through any other object fades straight to its destination, without showing the Sky Room on the way.

**Return** and **Return to Sky Room** keep working exactly as now. The place remembered between visits is wherever the visitor ends up, by the
existing rules.

### When travel isn't offered

No memento button appears while the visitor is crossing a door, at the telescope, at the jigsaw desk, boarding or leaving the ship, or using
one of the ship's close-up stations. The Bag and Map buttons hide too, except on the ship's decks, where they stay.

If a place is switched off (`?ship=0`, `?oak=0`, `?interior=0`), objects that lead there can still be picked up and set down, but don't offer
**Go**. Objects left in a place that is switched off stay recorded there, untouched, until it is back.

## The map

**Map** sits beside **Field notes** at the top of the page whenever the 3D view is showing. It opens a paper panel like Field notes, and walking
stops while it is open.

### Pages

| Group | Pages |
| --- | --- |
| Yard | Yard |
| Cottage | Downstairs, Upstairs |
| Old Oak | Lower rooms, Galleries, Canopy, Crown, Heartwood |
| The Celestial | Upper deck (with the lookout inset), Living deck, Hold |

A page's tab appears once the visitor has been on that floor. The panel opens at the page they are on. A gold dot marks a tab where something was
left, and a red dot the visitor's own. On a phone the tabs wrap or scroll. The page keeps its proportions and can be read without zooming.

The Heartwood stair turns three times over the same ground. Its page is one spiral with the four alcoves around it, and the visitor's marker
says which turn they are on.

### What is drawn

- **The yard is drawn from the start.** All of it is in sight on arrival: shore, path, cottage, oak and garden beds.
- **A room appears once the visitor has stood in it,** by walking or by arriving. Seeing it through a door doesn't count.
- **A corridor appears once it has been walked, without a name.** Several of the oak's corridors share a number with the room at their far end.
  Stepping into one must not draw or name that room.
- **A stair appears on both floors once it has been walked.**
- **A gap in a wall shows a doorway not yet tried.** The room beyond isn't drawn, named or hinted at in any other way.
- **Names** are the ones already used by the rooms. The study is labelled **Cottage library**. Visitors know it as the library,
  but the oak has a Library too, and the cabin has a library nook upstairs.
- **The visitor** is a red marker with a point showing which way they face.
- **Objects** lying about are drawn at their exact spots. An object still at home that hasn't been found is never drawn or mentioned. One that was
  found and put back is drawn at home.

Plans are drawn from the same data that the rooms are built from, so the map can't disagree with the walls. The look is ink on the site's paper
with a light wash, as in the mockup. Lines are drawn, not photographed or generated images.

### Under the page

Two short lists: **In your bag**, and **Where you left things**, such as "Lake stone, up at the Crown. Goes to the water's edge." Choosing a line in
the second turns to its page and rings the object. It doesn't travel.

At the very end, **Start the map again** clears the explored rooms and puts all twelve objects back home. It asks once: "Clear your map and put
everything back where you found it?" It is the only thing that does either. Afterwards it is as if nothing had been found: the Bag button goes until
the next find, and only the room the visitor stands in is drawn. Until something has been found it asks only "Clear your map?" and says nothing of
things put back, since that would hint at them. It does the same if the objects are switched off or their record can't be used, and clears the map
alone.

## Remembering

Two records in this browser, following the existing `a-view:` naming. Nothing is sent anywhere.

| Record | Holds | Size |
| --- | --- | --- |
| Mementos | A version, a revision, which objects have ever been found, and for each one away from home either "in the bag" or its place, floor or surface, position and turn | Under 2 KB |
| Explored | A version, a reset number, and the set of rooms, corridors and stairs that have been stood in, one entry for each area of the plan | Under 2 KB |

- **When:** at once, on every pick up, set down and newly entered room. Travel changes neither record except by exploring the arrival room.
- **Reading back:** checked in full before use. A damaged record is set aside under a second key, never deleted, as the jigsaws do, and
  that record starts afresh, with all objects at home or an empty map. A record from a later version is never touched. If it is the objects' record,
  they are absent for that visit and the map works without them. If it is the map's, the map is kept only for that visit.
- **A spot that is no longer valid,** because a room or its furniture changed, puts that object in the bag. It is never lost or left inside something.
- **Two tabs:** a tab never overwrites a newer revision of the mementos. It adopts it, then applies nothing of its own. An object can never
  be in two places. Explored rooms are combined when
  both tabs have the same reset number. Otherwise the higher number wins, so an old tab can't bring back a map that was cleared.
- **No storage:** everything works for the visit. The map says that this browser isn't keeping it.
- **Forget visit memory** in Field notes touches neither, and says so, as it does for puzzles. It speaks of the bag only once something has been
  found, and of the map only where there is one: not in the painting, nor with `?map=0`.
- Someone who has visited before starts with an empty map, plus the room they are standing in.

## Light and drawing

Each object is one small mesh group: the object, and its soft contact shadow, light and motes as one more. It is added to the scene of the place it lies in and hidden
with its room by that place's existing rules.

| Place | Light |
| --- | --- |
| Yard | The yard's own scene lights and painterly pass, so it is painted like everything around it |
| Cabin | The painted-in light, through the existing `attach` hook and its lit materials. Weights are worked out for the spot when the object is put there |
| Old Oak | The oak's lit materials, with the weights of the room it is in, through an `attach` like the cabin's. Before a live window the sparks are drawn after the view through it |
| The Celestial | The ship's lighting, with the light of the boards right beneath it, put up anew on every boarding. The ship is drawn after the Sky Room, and the sparks after the ship |

- An object must read clearly in the darkest place it can be left at night. Set a floor on its brightness there, no brighter than a lamp-lit wall.
- When a place falls back to flat light, its objects do too. They keep their sparks, which take no light from the place.
- If the sparks can't be drawn there are no objects: without them nothing would set one apart.
- They appear wherever that scene is seen: through windows, from the ship looking out at the Sky Room, and in **Keep this view**.
- The accessible description names an object only when it is drawn and near: "A lake stone lies here, with sparks
  drifting round it." With reduced motion it says "with sparks round it."

**Sound.** A soft tap for setting down and a quiet lift for picking up, made in code like the rest and silent unless sound is on. Travel uses no
sound of its own.

## How it fits the code

Names are suggestions. The boundaries matter more.

| Part | Responsibility |
| --- | --- |
| `shared/mementos.ts` | Pure rules: the state of each object, picking up, setting down, using, and checking saved records |
| `shared/lakeside-mementos.ts` | Authored data: the twelve, their names, home spots and arrival poses |
| `shared/explored.ts` | Which room, stair and map page a pose belongs to, for every place |
| `public/space/mementos/` | Loaded after the first view is up: models, sparks, light per place, reach, and saving |
| `public/space/map/` | Loaded when the map is first opened: the pages and the panel |
| `SpaceView` | What is in reach, travel, and handing objects to the current scene |
| `app.ts`, `index.html`, `style.css` | The buttons, panels, focus and Escape |

What exists and can be used:

- `createPassage(…).send(pose)` in `public/space/passage.ts` already fades to a pose in the yard, cabin or oak, and `returnToArrival` uses it
  from the cabin and oak. Travel adds making the destination ready first (`buildInside`, `loadOak`), which today only happens on approach.
- The pose checks: `walkable` and `oakValid` for the yard, `floorArea` and `onStair` for the cabin, `validOakPose` for the oak, `validShipPose` for the
  ship. The setting-down rules are built from these, with the object's smaller radius.
- `previewShip(saved)` already boards straight to a saved pose without the walk-in. It needs the visitor in the Sky Room with the bottle in
  clear view, and `shipHome` fixes how close.
- **Fading while aboard is new work.** `SpaceView.step()` returns early on the ship, before the passage runs, so a fade sent there never moves.
  `returnToArrival` avoids this by calling `finishShip` first, which shows the Sky Room. Leaving by an object, and using the rope from
  elsewhere on the ship, need the passage to run aboard, and `finishShip` to happen while the view is covered. Give both their own tests.
- The passage owns the only fade. Travel must go through it, so two fades can never fight over the visitor.
- The site's security policy forbids inline styles. SVG presentation attributes are fine.
- Keys: walking uses W A S D, Q, E and the arrows. Enter already boards and reads tree prints. Mementos take no keys of their own. Every
  control is a real button, reached with Tab.

The captain's chess set, approved the same day, also adds to the Celestial's actions. Whichever is built second fits around the other. They
share no data.

**Switches.** `?mementos=0` removes the objects and the bag. The map still works. `?map=0` hides the map. Both leave saved records alone.

**When things fail**

| Failure | What the visitor sees |
| --- | --- |
| A request for the memento code fails | No objects, bag or buttons until it comes. It is asked for again after 2, 4, 8 and 16 seconds, and they then appear without a reload |
| The memento code never comes, or fails as it starts or while running | No objects, bag or buttons for this visit. Saved records are untouched. The map still works |
| One object can't be drawn | The others are. That one can still be seen in the bag or the list, and picked up |
| A request for the map's record fails | No **Map** button until it comes. It is asked for again in the same way, and the map then has where they have been meanwhile |
| The map's panel won't load | "The map won't open just now." They can try again |
| The 3D view is lost | The painting, as today, with no Map or Bag buttons |
| The furniture an object lies on at home is missing (`&bare=1`, or a skipped piece) | It lies on the floor at an authored spot below |

## Accessibility

- The buttons say what they do and to what: "Pick up the lake stone", "Go to the water's edge". They are ordinary buttons in reading order.
- A button that appears or goes never takes focus. If the one in focus goes, focus moves to **Walking help**, as for the telescope.
- After travel, focus stays on the page and the new place is announced once.
- The map has the same information in words: for each page, the rooms explored; where the visitor is; and the two lists.
- Tabs, lists and panels work by keyboard, and targets are at least 44 px. Escape closes the panel.
- On a phone the caption row can hold **Go**, **Pick up** and one existing button without covering the tools.

## Budgets

These are targets to measure and record, not measurements.

- Nothing is requested before the first view is up. Then at most 60 KB compressed for the objects, and 30 KB for the map when it is first opened.
- At most two extra draw calls for each object in view, and none for a place with no objects.
- All twelve in one room add at most 1 ms to a frame on the reference laptop, and don't cause a phone to step down a tier.
- Adding the objects of a place takes under 8 ms, and never in the same frame as building a room.
- **Go** to a place that is already built starts its fade within 100 ms. To the oak or cabin from cold, within 3 seconds on the reference laptop.
- The map opens within 200 ms after its first load.
- The existing build, mesh and frame budgets still pass.

## Proof that it works

**Unit tests:** every arrival pose, floor home and fallback spot is valid under its place's own walking rules; every
home on furniture rests on that piece and is within reach of a valid standing pose; each object is in exactly one state after any run
of actions; setting down refuses stairs, doorways, walls and other objects in all four places; **Put it back** at 1.6 m and not beyond; records that
round-trip, damaged ones refused and later ones left alone; an invalid spot going to the bag; two tabs; every walkable surface in the four
places maps to exactly one map page; every explored room is drawn on its page; nothing unexplored is named.

**Browser checks** in a new `scripts/check-mementos-browser.ts`, with captures under `docs/mementos-validation/`:

- find, pick up, carry, set down, use and move an object, by mouse, touch and keyboard;
- travel between every pair of places, including onto the ship, off it and within it, with the oak and cabin not yet built;
- cancel while a destination is being made ready, and fail one on purpose;
- reload with objects in the bag and in each place, and find them all;
- every map page, early and late, on a laptop and on portrait and landscape phones;
- each object at home and in one foreign place, by day, dusk, night and rain, on all three tiers;
- **Start the map again**, including with an older tab still open;
- both switches, blocked storage, reduced motion, and every failure in the table.

Then have a person who hasn't read this explore for twenty minutes. Do they find one without being told? Do they understand where it goes before
they use it? A check can't answer either.

## Order of work

Each step leaves the site working. The map can be released at step 2.

1. The rules, the records and the authored spots, with tests.
2. **The map,** with rooms filling in. It is useful by itself.
3. The object layer in the yard: three objects, the cue, the bag, setting down and using.
4. The cabin, and travel between the two from cold.
5. The Old Oak.
6. The Celestial.
7. All twelve models finished and reviewed in place, with sound and descriptions.
8. Failures, budgets, the browser checks and documentation: `README.md`, `ARTWORK.md`, `CLAUDE.md`, and an **As built** section here.

Objects stay off by default through step 6, and `?mementos=1` turns them on for review, as the Celestial did before its release. They are turned on
for everyone at the end of step 8, so that nobody finds five of them and assumes that is all.

## Calls made for the owner

A fresh reviewer checked this design against the code before the owner saw it, and it was corrected.

Seen and not objected to: an object only works once set down; travel is always a press; one of each; no limit to the bag; its button appears
after the first find; everything lasts between visits; unexplored places stay blank with no counts; the yard is drawn from the start.

New in this document, and approved with it:

1. **Floors only.** Things can't be set on tables or shelves, though some lie on furniture at home.
2. **Not on stairs or in doorways.**
3. **Start the map again** also puts every object back home.
4. **The rope passes through the Sky Room** for a moment on the way aboard.
5. **Existing visitors start with an empty map.**
6. **The acorn is a carved one,** about the size of a fist. A real one would be invisible on the Crown's deck.
7. **The map isn't an object you find.** It is there from the first visit.
8. **The study is called "the cottage library"** on its buttons and map page.
9. **The map comes out first,** and all twelve objects together later.

## Left to the builder

Exact spots and poses within the table above; the models and materials; how light is worked out in the oak and on the ship; the
reach and view angles, tuned by feel around the figures given; how an object stays visible in grass; the line quality and labels of the map; the
shape of the saved records; and timings. Change the behaviour described above only with the owner's agreement.

## As built

### The map

Built on 27 December 2026. It works without the objects, and they without it.

| Lower rooms, early | The same page, full |
| --- | --- |
| ![The Great Fork, Entrance Hall and Workshop alone on the page](../../mementos-validation/laptop-early-oak-lower.jpg) | ![All the lower rooms with their names](../../mementos-validation/laptop-full-oak-lower.jpg) |

Also: [the yard](../../mementos-validation/laptop-full-yard.jpg), [the Heartwood](../../mementos-validation/portrait-full-oak-heartwood.jpg) and
[the galleries](../../mementos-validation/portrait-full-oak-galleries.jpg) on a phone, and
[the living deck](../../mementos-validation/landscape-full-ship-living.jpg) on a phone held sideways.

`shared/explored.ts` and `shared/map-plan.ts` hold the areas and plans. In `public/space/map/`, `explorer.ts` keeps the record, `drawing.ts` draws
a page and puts it into words, and `names.ts` finds each name a place. The panel is `public/map-page.ts`.

| Budget | Measured | Met |
| --- | --- | --- |
| Nothing requested before the first view | The record's three small files after it, and the rest at the first press | Yes |
| At most 30 KB compressed | 29.7 KB with the two lists, counting every file a visit without a map doesn't load | Yes, by 259 bytes |
| Opens within 200 ms after its first load | Lower rooms 18 and 20 ms, Heartwood 35 and 40 ms (median, then worst of nine) | Yes |

The first press took 87 and 113 ms from a server on the same machine. All of it was measured on an Apple M1 laptop on mains power, in Chrome 159
without a window, with `node scripts/check-mementos-browser.ts --map`. Files are compressed one by one with gzip, and a KB is 1,024 bytes.

Where it differs from the design, or settles what was left open:

- **Names.** A name goes inside its room on one line, two or three, or turned up a tall room. If it fits none of those ways it stands on blank paper
  beside the room with a line to it, which starts at its letters. Those lines never cross. Two names keep at least half a line
  between them, so that they don't read as one name on two lines. A 390 pixel phone has room for every name. On narrower ones the
  laundry's doesn't fit, nor do the Knothole's and the Heartwood Vestibule's at 320, and these are only in the words.
- **The yard** prints The Old Oak, The cottage and Stillwater, and not its own name, which is on the tab.
- **The Heartwood** is drawn as if seen from above, so an upper floor hides what lies under it. The turn is written in the well of the stair and in the
  line under the page. The Knothole and the Keeper's Landing lie one over the other and share an outline.
- **The page's size.** Every page takes the same height where the window allows it, so the tabs stay put. In a low window the page scrolls under
  the tabs, and opens where the visitor is.
- **The button** also hides at the telescope, at the library desk, in doorways and in the ship's close views.
- **Start the map again** asks "Clear your map?" with **Clear it** and **Keep it**. Keep it lies where the link was, so a double press clears nothing.
  Once something has been found the question is the longer one [above](#under-the-page).
- **Other tabs.** Clearing the map in one tab clears it in the others, even in an open panel.
- **The two lists and the gold dots** came with the objects. `?mementos=0` leaves them out.

### The objects

Built on 27 and 28 December 2026, and on by default from the 28th. `?mementos=0` switches them off, and older `?mementos=1` links still work.

![The twelve where they belong, by day and at night](../../mementos-validation/homes-by-day-and-night.jpg)

`shared/mementos.ts` holds the rules and records, `shared/lakeside-mementos.ts` the twelve, and `shared/resting.ts` where one can lie and what is in
reach. In `public/space/mementos/`, `visit.ts` keeps the state and decides what to draw and offer, and `host.ts` joins it to the view. Each place has a
shelf that takes the objects into its scene and light: `yard.ts`, `cabin.ts`, `oak.ts` and `aboard.ts`. `public/space/travel.ts` carries the visitor.
The bag and the two buttons are `public/bag-page.ts`.

| Budget | Measured | Met |
| --- | --- | --- |
| Nothing requested before the first view | None of their own files. A few small ones that they share with the rooms do come earlier: see the end of the list below | Yes |
| At most 60 KB compressed | 56.3 KB, counting every file a visit without them doesn't load | Yes |
| At most two more draws for each object in view, none for a place without | 24 for twelve. None left over | Yes |
| All twelve in one place: at most 1 ms more a frame, and no tier lost on a phone | Yard 0.34, cottage 0.41, Old Oak 0.05, ship 0.54 ms. `full` with and without on an emulated phone | Yes |
| Adding a place's objects under 8 ms, never in a frame that builds a room | At worst 7.5 ms of any one frame. They come one a frame, so all of a place's can take longer together | Yes, narrowly |
| **Go** to a place already built fades within 100 ms | 62 to 85 ms | Yes |
| **Go** to the oak or the cabin from cold within 3 s | At most 1.8 s, to the end of the fade. To the ship, at most 2.0 | Yes |
| The map opens within 200 ms after its first load | 40 ms at worst | Yes |

Measured on 28 December 2026 on an Apple M1 laptop, in one run of all 107 checks in `scripts/check-mementos-browser.ts`, which passed. The
[review](../../mementos-validation/README.md) gives the machine's load with each figure and says what each check tries.
[Every number](../../mementos-validation/browser-results.json) is kept.

With `?mementos=0&map=0` the yard, the cottage, the Great Fork and the ship's main deck are the same, dot for dot, by day and at night, as on the
commit from before any of this. The older suites pass with the objects on.

What changed from the design, each time with the reason:

- **Sparks, not paper tags.** The tags were built first. Having tried them, the owner chose the light and the motes, and the tags were removed. See
  [Finding one](#finding-one).
- **The view tips down** to what has just been set down. The owner decided on this too. It turns aside only for the object itself. See [Setting
  down](#setting-down).
- **A deeper glow by day in five rooms of the Old Oak:** the Great Fork, the high gallery, the garden, the High Bridge and the Crown. On patches of
  sun the light was as good as lost: on the Crown hardly a dot of the picture was a deeper gold for it. Everywhere else it is as the owner approved
  it.
- **Homes moved** from where they were first put, by between a few centimetres and 64. The seed packet lies on the soil, not on the edge of its bed,
  and the candlestick, the glasses and the compass a little further in, so that the light shows all round them. The rope went from one corner of the
  lookout to the other, 64 cm away: whoever climbed up had it behind them and below the picture.
- **Put it back** reaches 1.6 m, as far as **Pick up**, and not 1.2. The seed packet could be picked up from where one arrives but not put back.
- **Grass is kept low** a little further out than the 30 cm first planned, or long grass hid more than half of some objects.
- **Nothing is offered before its turn to be drawn has come.** In a cottage still to be built, the button used to come up to half a second before
  the thing. One whose drawing failed is still offered, as the [table of failures](#how-it-fits-the-code) says.
- **Until something is found, nothing on the page hints that there is anything.** The map's question, what it says once cleared, and Field notes all
  wait for what brings the **Bag** button. The design had the longer question for everybody.
- **One dropped request doesn't cost a visitor their map or their bag.** The first [table of failures](#how-it-fits-the-code) had the objects gone for
  the visit, which looks like lost things. `SpaceView.askFor` asks for the map's record, the objects and the ways between places, and all three
  recover. The first two are asked for again after 2, 4, 8 and 16 seconds and then no more, and not at all once the view has gone or the painting has
  taken over. The ways between places are asked for when something comes to be offered or is picked up, never in between. What throws as it starts
  or while it runs isn't asked for again. Until the map comes, the view keeps where the visitor walks, a spot for every half metre, and hands it over.
- **A first journey to a place** is made behind the visitor's back while the button reads **Cancel**. The fade in waits until the new place has been
  drawn once. Without that a first arrival appeared all at once.
- **The rope** goes by the Sky Room, as designed, and the visitor sees it for a moment. The programs that draw the objects aboard are made in the
  ship's first drawn frame, in the middle of the crossing, and that frame takes about 50 ms. The objects are then there when she comes into view.
- **The small landing of the oak's outdoor stair** never has room for anything: it is all doorway and stair.
- **On a phone held sideways, by the bottle's pedestal,** three buttons fill the row. The view tips as far as anyone can look down, and still only
  about half the object clears them.
- **Small requests that come without the objects too.** With `?mementos=0&map=0` a visit asks for three more small files than before any of this was
  built, all with the 3D view itself and so before it is up: `interior/attachments.js` (1.5 KB compressed), `warming.js` (0.8) and `view-words.js`
  (1.3). The Old Oak brings `oak-lighting.js` (1.8). The objects share the first two and the last with the rooms. Most of what they hold was in
  larger files before. The map asks for `ship-plan.js` (5.3) after the first view, on every visit that has a map.

### Merging with the captain's chess set

For whoever merges second. The reviewer read both branches. Nothing has been built or tried with the two together. What is said of the code here has
been checked, and what is said of the chess branch is the reviewer's.

- **A journey being made ready can set out under the game.** `Travel.#engaged()` in `public/space/travel.ts` says whether the visitor is in the middle
  of something. It must also ask for chess's `chessStage`, and `TravelHost` there must name it. Git won't show a conflict.
- **The chess set may stay open when the visitor leaves the ship.** The bodies of `leaveShip` and `finishShip` have moved from `space-view.ts` to
  `public/space/ship-transition.ts`, and what is left calls them. Taking this branch's side in `space-view.ts` drops chess's `closeChess()` calls, so
  put them in the moved functions.
- **`this.drawShip` is gone.** It is the function `drawShip(view, frame)` in `ship-transition.ts` now. Chess's `drawAboard` calls the old method.
- **Three files are near their line limits,** and both branches add to them: `space-view.ts` has 1,323 lines of 1,340, `ship/decks.ts` 738 of 740 and
  `app.ts` 487 of 500.
- **Two tests to add:** opening the chess box ends a journey still being made ready, and leaving the ship by a journey closes the chess set. A journey
  leaves her through `SpaceView.arriveAt`, which calls `finishShip`.
- **Look at `SpaceView.atLarge` too.** It says when the **Map** and **Bag** buttons and what lies near are offered, and knows a station aboard only by
  `controls.state.mode`. If the game leaves that at `walking`, they stay up over it.

### Not done yet

- **Nobody has explored for twenty minutes without having read this.** Whether people find an object unprompted, and know where it leads before
  they use it, isn't known. The owner is to arrange it.
- Nobody has tried it with a screen reader, or listened to the two sounds.
- It has run only in Chrome, on one Mac, with phones emulated: not in Safari or Firefox, nor on a real phone.
