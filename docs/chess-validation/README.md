# The captain's chess set: how it was checked

> **Draft.** The work on this page was interrupted. The complete run hasn't been recorded, so the tables marked "Not filled in yet" are empty, and `browser-results.json` and the pictures linked below aren't here yet. The figures in the text come from partial runs and haven't been reviewed.
>
> On 29 December 2026, when the set was turned on by default, the page and request checks were run and passed, but for two that are still open. **75**: with the whole board in view, some lanterns that are drawn go unsaid in the description. **65**: the check of a journey with one of the objects stops in the bag, before the box is opened, so it proves nothing yet. The bag itself works, with the chess set and without.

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
CHESS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-chess-browser.ts            # everything, about twenty minutes
CHESS_VALIDATION_DIR="$(mktemp -d)" node scripts/check-chess-browser.ts --saving   # one group or more
```

`SKY_PREVIEW_URL` names another server, `BROWSER_EXECUTABLE` another browser, and `SKY_GPU=metal` has a Mac draw with its graphics card. `CHESS_ONLY=hints,warnings` runs only the parts of a group with these names.

*Not filled in yet.*

The script writes `browser-results.json` with every outcome and number, and exits with an error if anything fails. The [one kept here](browser-results.json) is from the last complete run.

To see that the groups can fail, each was run against a copy of the site with a fault put in:

*Not filled in yet.*

Two groups also found faults in the chess set itself, since put right: boarding the ship waited without end if the file of the folded box never came (88), and **Begin** was out of sight on tablets and short phones, and some buttons lay over each other on the narrowest (95, 96).

## Measured

*Not filled in yet.*

Slowing a processor doesn't slow the graphics card, so a real phone may do worse. A page has no way to slow a worker either, so its answers were held back until four times as long had gone by.

**Known and accepted:**

- The look back on the longest games is over 20 seconds on a slowed phone. It shows that it is working and can be given up.
- The first opening with shaders that the browser has never seen may stand still once or twice for more than 50 ms, on full.
- If a file of the chess set hangs, the box can't be opened again until that request ends.
- Folded without a connection, the box may not open again until there is one.

## Telling the pieces apart

[This sheet](readable.jpg) has the same crowded position in four lights, as it is and with each kind of colour blindness, on a small upright phone.

- **Light from dark pieces is easy everywhere.** Their bodies are at least 3.1 to 1 apart, and mostly 3.5 to 6.7.
- **Dark on light and light on dark squares are easy**: 3.8 to 5.0 and 2.6 to 3.0 across the outline.
- **Light pieces on light squares are the hardest**: 1.3 to 1.4 at dusk and night, 1.5 to 1.6 by day and in rain. The pawns are worst, as they have no colour of their own. The shadow round the foot is what gives them away.
- **Dark pieces on dark squares come next**: 1.5 to 1.6 by day, 1.7 to 1.9 otherwise.
- Colour blindness hardly changes these, because the sides differ in lightness and not only in colour. Without red the red squares and lanterns turn olive, and the last move's mark is fainter.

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
