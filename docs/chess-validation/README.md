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

`scripts/check-chess-browser.ts` drives a real page with real pointer, touch and key events. It looks at what is written, drawn, said, heard and kept. It has 114 numbered checks. 113 is asked last in every run, whatever is chosen: nobody's page may have had an error or a warning of its own. What a planted failure causes is allowed by name, in the part that plants it.

```sh
npm run build
A_VIEW_DB="$(mktemp -d)/world.sqlite" PORT=4190 npm start
CHESS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-chess-browser.ts            # everything, about twenty-five minutes, with the budgets last and alone
CHESS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-chess-browser.ts --saving   # one group or more
```

`SKY_PREVIEW_URL` names another server, `BROWSER_EXECUTABLE` another browser, and `SKY_GPU=metal` has a Mac draw with its graphics card. `CHESS_ONLY=hints,warnings` runs only the parts of a group with these names, and a name that no chosen part has is refused before anything is written.

The last complete run was on 30 December 2026, in Chrome 159 on an M1. **112 checks passed and one failed**: the board takes longer to draw than the ship on **full** (109, [below](#measured)). It took 24 minutes. 114 was written after it and has been run by itself and with its group, so it isn't in the results kept here.

All of them were run again on the same day after the review of the pull request, which changed the sea, the sky, the search and what is kept. **113 passed and 109 failed again**, with 1.85 ms against the ship's 1.63. Its pictures looked right, from the board and from beside a piece. The figures and pictures here are still those of the run before.

The owner then accepted the board's time on full, and 109 now allows 2.1 ms there. The other tiers are still held to the ship's time. **109 has passed since**, run by itself: 1.88 ms on full, or 1.85 with nothing to carry aboard. The page itself hadn't changed.

| Group | Checks | Seconds |
| --- | --- | --- |
| Whole games by mouse, touch and keyboard, castling, promotion, draws, time, take back | 1–28 | 107 |
| Reloading, clocks, two tabs, damaged and later records, blocked storage, and a half-made puzzle kept beside the game | 29–42, 114 | 77 without 114 |
| The gentle start, hints, questions, warnings and the look back | 43–58 | 121 |
| The page around it: Escape, quick presses, journeys, panels, switches, words, sounds, sandglasses, anchors | 59–79 | 218 |
| Everything that can fail, and playing without a connection | 80–90 | 101 |
| What is requested, and when | 91–94 | 34 |
| Eleven sizes of window in sixteen states, four of them with a private light study on: what can be reached, and what covers what | 95–98 | 193 |
| The way in and out, and reduced motion | 99–102 | 18 |
| Pictures, and telling the pieces apart | 103–104 | 76 |
| Budgets, alone | 105–112 | 515 |
| Errors and warnings in any page | 113 | |

The script writes `browser-results.json` with every outcome and number, and exits with an error if anything fails. The [one kept here](browser-results.json) is from the last complete run.

To see that the groups can fail, each was run against a copy of the site with a fault put in:

| Fault put in | Group | Caught by |
| --- | --- | --- |
| Take back undoes only the visitor's own move | games | 21, and the part with the endings stopped |
| The clock runs on while a panel of the page is open | saving | 33 |
| Saving a game changes a kept puzzle, or saving a puzzle loses the game | saving | 114 |
| The swallow warns without being asked to | swallow | 46 |
| In the look back, the words and marks change but the board stays at the first turning point | swallow | 57 |
| **Previous** does nothing, or only one turning point is told | swallow | the part with the look back stopped, waiting for a button that never came |
| A second quick press isn't ignored, and a journey can begin with the box open | page | 60, 65 |
| Lanterns are said to burn by day | page | 75 |
| The number that tells how the lanterns burn has another name | page | 75 |
| The page's pause silences the sand while the clock runs on | page | 74 |
| The page throws an error once the box is open | page | 113 |
| No reason is given when the engine stops twice | failures | 84 |
| The game's code is fetched on boarding, or one file of the rules | requests | 91 |
| The moves are sent in the query of `/api/world`, in a body, or as part of a path | requests | 93, and 113 for the two that the server refuses |
| The row of buttons no longer stays at the foot of the card | layouts | 96 |
| **Return to live** lies over **Field notes** at 568x320, as it did until this check was made | layouts | 95 |
| Reduced motion isn't passed on to the board | motion | 101 |
| The dark pieces are painted in a light colour | captures | 103 |
| Six at once: a second's delay on opening, the board drawn four times, the box drawn twice, the page held for 90 ms at each question, slow answers, an engine not thrown away | budgets | 105–109 (109 then failed on full without any fault, but here light, plain and the phone went over too), and the parts with the answers and the look back stopped. The engine was missed, since the game throws it away as well |
| The board's scenery isn't thrown away on leaving | budgets | 110 |

Four others went through at first. One showed that 46 was too weak, so it now also gives a knight away. The other three hardly change what a visitor gets: after castling the rook is in its place at once instead of gliding there (a unit test holds that), the clock of a hidden page stops even without being told to, since no frames are drawn, and a paused sea trembles by a thirtieth of a second. They were replaced by plainer ones.

111 and 112 were not seen to fail by their own numbers, because slow answers stopped the parts they are in. This table is the only record of the faults. The copies weren't kept.

Two groups also found faults in the chess set itself, since put right: boarding the ship waited without end if the file of the folded box never came (88), and **Begin** was out of sight on tablets and short phones, and some buttons lay over each other on the narrowest (95, 96).

## Measured

All from the last complete run. The load of the machine, as an average over 1, 5 and 15 minutes, was 4.5, 3.7 and 3.9 when the budgets began, partly from the suite's own groups before them, and 2.3, 2.8 and 3.4 when they were over, which includes their own work. Other programs of its owner were running throughout, so it wasn't quiet.

| | Limit | Measured |
| --- | --- | --- |
| Requests before the box is opened | the box itself | two small files, on boarding |
| Download on opening | 1 MB | 943,911 bytes in 76 requests. Nothing more while playing |
| Button to first moving frame, laptop on full | 1.5 s | 0.70 s, or 0.99 to 1.23 s with shaders never seen |
| The same on a phone's size, light | | 0.67 to 0.68 s, or 0.91 to 0.97 s |
| Longest gap between frames while it opens | | 45 ms with shaders seen before. With shaders never seen 45 ms, but 87 ms on the very first opening and 56 ms on one other |
| The board with 32 pieces, glasses, swallow, arrow and one anchor | 80 draws, 200,000 triangles | 48 and 193,964 on full, 32 and 100,456 on light and plain |
| The folded box in the cabin | 2 draws | 2, with 2,036 triangles. None when it is out of sight |
| Longest gap between frames while the engine thinks | 50 ms | 21 ms |
| A picture of the board, on full | 2.1 ms, first the ship's own 1.62 | 1.88 ms, or 1.90 with nothing to carry aboard. Beside a piece 1.56 |
| The same on light, plain and a phone's size | 1.82, 1.81, 1.45 ms | 1.36, 1.34, 1.16 ms |
| Left on the graphics card after nine more visits | nothing | nothing. The page's memory grew by 1.5 MB in all |
| A hint, a threat, a warning | 1 s, 2 s slowed four times | 0.43, 0.43, 0.79 s, or 1.54, 1.54, 1.30 s |
| A look back at a middling game of 40 moves | 10 s, 20 s slowed | 3.6 s, or 15.2 s |
| The longest look back known | | 6.7 s, or **27.5 s** |

**The board on full** takes about a quarter of a millisecond longer than the ship, which was its first limit. The owner has accepted that, so it now has 2.1 ms, on this machine. The complete run before this one had 1.96 against 1.63. The processor's part is no more than the ship's. Most of the rest is the sea, with its fine waves and mirrored clouds: with a flat sea the board costs the same as the ship. Both are far below the 33 ms that a frame has. An earlier measurement drew one picture at a time and passed in one run and failed in another, because the card slows down between pictures to save power.

Slowing a processor doesn't slow the graphics card, so a real phone may do worse. A page has no way to slow a worker either, so its answers were held back until four times as long had gone by.

**Known and accepted:**

- The look back on the longest games takes up to about 30 seconds on a slowed phone. It shows that it is working and can be given up.
- The first opening with shaders that the browser has never seen may stand still once or twice for more than 50 ms, on full.
- If a file of the chess set hangs, the box can't be opened again until that request ends.
- Folded without a connection, the box may not open again until there is one.
- On short phones some buttons have to be scrolled to. At 320x568 these are most of the card's during a game. At 568x320 they are **Moves so far**, and **Never mind** under what to ask the swallow. The choices of clock and of the swallow's warnings also start below the edge. **Begin** never does.
- 97 asks for near squares of 30 px on an upright phone of 390x844. That is lower than the 40 first guessed, and is what the owner had seen and accepted. On smaller phones there is no limit: the near squares are 26 px at 320x568 and 22 at 568x320.
- The page's pause holds the scenery, but not the game or its clock. The sand is therefore still heard in the last minute (74).

## Telling the pieces apart

[This sheet](readable.jpg) has the same crowded position in four lights, as it is and with each kind of colour blindness, on an upright phone of 390x844. The figures are from there and from one of 320x568, all in that one position. They are ratios of lightness, where 1 means no difference. "Across the outline" is the middle piece of its kind.

- **Light from dark pieces is easy.** Their bodies are 3.2 to 6.7 apart, leaving out the darkest light piece and the lightest dark one. Check 103 asks for 3 of these. With those two counted, the least is 2.6, by day and without red. That has no limit.
- **Dark on light and light on dark squares are easy**: 3.7 to 5.1 and 2.5 to 3.4 across the outline. The worst single pieces have 1.8 and 1.9.
- **Light pieces on light squares are the hardest**: 1.5 to 1.7 by day, 1.4 to 1.5 at night and in rain, 1.3 to 1.4 at dusk. The pawns are worst, as they have no colour of their own.
- **Dark pieces on dark squares come next**: 1.5 to 1.7 by day, 1.6 to 2.0 otherwise.
- **The worst of all is a light pawn on a light square, at 1.12**, on e4 at dusk on the small phone. The run before had 1.11. Check 104 asks for 1.25, but only of the middle piece. The worst has no limit, and in 25 of the 128 combinations of piece, square, phone, light and eye it is under 1.25. It is always a light pawn on e4 or d3. The shadow round the foot is what gives it away. The owner has approved these colours.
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
