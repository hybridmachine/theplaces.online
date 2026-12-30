# The captain's chess set: how it was checked

The [design](../superpowers/specs/2026-12-27-captains-chess-design.md) says what it should be. This page says what a script has tried, what was measured, what the pictures show and what nobody has done yet.

## Still to be done by a person

**None of these has happened.** They wait for the owner.

| | State |
| --- | --- |
| A whole game on a real phone and on a laptop | NOT DONE |
| A game with a screen reader | NOT DONE |
| Listening to the sounds | NOT DONE |
| Safari, Firefox and any real phone | NOT DONE |
| A game each by a newcomer and a regular player | NOT DONE |

What to notice in a game: whether a tap ever took the wrong piece, whether light pieces on light squares can be made out in the evening, whether the swallow's advice was understood, and whether anything hurried you.

## What a script has checked

`scripts/check-chess-browser.ts` drives a real page with real pointer, touch and key events. It looks at what is written, drawn, said, heard and kept. It has 112 numbered checks.

```sh
npm run build
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
CHESS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-chess-browser.ts            # everything, about twenty-five minutes, with the budgets last and alone
CHESS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-chess-browser.ts --saving   # one group or more
```

`SKY_PREVIEW_URL` names another server, `BROWSER_EXECUTABLE` another browser, and `SKY_GPU=metal` has a Mac draw with its graphics card. `CHESS_ONLY=hints,warnings` runs only the parts of a group with these names.

