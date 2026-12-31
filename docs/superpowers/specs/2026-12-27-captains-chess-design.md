# The captain's chess set

**Status: approved by the owner, 27 December 2026. Built, and on by default since 29 December 2026. What is still to be checked is under [As built](#as-built).** · [Implementation plan](../plans/2026-12-27-captains-chess.md)

A folding chess box lies on the window seat in the Celestial's great cabin. Open it and you are drawn inside, where the box has become an
island in a turquoise sea and the captain's carved pieces stand as tall as you. You play real chess against the unseen crew.

| Playing, with help from the swallow | A warning you have switched on |
| --- | --- |
| ![The board from the crow's nest, with a suggested bishop move drawn on it and the swallow's explanation beside it](2026-12-27-captains-chess-guide.jpg) | ![The swallow warns that a pawn is guarded twice](2026-12-27-captains-chess-warning.jpg) |

| Dived down beside a knight | On a phone |
| --- | --- |
| ![A carved seahorse knight at eye level, with the dark pieces and a distant ship beyond](2026-12-27-captains-chess-dive.jpg) | ![The board above the swallow's panel on a narrow screen](2026-12-27-captains-chess-phone.jpg) |

These are throwaway mockups. They fix the direction, the cast and the layout, not the code or the finish. The question at the foot of the
swallow's panel belonged to the mockup and is not part of the design.

In this document **the owner decided** marks what they chose. Everything else is a proposal they can change by reading this. Calls worth
checking are gathered in [Calls made for the owner](#calls-made-for-the-owner).

## Why

The owner wants "a visual engaging, enjoyable real chess play game, with learning opportunities for users that want that", and one that people
can "come back anytime and pick up where they left off". It should feel like another magical world inside a world that already has several.

The test of the idea: someone who has never played opens the box out of curiosity, finishes a game, and can say one thing they learned. A
regular player opens the same box, is never talked down to, and has to think.

## Goals, non-goals and anti-goals

**Goals**

- Complete, correct chess against the computer. The visitor is always light (the owner decided).
- A choice of skill level and of timed or untimed play for each game (the owner decided).
- A world worth visiting for its own sake: arrive among giant pieces, play from above, dive beside any piece.
- A guide that sees the current game, suggests moves and gives true reasons. It also teaches people who have never played (the owner decided).
- A look back after each game (the owner decided).
- The game waits for you, in this browser, for as long as you like.
- Mouse, touch and keyboard, on a laptop and on a phone.

**Non-goals for this release**

- Playing another person, playing dark, or watching the computer play itself.
- Moving a game between devices. The server stays read-only.
- Several games at once, a library of old games, importing or exporting games, or setting up positions.
- Opening lessons, puzzles or a course.
- Challenging very strong players. The engine is a separate part and could be replaced later.
- **Keep this view** inside the chess world. It still works in the cabin, where the box appears in the picture.
- Chess without the ship (`?ship=0`, `?interior=0`, `?space=0`, or no 3D).

**Anti-goals.** It has failed, even if it works, when it does any of these:

- breaks a rule of chess, or refuses a legal move;
- gives a reason that isn't true of the position on the board;
- speaks up when nobody asked. Choosing **I'm new to chess** or switching on warnings counts as asking;
- keeps a score, rating, streak or win count, or comments on how long you were away;
- makes the board hard to read for the sake of the view;
- loses someone's game;
- slows down the yard, the cabin or the ship for people who never open the box.

## Approaches considered

**How it is built. The owner chose the first.**

1. **One world, with our own engine. Chosen.** Chess is another place in the same 3D view, entered from the ship without a break. The ship
   pauses, so one scene is drawn at a time. A small engine of our own runs in the background. It costs the most to prove correct, and its
   strength is an estimate until measured.
2. **A separate 3D layer over the ship, with our own engine.** Easier to build and test alone. The arrival becomes a fade, and phones hold two
   3D contexts at once.
3. **One world, with Stockfish.** Far stronger. It needs a WebAssembly download, `'wasm-unsafe-eval'` added to the site's security policy, and
   GPL obligations that this MIT project does not have. It returns moves and scores, not reasons, so the guide's explanations would still be ours
   to write.

**Where the player stands. The owner chose above, with dives.** Standing on the board all game hides pieces behind each other. Playing at a table
in the cabin is clearest, but you never enter another world.

**The look. The owner chose the Captain's Carvings** over a lantern-lit fleet of ships and a sunken court of sea creatures. It is the closest to
a real chess set and the easiest to read from above.

## A visit

1. **Find the box.** It lies on a small level tray in the middle of the window seat, between the blanket and the pillows. Within reach, **Open the
   chess set** joins the ship's other actions. It works by button, tap and keyboard like them. **Sit at the windows** keeps working.
2. **Fall in.** The lid opens flat. The pieces rise from their velvet and grow while you shrink, until you stand at deck level among them. Then
   you rise to the crow's nest. The whole arrival takes about four seconds. Any tap or key skips it. With reduced motion it is one short cross-fade.
3. **Begin or carry on.** With no game waiting, choose an opponent, a clock and whether the swallow should watch over you, then **Begin**. Newcomers
   can choose **I'm new to chess** instead (see [A gentle start](#a-gentle-start)). With a game waiting, the pieces stand where they were and the
   choice is **Carry on** or **New game**. After a finished game, the final position is still there, with the same choices as when it ended.
4. **Play.** See below.
5. **Leave.** **Fold the box**, or Escape once nothing else is open, reverses the arrival. You stand where you stood in the great cabin.
6. **Come back.** While a game waits, the box in the cabin rests slightly ajar with a light pawn's head showing. Otherwise it is shut.

A reload inside the chess world returns the visitor to the great cabin with the box ajar. The walking pose is never changed by playing.

## The world inside the box

**The island.** The opened box floats in open sea, hinged across the middle between ranks 4 and 5. The squares are inlaid on the inside of the
two leaves, in honey wood and sea-green. Velvet slots for the pieces run down both long edges, outside the board. This makes the box a little wider
than in the mockups. Brass hinges, corner stars, and carved letters and numbers complete it. Hills and one or two passing ships sit far off.

**The pieces.** Yours are honey wood and brass. The dark ones are indigo and copper.

| Piece | Carved as |
| --- | --- |
| King | An admiral's column with a ship's-wheel collar and an anchor on top |
| Queen | A column with a coronet and an eight-pointed compass rose |
| Bishop | A furled sail with a slanting brass band and a pennant |
| Knight | A seahorse |
| Rook | A striped lighthouse with a lit lamp |
| Pawn | A mooring bollard wound with rope |

Colour is never the only difference between the sides. The rope, bands and lamps differ too, and the light and dark tones stay far apart in every
light.

**Reading the board comes first.** In the mockup's default view, a knight on c6 almost disappears behind a bishop on c5. The finished view must not
do that. Every piece stays identifiable, by its head at least, from the default crow's nest in a full opening position and in crowded middle games.
Tune heights, widths and the camera's angle to get there. The visitor can also tilt the view until they look straight down.

**Light and weather.** The sun, moon, stars and cloud follow the same shared clock as the cottage. A day there lasts about two real hours, so a
long game can run from sunset into starlight. After dark, lanterns light along the rim and the lighthouses glow. Wind raises the swell. Rain softens
the light and leaves rings on the water, but no streaks cross the board. The board never becomes too dark to read. Private light studies apply here too.

**Diving.** **Dive**, then a piece, or a double tap on any piece, brings the eye down beside it. Drag to look around. A move made by the computer
meanwhile is seen from there. Diving is for looking: **Rise** or Escape returns to the crow's nest to play. Pieces that would fill the lens are hidden.

## Playing

**Moving.** Tap one of your pieces and its legal squares light up, with captures marked differently. Tap a square to move, or drag the piece.
Dragging from anywhere else turns the view. Pinch or wheel zooms. By keyboard, the arrows move a marker between squares, Enter picks up and puts down,
and Escape lets go.

**What you see.** Pieces glide. Seahorses leap. The last move stays marked. A king in check has a glowing square and the word **Check**. A pawn
that reaches the far side offers the four pieces it can become.

**Captures** have no violence. The piece is lifted away and laid in its velvet slot, so the slots show what each side has lost.

**The moves so far** can be opened as a list, in words ("Knight to f3") with the standard notation beside them.

**The rules are complete**, including castling, en passant, promotion and every kind of ending. A third repetition, fifty moves each without a capture
or pawn move, and too few pieces to win all end the game as draws. The reason is explained in a sentence.

**Resigning** is **Lower your anchor**, and asks once. There are no draw offers.

### The opponents

Skill levels are members of the unseen crew. Nobody appears. The dark pieces simply move.

| Opponent | Label | How they play |
| --- | --- | --- |
| The ship's boy | New to chess | Knows the moves, misses a lot, leaves pieces unguarded |
| The cook | Casual | Cheerful, grabs whatever is offered |
| The carpenter | Improving | Solid, punishes simple mistakes |
| The naturalist | Experienced | Patient, sees several moves ahead |
| The captain | Strongest | The engine's best |

- Weaker opponents make **believable** mistakes: overlooking a threat, looking too few moves ahead, or preferring a capture. They don't play a random
  legal move.
- **How strong.** A first-time player should sometimes beat the ship's boy. The captain should trouble a solid club player: aim for a rating of about
  1800, and treat less than about 1600 as too weak. The others are spread evenly between.
- An opponent is equally strong on a phone and a laptop. Set limits by the amount searched, not by time.
- Replies arrive in roughly one to four seconds. An instant reply feels careless, so a quick one waits a moment.
- If these conflict on the slowest supported phone, the captain may take up to about eight seconds there. After that, lower the captain's strength
  everywhere. Equal strength across devices is the last thing to give up. The slowest phone is the jigsaws' emulated one, at a quarter of the reference
  laptop's speed.
- The opponent is fixed once a game begins.
- The first new game suggests the ship's boy, untimed, with warnings off. Later ones suggest the last choices.

#### How they choose, and how strong they are

Measured on 30 December 2026. The settings are in `shared/chess/opponents.ts`.

Each looks a fixed distance, compares its six best moves, and picks one that seems nearly as good as the best. The captain does so only for the
first eight half-moves, so his openings vary, and then always plays his best. A capture seems worth a little more than it is to the lower three.
Now and then a weaker opponent only glances: it judges each move by how things stand straight after it, without the reply, and some moves escape its
notice. That is how it takes a guarded pawn, leaves a piece hanging or misses a free queen. Anyone who sees a forced mate plays the quickest.

| Opponent | Looks | Glances | Extra for a capture | Settles for within | Takes from the one below | Rating |
| --- | --- | --- | --- | --- | --- | --- |
| The ship's boy | 1 move deep | 30% | 0.4 pawns | 0.6 pawns | | about 550, from the ladder |
| The cook | 2 deep | 10% | 0.4 | 0.4 | 97.3% ±1.5 | about 1150, from the ladder |
| The carpenter | 3 deep | 5% | 0.1 | 0.3 | 81.1% ±3.7 | about 1400, from the ladder |
| The naturalist | 4,000 positions | 0.5% | none | 0.1 | 85.8% ±3.2 | about 1700 |
| The captain | 4,000 positions | never | none | 0.1, in the opening | 84.1% ±3.2 | about 1900 |

The naturalist looks at as many positions as the captain but shares them among six moves all game, so sees less far. "Deep" counts one side's move
as one, and every line is followed on until no capture is pending. The ladder was 400 games a pair. Margins are 95%.

**The spread is not even.** The aim was equal steps, at about 800, 1050, 1300, 1550 and 1800. The boy comes out easier than that, and the step from
him to the cook is about twice the others. This is accepted because it suits a newcomer. The owner's trial will judge it.

**Against Stockfish 19**, run as a separate program with `UCI_LimitStrength`, 200 games a level:

| | 1400 | 1600 | 1800 | 2000 |
| --- | --- | --- | --- | --- |
| The captain | | 73.8% ±6.0 | 58.0% ±6.6 | 44.0% ±6.7 |
| The naturalist | 87.5% ±4.5 | 57.8% ±6.7 | | |

What these ratings are worth:

- Stockfish's scale was set by games between programs at a longer time control. It isn't a club player's rating, and nobody has yet measured the crew
  against people.
- Pooled over its levels, the captain is 1873 ±32 and the naturalist 1683 ±37. Those margins cover chance only. Taken one level at a time, the
  captain comes out at about 1780, 1855 and 1960, so the scale doesn't quite fit him, and "about 1900" is as much as can be said.
- All of these games were played again after the review of the pull request, which put two faults of the search right: it priced a pawn taken in passing
  at nothing, and one move deep it didn't see a stalemate. Before that the captain had 1913 ±33 and the naturalist 1715 ±39, and the
  differences are within the margins.
- Stockfish had one thread, 16 MB and 50,000 positions a move, about 0.1 s on this M1. A fixed count makes the result independent of what else the
  machine is doing. With 200,000 it held the captain to 55.0% ±9.6 at 1800 in 100 games, which is no clear difference.
- Stockfish can't be set below 1320. The lower three are worked out by adding up the ladder's gaps, which tends to exaggerate them. The carpenter took
  70% ±14 from 1320 in a short direct trial, or 1467 ±117.
- A game stopped early when both sides' scores had agreed on a win of over 9 pawns for 4 moves each, or on a level game for 10 moves each after move
  60. Full-strength Stockfish agreed with all 414 stops in the captain's games.

**The captain was made weaker to meet the aim of about 1800.** He began at 1,200,000 positions a move, won all 12 games at 1800 and all 12 at 2200,
and took up to 7.2 s on the slowed browser. Short trials put 120,000 positions at about 2500, 30,000 at 2350 and 9,600 at 2150. His `nodes` alone
sets this, so he can be made stronger at any time, at the cost of a wider step above the naturalist.

**Reply time** in Chrome slowed four times, over 119 middle-game positions: the captain's median is 0.02 s and his 95th percentile 0.03 s. Everyone
else's 95th percentile is 0.02 s or less. The pause before a reply is therefore entirely the game's to choose.

To repeat the matches, see `node scripts/chess-match.ts --help`. Its `--seconds` times replies in Node only. The browser timing and the check of
stopped games against full-strength Stockfish were one-off scripts, and aren't kept.

### Time

- **Untimed is the default.** Timed games give each side 10, 15 or 30 minutes, with nothing added per move.
- The clock is a pair of sandglasses on the rim with the figures beside them. The computer has one too.
- Running out loses the game, unless the other side has too few pieces ever to win. Then it is a draw.
- The clock stops when the box is folded, the page is hidden or closed, or one of the page's own panels is open, such as About or Field notes. It
  keeps running for everything that belongs to the game: diving, asking the swallow, reading a warning, choosing a promotion, or being asked whether
  to resign.
- The moment spent checking a move for a warning isn't charged to you.
- Untimed games show no clock at all, and never mention time.

**Taking back.** In an untimed game, **Take back** undoes your last move and the reply, as many times as you like. A timed game has no take-backs.
A warning from the swallow comes before the move counts, so it works in both.

**Take back** is also offered after an untimed game ends on the board, in checkmate or a draw, and reopens the game. Resigning is final.

## The swallow

The guide is a small carved swallow, the ship's own emblem, which also decorates her figurehead and forward stair. It perches on the rim. When asked,
it flies to the piece it is talking about.

**It gives a little at a time** (the owner has seen this in the mockup):

1. **A nudge.** The idea, without naming the move: "Your knight on b1 and bishop on c1 haven't moved yet."
2. **Where to look.** The piece, and the squares it can reach.
3. **The move, and why.** Drawn on the board, with one plain reason and one thing to keep in mind about the likely reply.

You can stop after any step, and play the move from the last one with **Play it**.

### A gentle start

The owner decided that newcomers are offered help without having to know to ask. The setup screen always has one extra choice, **I'm new to chess**.
It picks the ship's boy, no clock and warnings on, and begins. Before the first move the swallow explains the aim in three or four short steps: trap the
other king, you move first, tap a piece to see where it can go, and ask me about anything. Each step can be skipped, singly or all at once.

After that it is an ordinary game. Its opponent, clock and warnings are suggested next time, like any other choices, and nothing else about the visitor is
remembered. For everyone who doesn't choose it, the swallow stays silent until asked.

### Asking it things

**It answers questions**, for newcomers and anyone else:

- **What does this piece do?** For any piece, either side.
- **Why can't I go there?** Offered after an illegal attempt. It gives the actual cause: blocked, not how that piece moves, your king would be in
  check, or which condition for castling is missing.
- **What is Black up to?** The most serious threat now, or that there isn't one.
- **What does that mean?** For check, checkmate, stalemate, castling, en passant, promotion and pins, when they come up in the game.

### Optional warnings

The owner decided these. They are off unless switched on, when starting a game or later from the swallow's panel. When on, the swallow speaks
before a serious mistake counts: one that loses about a minor piece or more, or allows a forced mate it can see. It shows what is wrong and offers
**Take it back** or **Play it anyway**. It warns once per move, never about small inaccuracies, and not when the game is already lost beyond that. If
the check isn't finished within about a second, the move goes ahead.

### Only what is true

Every sentence comes from facts checked on the board and in the line the engine calculated. The builder writes a set of
reasons, each a test paired with a sentence: wins a piece, saves an attacked piece, stops a threat, checkmate in so many moves, fork, pin, skewer,
discovered attack, brings a piece into play, castles to safety, claims the centre, takes an open file, helps a pawn through, trades when ahead. When none
fits, it says so: "This is the move I'd choose, but I can't give you a simple reason", and offers to show the next few moves. It never uses a
language model or the network.

It speaks in short sentences, without jargon it hasn't explained, praise or blame.

## The end of a game

The losing king lowers his anchor. In a draw both kings do. A sentence says what happened, such as "Checkmate. The rook and queen cover every square."

Then two choices, **Look back** and **Set up again**, beside **Fold the box**, and **Take back** where it applies.

**Look back** (the owner decided). The swallow finds up to three turning points. For each one the board returns to that position, and it shows what was
played, what it led to and what would have been better, with the same rules about true reasons. A turning point can be a missed chance as well as a
mistake. Step forwards and backwards between them, or leave at any time. If nothing went badly wrong it says that plainly and shows no invented
fault. The search runs in the background, with a quiet line while it works.

The finished game stays available for its look back until a new one begins. Resigned and timed-out games have one too. A game that ended before
the visitor made three moves doesn't.

## Coming back

One game is kept, in this browser's local storage under its own key, following the `a-view:` naming and the jigsaws' habits.

- **Saved:** a version, a revision number, the opponent, clock setting, warnings, every move, both clocks, the result, and what the opponent needs in
  order to carry on consistently. The position is always rebuilt by replaying the moves, never trusted on its own. Expect a few kilobytes.
- **When:** after every move and take-back, and when the page is hidden or closed.
- **Reading back:** every move is checked for legality. An unreadable record is set aside under a second key, never deleted. One from a later
  version is left alone and chess stays shut.
- **While the computer was thinking:** it starts thinking again when you return.
- **Two tabs:** a tab never overwrites a newer revision. It adopts the newer game.
- **No storage:** the game works for this visit, and one quiet line says this browser isn't keeping it.
- **Starting afresh:** **New game** over an unfinished one asks once, "Put this game away for good?"
- **Forget visit memory** doesn't touch the game. The panel's text should say so.

Nothing is sent to the server, added to Field notes or shown to anyone else.

## How it fits the code

Names are suggestions. The boundaries matter more.

| Part | Responsibility |
| --- | --- |
| `shared/chess/` rules | Positions, legal moves, endings, notation, the saved record. Pure, no browser |
| `shared/chess/` engine | Search, evaluation, the five opponents. Pure and repeatable from a seed |
| `shared/chess/` guide | Facts about a position, the reasons, warnings and turning points. Pure, returns data and text |
| `public/space/chess/` | Loaded only when the box is opened: the scene, pieces, camera, input, panels, saving and the worker |
| `ship/` | The box in the cabin, its action and pick target |
| `SpaceView` | Entering, drawing and leaving, beside `drawShip` |
| `app.ts`, `index.html`, `style.css` | Buttons, focus and Escape |
| `scene-description.ts`, `sound.ts` | New text and cues |

Facts to respect, checked in the code:

- **Place.** The visitor's saved place stays `ship`, with the pose they stood in. Chess is a visit from there, like the jigsaw table, and is not a new
  version of the place record.
- **The box.** The clear stretch of cushion runs from about `p` −0.70 to 0.60, and `s` 0.16 to 0.84. The seated view's eye is at `p` 0.44, so set the box
  a little to starboard, around `p` −0.25. The cushion is domed, which is why it needs the tray. Its pick target must come before `seat`, which covers the
  whole bench. Build it as its own moving object. It must not require new deck archives.
- **The ship while playing.** It is not drawn, but stays ready so that leaving is immediate. The private watch and ship controls hold still.
- **The cut.** Match the opened board in the cabin with the same board in the chess world, as boarding does with the red knot.
- **Lights.** The rule against scene lights is for the cabin's painted-in light. The chess world is outdoors and separate, and may use a sun and one
  shadow map on the full tier. Lighter tiers use painted contact shadows.
- **The security policy** allows only the site's own scripts and has no WebAssembly. A module worker already works on the ship.
- **`captureKind`** returns null from opening the box until standing again.
- **Pause** holds the scenery, not the game or its clock. **Reduced motion** replaces glides, leaps, flights and camera moves with short fades or cuts.
- **Art.** Shapes and textures are made in code from fixed seeds, in the ship's painted style. No new paintings are needed from the owner.
- **Sound** is synthesised and silent unless sound is on: a wooden knock for a move, a softer one for a capture laid in velvet, a chirp from the swallow,
  the watch bell at the end, and trickling sand in the last minute of a timed game.

`?chess=0` turns the feature off: no box and no requests. Older `?chess=1` links still work.

**When things fail**

| Failure | What the visitor sees |
| --- | --- |
| The chess code or scene won't load | They stay in the cabin. "The chess set won't open just now." They can try again |
| The engine stops | It restarts once without comment. If it stops again, the game is saved, the visitor returns to the cabin and a line says why |
| No background workers | The box stays shut with the same message |
| The swallow's search fails | It says it can't see clearly just now. Play goes on |
| A texture is missing | Plain painted colours. The sides must still be easy to tell apart |
| The 3D view is lost | The game is already saved. The painting appears as it does today |

**Accessibility.** The board is one focusable area with a spoken label. Each square announces its piece ("light knight, f3"), and moves, checks, captures
and results are announced. The move list and the swallow's text are ordinary readable text. Warnings take focus and give it back. A whole game can be
played by keyboard and screen reader without seeing the board. The description claims only what is drawn.

## Budgets

Targets to measure and record, not measurements.

- Nothing is requested in the yard, cabin or ship until the box is opened. The box itself adds at most two draw calls to the great cabin.
- From pressing the button to the first moving frame inside: under 1.5 seconds on the reference laptop.
- Everything downloaded for chess: under 1 MB.
- From the crow's nest with all 32 pieces: at most 80 draw calls and 200,000 triangles.
- Frame times no worse than the ship's own on the same device and tier. (On full, up to 2.1 ms has since been [accepted](#as-built).)
- The page never stalls for more than 50 ms while the engine thinks.
- A nudge within one second on the laptop and two on an emulated phone. A look back within 10 and 20 seconds.
- Opening and folding the box ten times leaves no growth in GPU memory.

## Proof that it works

**The rules.** Count every position reachable to a fixed depth from the standard test positions and match the published totals. Add named cases for each
ending, castling condition and en passant.

**The engine.** It never returns an illegal move. It finds known mates and wins of material. The same seed gives the same game. Each opponent
wins at least three quarters of the points against the one below it over 100 games. Measure the captain and the ship's boy against an established engine
set to known levels, run by the developer and never shipped. Compare them with the targets under [The opponents](#the-opponents) and record the results
here, whatever they are.

**The swallow.** Run it over several hundred varied positions and check every sentence against an independent test of the fact it claims. This is the most
important test in the feature. Pin examples of each reason, each warning, positions where it must stay silent, and games with no turning point.

**Saving.** Round trips, damaged records, later versions, two tabs, blocked storage, and leaving in the middle of the computer's turn. Keep a set of version 1 records
that later code must still read.

**In a browser**, a new `scripts/check-chess-browser.ts` with captures under `docs/chess-validation/`:

- open, play to checkmate, look back, fold and return, by mouse, touch and keyboard;
- reload mid-game and find every piece, clock and lost piece as it was;
- the gentle start, taken, skipped and ignored;
- hints, questions, an illegal attempt, a warning taken and a warning refused;
- promotion, castling, running out of time, take-back and resignation;
- the crowded test positions by day, dusk, night and rain, on a laptop and on portrait and landscape phones;
- every failure above, `?chess=0`, reduced motion and the budgets.

**With people.** Someone who has never played, and someone who plays regularly, each finish a game on a phone or laptop. No check can say whether it is
enjoyable, or whether the opponents' mistakes are believable.

Update `README.md`, `ARTWORK.md` and `CLAUDE.md`, and add an **As built** section here.

## Order of work

1. **Rules and engine**, with tests and the match between opponents. If the captain falls short of about 1600 or the opponents don't separate, stop
   and tell the owner before building on it.
2. **The board and pieces**, playable from the crow's nest, with diving. Settle readability here with the crowded positions. **The owner tries it.**
3. **A whole game:** setting up, opponents, clocks, take-back, endings and saving.
4. **The box in the cabin**, the fall in and the way back.
5. **The swallow:** hints, questions and the gentle start. **The owner tries it.**
6. **Warnings and the look back.**
7. **Light, weather, sound, keyboard and spoken descriptions.** Keyboard play itself comes with step 2.
8. **Failures, budgets, browser checks and documentation**, then on by default.

Each step can be its own pull request, hidden behind `?chess=1`.

## Calls made for the owner

These weren't discussed, or were proposed without a reply. Say so if any is wrong.

- No score, rating or record of past results.
- The guide is a swallow, and the opponents are the crew.
- The gentle start's contents: the ship's boy, no clock, warnings on and a short introduction.
- One game at a time. Starting a new one gives up the old one, after asking.
- Clocks of 10, 15 and 30 minutes with nothing added per move.
- Take-backs are unlimited in untimed games, even after checkmate, and absent from timed ones.
- Your clock keeps running while you ask the swallow or read a warning.
- The captain aims for about 1800, a good club player. Equal strength on every device matters more than reaching it.
- Repetition and fifty-move draws happen by themselves.
- The box sits on the window seat, because the desk is full.
- **Keep this view** doesn't work inside the chess world in this release.

## Left to the builder

The engine's design and how each opponent's mistakes are made. Exact shapes, sizes, camera angles, easing and colours within the cast above. The wording
of the swallow's sentences. The saved record's shape. The threshold for a warning and for a turning point, tuned by trying games. Panel layout, following
the mockups. How textures are made, and which are shared with the ship. Change the behaviour described above only with the owner's agreement.

## As built

The owner tried the board and the swallow on 27 and 28 December 2026, and had the set turned on for everyone on the 29th.

**Not done yet.** The trial with [two people](#proof-that-it-works), a real phone, Safari and Firefox, a real screen reader, and the sounds by ear. The browser suite has had a complete run, with 112 of its 113 checks passed. It has been reviewed once, and what the review found was put right afterwards. [What was checked](../../chess-validation/README.md) keeps the list.

**Where it differs from the text above**

- *The box is asked for on boarding*, with two small files, since it can't be drawn otherwise. Nothing of the game is requested until it is opened.
- *The look back* says "I'd have played:" where the design has what would have been better, and "I didn't see anything go badly wrong." where it says so plainly. No search of this size can prove either.
- *A warning* needs a loss that is proved on the board. Many costly moves therefore pass without a word. Ask the swallow for more.
- *The opponents' steps are uneven*, as told under [how strong they are](#how-they-choose-and-how-strong-they-are).
- *Chess opens from standing only.* A visitor seated at the windows stands up first.
- *The gentle start* begins again at its first step after a reload.
- *A broken shader* for the pieces or the marks keeps the box shut with the ordinary message. Smaller parts are left out, and the sea and sky turn plain.
- *Two workers* come with the opening, so that a game goes on without a connection. One that doesn't answer is given up after 30 seconds awake, and a question after 60.

**Measured** in the browser suite's last complete run, on an M1 in Chrome, a processor slowed four times standing in for a phone:

| | Limit | Measured |
| --- | --- | --- |
| Button to first moving frame | 1.5 s | 0.7 s, or 1.0 to 1.23 s with shaders the browser has never seen |
| Download on opening | 1 MB | 943,911 bytes |
| The board with 32 pieces, both anchors down | 80 draws, 200,000 triangles | under 60 draws, 198,990 triangles by the test's count |
| A picture of the board on full | 2.1 ms, first the ship's own 1.62 | 1.88 ms. Under the ship's on the lighter tiers, where that is still the limit |
| A hint, a threat, a warning | 1 s, 2 s slowed | at most 0.8 s and 1.6 s |
| Longest gap between frames while the engine thinks | 50 ms | 21 ms |
| A look back at 40 moves | 10 s, 20 s slowed | 3.6 s and 15.2 s in the middle, 6.7 s and **27.5 s** at the longest known |
| Longest gap between frames while it opens | | 45 ms, or with shaders the browser has never seen 87 ms on the very first opening and 56 ms on one other. An earlier run had 125 |

**Slower than the ship on full.** There the board takes about a quarter of a millisecond longer to draw than the ship, mostly for its sea. A frame has 33 ms.
What could be saved without a change to the picture has been: the sky is drawn last, and a cloud is looked up once and not twice. It made no
difference that could be measured here. Leaving out the fine ripples altogether would save about 0.06 ms, and leaving the clouds out of the water
about 0.07, so neither would bring it under the ship's. On 30 December 2026 the owner accepted the difference and kept the sea as it is. The full tier now
has a limit of its own, 2.1 ms on the M1 that everything here was measured on, and check 109 holds it to that.

**Known limits.** If a file of the set hangs, the box can't be opened again until that request ends or the page is reloaded. Folded without a connection, it stays shut until there is one. Light pieces on light squares are about 1.3 to 1.7 to 1 in lightness, and 1.12 for the worst pawn at dusk. They are told apart by shape and shadow.