The last complete run was on 30 December 2026, in Chrome 159 on an M1. **111 checks passed and one failed**: the board takes longer to draw than the ship on **full** (109, [below](#measured)). It took 23 minutes.

| Group | Checks | Seconds |
| --- | --- | --- |
| Whole games by mouse, touch and keyboard, castling, promotion, draws, time, take back | 1–28 | 118 |
| Reloading, clocks, two tabs, damaged and later records, blocked storage | 29–42 | 77 |
| The gentle start, hints, questions, warnings and the look back | 43–58 | 75 |
| The page around it: Escape, quick presses, journeys, panels, switches, words, sounds, sandglasses, anchors | 59–79 | 219 |
| Everything that can fail, and playing without a connection | 80–90 | 100 |
| What is requested, and when | 91–94 | 30 |
| Eleven sizes of window: what can be reached, and what covers what | 95–98 | 153 |
| The way in and out, and reduced motion | 99–102 | 18 |
| Pictures, and telling the pieces apart | 103–104 | 76 |
| Budgets, alone | 105–112 | 515 |

The script writes `browser-results.json` with every outcome and number, and exits with an error if anything fails. The [one kept here](browser-results.json) is from the last complete run.

To see that the groups can fail, each was run against a copy of the site with a fault put in:

| Fault put in | Group | Caught by |
| --- | --- | --- |
| Take back undoes only the visitor's own move | games | 21, and the part with the endings stopped |
| The clock runs on while a panel of the page is open | saving | 33 |
| The swallow warns without being asked to | swallow | 46 |
| A second quick press isn't ignored, and a journey can begin with the box open | page | 60, 65 |
| Lanterns are said to burn by day | page | 75 |
| No reason is given when the engine stops twice | failures | 84 |
| The game's code is fetched on boarding | requests | 91 |
| The row of buttons no longer stays at the foot of the card | layouts | 96 |
| Reduced motion isn't passed on to the board | motion | 101 |
| The dark pieces are painted in a light colour | captures | 103 |
| Six at once: a second's delay on opening, the board drawn four times, the box drawn twice, the page held for 90 ms at each question, slow answers, an engine not thrown away | budgets | 105–109, and the parts with the answers and the look back stopped. The engine was missed, since the game throws it away as well |
| The board's scenery isn't thrown away on leaving | budgets | 110 |

Four others went through at first. One showed that 46 was too weak, so it now also gives a knight away. The other three hardly change what a visitor gets: after castling the rook is in its place at once instead of gliding there (a unit test holds that), the clock of a hidden page stops even without being told to, since no frames are drawn, and a paused sea trembles by a thirtieth of a second. They were replaced by plainer ones.

Two groups also found faults in the chess set itself, since put right: boarding the ship waited without end if the file of the folded box never came (88), and **Begin** was out of sight on tablets and short phones, and some buttons lay over each other on the narrowest (95, 96).

## Measured

The load of the machine beside the budgets was 2.9 to 3.9, with other programs of its owner running, so it wasn't quiet.

| | Limit | Measured |
| --- | --- | --- |
| Requests before the box is opened | the box itself | two small files, on boarding |
| Download on opening | 1 MB | 943,570 bytes in 76 requests. Nothing more while playing |
| Button to first moving frame, laptop on full | 1.5 s | 0.70 to 0.73 s, or 1.0 to 1.23 s with shaders never seen |
| The same on a phone's size, light | | 0.67 s, or 0.91 to 0.97 s |
| Longest gap between frames while it opens | | 45 ms, or 87 ms once, on the very first opening |
| The board with 32 pieces, glasses, swallow, arrow and one anchor | 80 draws, 200,000 triangles | 48 and 193,964 on full, 32 and 100,456 on light and plain |
| The folded box in the cabin | 2 draws | 2, with 2,036 triangles. None when it is out of sight |
| Longest gap between frames while the engine thinks | 50 ms | 21 ms |
| **A picture of the board, on full** | the ship's, 1.63 ms | **1.96 ms, over the limit**. Beside a piece 1.57 |
| The same on light, plain and a phone's size | 1.81, 1.82, 1.44 ms | 1.38, 1.37, 1.17 ms |
| Left on the graphics card after nine more visits | nothing | nothing. The page's memory grew by 1.4 MB in all |
| A hint, a threat, a warning | 1 s, 2 s slowed four times | 0.43, 0.43, 0.80 s, or 1.54, 1.55, 1.29 s |
| A look back at a middling game of 40 moves | 10 s, 20 s slowed | 3.6 s, or 15.1 s |
| The longest look back known | | 6.7 s, or **27.5 s** |

**The board on full** misses its budget by about a third of a millisecond, in every run that measured it this way. The processor's part is no more than the ship's. Most of the rest is the sea, with its fine waves and mirrored clouds: with a flat sea the board costs the same as the ship. Both are far below the 33 ms that a frame has. An earlier measurement drew one picture at a time and passed in one run and failed in another, because the card slows down between pictures to save power.

Slowing a processor doesn't slow the graphics card, so a real phone may do worse. A page has no way to slow a worker either, so its answers were held back until four times as long had gone by.

**Known and accepted:**

- The look back on the longest games takes up to about 30 seconds on a slowed phone. It shows that it is working and can be given up.
- The first opening with shaders that the browser has never seen may stand still once or twice for more than 50 ms, on full.
- If a file of the chess set hangs, the box can't be opened again until that request ends.
- Folded without a connection, the box may not open again until there is one.

## Telling the pieces apart

[This sheet](readable.jpg) has the same crowded position in four lights, as it is and with each kind of colour blindness, on a small upright phone.

- **Light from dark pieces is easy everywhere.** Their bodies are at least 3.1 to 1 apart, and mostly 3.5 to 6.7.
- **Dark on light and light on dark squares are easy**: 3.8 to 5.0 and 2.6 to 3.0 across the outline.
- **Light pieces on light squares are the hardest**: 1.3 to 1.4 at dusk and night, 1.5 to 1.6 by day and in rain. The pawns are worst, as they have no colour of their own. The shadow round the foot is what gives them away.
- **Dark pieces on dark squares come next**: 1.5 to 1.6 by day, 1.7 to 1.9 otherwise.
- Colour blindness hardly changes these, because the sides differ in lightness and not only in colour. Without red or green the red frame turns olive.

## Pictures

| | |
| --- | --- |
| ![The folded box on the window seat](laptop-day-box.jpg) | The box as it is found, ajar while a game waits |
| ![A warning before a knight is lost](laptop-day-warning.jpg) | The swallow speaks up before a knight is given for a pawn |
| ![Among the pieces by day](laptop-day-dive.jpg) | Gone down beside a pawn |
| ![The board at night](laptop-night-board.jpg) | Night, with the lanterns lit |
| ![An upright phone at dusk](portrait-dusk-board.jpg) | An upright phone, in a timed game at dusk |
| ![A phone on its side in rain](landscape-rain-board.jpg) | A phone on its side, in rain |

What isn't good in them:

- A piece in front hides much of one standing close behind, as on the c-file of the test position. Every head can still be seen, and tilting the view helps.
- On the way in, the squares change from the cabin's pale blue and yellow to the island's dark green and wood from one picture to the next.
- On an upright phone the squares are 32 px wide near and 26 far. The sea takes a third of the window.
- Beside a piece, the card covers what stands on the right.
