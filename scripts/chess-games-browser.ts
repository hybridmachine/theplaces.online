// Whole games with the captain's chess set, for check-chess-browser.ts --games: by mouse, by touch and by keys, with every special move and ending.
import {Board, moveText, parseMove} from '../shared/chess/board.ts';
import {boardOf, newGame, play} from '../shared/chess/game.ts';
import {inNotation, inWords} from '../shared/chess/notation.ts';
import {OPPONENTS, chooseMove} from '../shared/chess/opponents.ts';
import {eyes, shot, type VisitPage} from './puzzle-visitor.ts';
import {OPEN, SIZES, answered, buttons, card, dive, each, focus, fold, headed, heading, heard, move, openBox, panel, pose, press, save, settled, spoken, spot, tabTo, tap, tapPiece, turn, usable, wait, wise, words, type Kit} from './chess-visitor.ts';

const MATE = ['e2e4', 'f1c4', 'd1h5', 'h5f7'], TWO_TO_32 = 2 ** 32;
/** A number for chance to come up with, with which the ship's boy lets himself be mated in four moves, and how that game goes. */
function shortest() {
  for (let seed = 1; seed < 5000; seed++) {
    let game = newGame(); const stood: string[] = [];
    try {
      for (const way of MATE) {
        stood.push(boardOf(game).placement()); game = play(game, parseMove(way)); if (game.ending) break;
        const board = boardOf(game), reply = chooseMove(board, OPPONENTS[0], seed, stood); stood.push(board.placement()); game = play(game, reply);
      }
    } catch { continue; }   // one of them isn't allowed after what he played
    if (game.ending?.kind === 'checkmate') return {lot: seed / TWO_TO_32, moves: game.moves.map(moveText)};
  }
  throw new Error('The ship\'s boy is never mated so soon');
}
/** The moves as they should be listed: in words, with the notation beside them. */
const listed = (moves: string) => { const board = Board.fromFen(boardOf(newGame()).fen()); return moves.split(' ').map(text => { const made = parseMove(text), row = [inWords(board, made), inNotation(board, made)]; board.make(made); return row.join(' | '); }); };
const list = (page: VisitPage) => page.locator('.chess-moves li').evaluateAll(rows => rows.map(row => [...row.querySelectorAll('span')].filter(span => !span.className.includes('sr-only')).map(span => span.textContent).slice(-2).join(' | ')));
/** Presses Begin with chance held to this number. */
const begin = async (page: VisitPage, lot: number, by: () => Promise<unknown>) => { await page.evaluate(lot => { window.chessLot = lot; }, lot); await by(); await headed(page, 'Your move'); await page.evaluate(() => { window.chessLot = undefined; }); };
const checked = (page: VisitPage) => page.locator('.chess-form input:checked').evaluateAll(all => all.map(input => input.closest('label')?.querySelector('span')?.textContent));

export function games(kit: Kit) {
  const {check, come, gone, browser} = kit, short = shortest();

  async function byMouse() {
    const page = await come({...SIZES.laptop, tier: 'full'}), before = await pose(page), offered = await page.locator('#ship-actions button:visible').allTextContents();
    await openBox(page); const first = await checked(page);
    check(1, 'A visitor aboard finds a button that opens the chess set, beside those that were there, and is asked how they would like to play', offered.includes('Open the chess set') && offered.includes('Sit at the windows') && await heading(page) === 'Set up a game'
      && first.join() === 'The ship\'s boy,No clock,Only when I ask' && (await buttons(page)).join() === 'Fold the box,Begin,I\'m new to chess', {offered, first});
    await settled(); await begin(page, short.lot, () => press(page, 'Begin'));
    for (const [i, way] of MATE.entries()) if (i < 3) await turn(page, way, i % 2 ? 'drag' : 'tap'); else { await move(page, way); await headed(page, 'The game is over'); }
    const end = await save(page), told = await card(page); await press(page, 'Moves so far');
    const shown = await list(page);
    check(2, 'By mouse, tapping some moves and dragging others, a whole game ends in checkmate, which is explained in a sentence', end.moves === short.moves.join(' ') && end.ending === 'checkmate' && end.winner === 0 && /Checkmate: light wins\. .+\./.test(told), {moves: end.moves, told});
    check(3, 'The moves so far can be read in words, with the notation beside them', shown.join('\n') === listed(end.moves).join('\n'), shown);
    const choices = await usable(page); await press(page, 'Look back'); await panel(page, 'Thank you').waitFor({timeout: 30_000}).catch(() => {}); const looked = await card(page); await settled();
    if (await panel(page, 'Thank you').isVisible()) await press(page, 'Thank you'); else await press(page, 'That\'s enough');
    check(4, 'Looking back at it says something and leads back to the end of the game', looked.length > 60 && await heading(page) === 'The game is over' && (await save(page)).moves === end.moves, looked);
    await page.mouse.move(640, 5); await fold(page);
    check(5, 'Folding the box leaves them where they stood, with its button in focus', await pose(page) === before && await focus(page) === 'Open the chess set' && await page.evaluate(() => document.querySelector<HTMLElement>('#chess-panel')?.hidden === true && !document.querySelector('#chess-board')), {before, now: await pose(page), focus: await focus(page)});
    await openBox(page); const again = await usable(page);
    check(6, 'Opened again, the game is still there as it ended, with the same choices', await heading(page) === 'The game is over' && /Checkmate/.test(await card(page)) && again.join() === choices.filter(name => name !== '').join(), {choices, again});
    await press(page, 'Set up again'); const offer = await checked(page); await press(page, 'Begin'); await headed(page, 'Your move');
    check(7, 'Setting up again suggests the last choices and begins at once, with nothing asked about the game that is over', offer.join() === first.join() && (await save(page)).moves === '' && (await save(page)).ending === null, offer);
    await gone(page, 'by mouse');
  }

  async function byTouch() {
    const page = await come({...SIZES.portrait, tier: 'light'}), waits: number[] = []; await openBox(page); await press(page, 'Begin'); await headed(page, 'Your move'); await settled();
    let now = await save(page); for (let i = 0; i < 70 && !now.ending; i++) {
      const way = wise(now.game), {count} = now; await move(page, way); if (way.length > 4) { await headed(page, 'What will your pawn become?'); await press(page, 'Queen'); }
      const took = await page.evaluate(count => new Promise<number | null>((done, fail) => {
        const {play} = window.requireValue(window.__space.chess?.world, 'world'), from = performance.now(); let since = 0;
        const look = () => { const {length} = play.moves; if (play.phase === 'over') done(null); else if (length > count + 1) done(performance.now() - since); else { if (!since && length > count) since = performance.now(); if (performance.now() - from > 15_000) fail(new Error(`No answer: ${play.phase}, ${length} moves, ${play.refused ? 'refused' : 'nothing refused'}`)); requestAnimationFrame(look); } }; look();
      }), count); if (took !== null) waits.push(Math.round(took));
      await answered(page, count + 2); now = await save(page);
    }
    check(8, 'By touch on a phone, a game against the ship\'s boy is played from the first move to checkmate', now.ending === 'checkmate' && now.winner === 0 && await heading(page) === 'The game is over', {moves: now.moves, ending: now.ending});
    await press(page, 'Moves so far'); check(9, 'Every move of it is listed as it was played', (await list(page)).join('\n') === listed(now.moves).join('\n'));
    check(10, 'Every reply came after one to four seconds, and never at once', waits.length > 4 && Math.min(...waits) >= 950 && Math.max(...waits) <= 4200, {least: Math.min(...waits), most: Math.max(...waits), replies: waits.length}); kit.measured.replies = waits;
    await press(page, 'Moves so far'); await press(page, 'Look back'); await page.waitForFunction(() => !window.__space.chess?.world?.play.review?.looking, null, {timeout: 60_000});
    const back = await card(page); await panel(page, 'Thank you').or(panel(page, 'That\'s enough')).first().tap(); await settled(); await fold(page);
    check(11, 'It can be looked back at by touch, and the box folded', back.length > 40 && await page.locator(OPEN).isVisible(), back); await gone(page, 'by touch');
  }

  async function byKeys() {
    const page = await come({...SIZES.laptop, still: true}), lost: string[] = []; const look = async (when: string) => { if (!await focus(page)) lost.push(when); };
    await openBox(page, {how: 'keys'}); await look('opening'); await tabTo(page, /^Begin$/); await begin(page, short.lot, () => page.keyboard.press('Enter')); await look('beginning'); const from = await focus(page); await heard(page);
    for (const [i, way] of MATE.entries()) { await move(page, way, 'keys'); await look(way); if (i < 3) await answered(page, 2 * i + 2); else await headed(page, 'The game is over'); }
    await wait(300); const end = await save(page), said = spoken(await heard(page)), told = listed(end.moves).map(row => row.split(' | ')[0]);
    check(12, 'By keyboard alone a whole game is played to checkmate, and the keyboard is never left nowhere', end.ending === 'checkmate' && !lost.length && from === 'Chess board', {lost, from, moves: end.moves});
    const wrong = told.filter((text, i) => said.filter(line => line.startsWith(`${i % 2 ? 'The ship\'s boy' : 'You'}: ${text.replace(/, checkmate$/, '')}`)).length !== told.filter((other, k) => other === text && k % 2 === i % 2).length);
    check(13, 'Every move is read out once, whoever made it, and so is how the game ended', !wrong.length && said.filter(line => /Checkmate: light wins/.test(line)).length === 1, {wrong, said});
    check(14, 'Each square says what stands there, and a piece that is taken up where it can go', said.includes('light pawn, e2') && said.some(line => /^Pawn on e2 picked up\. It can go to 2 squares\.$/.test(line)) && said.includes('empty, e4, you can move here'), said.slice(0, 12));
    await tabTo(page, /^Look back$/); await page.keyboard.press('Enter'); await page.waitForFunction(() => !window.__space.chess?.world?.play.review?.looking, null, {timeout: 60_000}); await wait(300);
    await look('looking back'); const text = await card(page); await page.keyboard.press('Escape'); await wait(300); const back = await focus(page), at = await heading(page); await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.__space.chessStage); await wait(400);
    check(15, 'Escape ends the look back, and pressed again folds the box, with the keyboard on its button', text.length > 40 && back === 'Look back' && at === 'The game is over' && await focus(page) === 'Open the chess set', {back, at, now: await focus(page)}); await gone(page, 'by keyboard');
  }

  // ——— Moves of their own kind ———

  async function special() {
    const made: Record<string, unknown> = {}, sizes = [SIZES.laptop, SIZES.landscape];
    for (const [i, [name, moves, way, says]] of ([
      ['castling', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'e1g1', /Castles/], ['castling the long way', 'd2d4 d7d5 b1c3 b8c6 c1f4 c8f5 d1d2 d8d7', 'e1c1', /Castles/],
      ['en passant', 'e2e4 a7a6 e4e5 d7d5', 'e5d6', /takes d6/], ['a capture', 'e2e4 d7d5', 'e4d5', /takes/]
    ] as const).entries()) {
      const page = await come({...sizes[i % 2], still: i > 1, game: {moves}}); await openBox(page); await press(page, 'Carry on'); await settled(); await move(page, way);
      const done = await page.waitForFunction(count => (window.__space.chess?.world?.play.moves.length ?? 0) > count, moves.split(' ').length, {timeout: 5000}).then(() => true, () => false), told = await card(page);
      made[name] = done && says.test(told) || told; await gone(page, name);
    }
    check(16, 'Castling either way, taking and taking en passant are made like any other move, and told in words', Object.values(made).every(v => v === true), made);
    const page = await come({...SIZES.portrait, game: {moves: 'h2h4 g7g5 h4g5 g8f6 g5g6 a7a6 g6h7 f6g8'}}), offered: string[][] = []; await openBox(page); await press(page, 'Carry on'); await settled();
    await move(page, 'h7g8'); await headed(page, 'What will your pawn become?'); offered.push(await page.locator('.chess-buttons button').allTextContents()); const waiting = (await save(page)).count;
    await settled(); await tap(page, 'e4'); await headed(page, 'Your move'); await wait(700); const back = (await save(page)).count;
    await turn(page, 'h7g8n'); const {moves} = await save(page);
    check(17, 'A pawn on the far side offers four pieces, can be drawn back by a tap elsewhere, and becomes what is chosen', offered[0].join() === 'Queen,Rook,Bishop,Knight' && waiting === 8 && back === 8 && moves.split(' ')[8] === 'h7g8n', {offered, moves}); await gone(page, 'promotion');

    const held = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5 f2f3 d8h4'}}); await openBox(held); await press(held, 'Carry on'); await settled();
    const title = await heading(held), told = await card(held); await move(held, 'a2a3'); await wait(500); const refused = (await save(held)).count, hint = await card(held); await turn(held, 'g2g3');
    check(18, 'A king that is attacked is told of, and a move that leaves him so isn\'t made', title === 'Check' && /Your king is attacked\./.test(told) && refused === 4 && /can't (go there|move)/.test(hint) && (await save(held)).moves.split(' ')[4] === 'g2g3', {title, refused, hint}); await gone(held, 'check');

    // What lights up when a piece is taken up. Nothing else on the board moves.
    const eye = await eyes(browser), lit = await come({...SIZES.laptop, still: true, light: 'day', game: {moves: 'e2e4 d7d5'}}), names = ['e5', 'd5', 'c5', 'f5', 'e6', 'd3'], changed: Record<string, number> = {}; await openBox(lit); await press(lit, 'Carry on'); await lit.mouse.move(640, 5); await wait(900);
    const at = Object.fromEntries(await Promise.all(names.map(async name => [name, await spot(lit, name)] as const))), clip = (name: string) => ({x: at[name].x - 26, y: at[name].y - 14, width: 52, height: 28}), before = await Promise.all(names.map(name => shot(lit, clip(name))));
    await tapPiece(lit, 'e4'); await lit.mouse.move(640, 5); await wait(700); for (const [i, name] of names.entries()) changed[name] = (await eye.compare(before[i], await shot(lit, clip(name)))).far;
    const dots = await Promise.all(['e5', 'd5'].map(async name => eye.compare(before[names.indexOf(name)], await shot(lit, clip(name)), {coarse: 7}))); await eye.close();
    check(19, 'A piece taken up lights the squares it can go to, marks a capture otherwise, and lights no others', changed.e5 > .03 && changed.d5 > .05 && Math.abs(changed.e5 - changed.d5) > .02 && ['c5', 'f5', 'e6', 'd3'].every(name => changed[name] < .01), {changed, dots}); await gone(lit, 'marks');
  }

  // ——— How games end, and are taken back ———

  /** A game with 99 moves by both without a capture or a pawn, so that the next such move draws. */
  const wandering = () => {
    for (let seed = 1; ; seed++) {
      let lot = seed; const next = (n: number) => { lot = lot * 48271 % 2147483647; return lot % n; }; const board = Board.fromFen(boardOf(newGame()).fen()), made = ['e2e4'], stood = new Map<string, number>(); board.make(parseMove('e2e4'));
      while (board.halfmoves < 99) {
        const quiet = board.moves().filter(way => { const there = board.clone(); there.make(way); return there.halfmoves > board.halfmoves && (stood.get(there.placement()) ?? 0) < 1 && there.moves().length > 0; }); if (!quiet.length) break;
        const way = quiet[next(quiet.length)]; board.make(way); made.push(moveText(way)); stood.set(board.placement(), 1);
      }
      if (board.halfmoves < 99) continue;
      const last = board.moves().find(way => { const there = board.clone(); there.make(way); return there.halfmoves === 100 && there.moves().length > 0; }); if (last) return [made.join(' '), moveText(last)] as const;
    }
  };
  async function endings() {
    const BACK_AND_FORTH = 'e2e4 e7e5 e1e2 g8f6 e2e1 f6g8 e1e2 g8f6 e2e1 f6g8', [long, last] = wandering(), found: Record<string, unknown> = {};
    await each(([['repetition', BACK_AND_FORTH, 'e1e2', /third time|three times/i], ['fifty', long, last, /fifty|50/i], ['stalemate', 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6', 'c8e6', /stalemate|no legal move|can't move/i]] as const), async ([name, moves, way, says]) => {
      const page = await come({...SIZES.laptop, still: true, game: {moves}}); await openBox(page); await press(page, 'Carry on'); await settled(); await move(page, way, 'drag'); await headed(page, 'The game is over', 5000).catch(() => {}); await wait(500);
      const {ending, winner} = await save(page), told = await card(page), anchors = /Both kings have lowered their anchors\./.test(await words(page).then(async text => /Both kings/.test(text) ? text : (await wait(1500), words(page)))); found[name] = {ending, winner, told, anchors, right: ending !== null && winner === null && says.test(told) && /draw/i.test(told) && anchors}; await gone(page, name);
    });
    check(20, 'A third repetition, fifty moves each without progress and stalemate end the game as a draw, for a reason that is given, and both kings lower their anchors', Object.values(found).every(v => typeof v === 'object' && v && 'right' in v && v.right), found);

    const page = await come({...SIZES.landscape, game: {moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5'}}); await openBox(page); await press(page, 'Carry on'); await settled();
    await press(page, 'Take back'); await wait(700); const once = (await save(page)).moves; await press(page, 'Take back'); await wait(700); const twice = (await save(page)).moves; await turn(page, 'd2d4');
    check(21, 'In an untimed game moves can be taken back with their replies, one after another, and the game goes on from there', once === 'e2e4 e7e5 g1f3 b8c6' && twice === 'e2e4 e7e5' && (await save(page)).moves.startsWith('e2e4 e7e5 d2d4 '), {once, twice}); await settled();
    await press(page, 'Lower your anchor'); const asks = await card(page); await press(page, 'Play on'); const on = (await save(page)).ending; await settled();
    await press(page, 'Lower your anchor'); await press(page, 'Lower your anchor'); await headed(page, 'The game is over'); const over = await save(page), left = await buttons(page);
    check(22, 'Lowering your anchor asks once, can be thought better of, and then ends the game for good', /can't be taken back/.test(asks) && on === null && over.ending === 'resigned' && over.winner === 1 && !left.includes('Take back') && /Light resigned, so dark wins\./.test(await card(page)), {asks, left}); await gone(page, 'taking back');

    const mated = await come({...SIZES.laptop, game: {moves: 'f2f3 e7e5 g2g4 d8h4'}}); await openBox(mated); const lost = await card(mated); await press(mated, 'Take back'); await headed(mated, 'Your move');
    check(23, 'After an untimed game is lost by checkmate, the last move can still be taken back', /Checkmate: dark wins/.test(lost) && (await save(mated)).moves === 'f2f3 e7e5' && (await save(mated)).ending === null, lost); await gone(mated, 'mated');

    const times: Record<string, unknown> = {}; await each(([['lost', 'e2e4 e7e5', [2500, 600_000], 'time', 1], ['drawn', 'e2e4 b7b5 f1b5 h7h5 b5d7 e8d7 d1h5 c8b7 h5h8 d7e8 h8g8 d8d4 g8g7 e8d8 g7f7 e7e6 f7e6 d4e4 e6e4 b7a6 e4a8 a6c4 a8b8 d8e7 b8a7 c4d3 a7c7 e7f6 c2d3 f8e7 c7e7', [2500, 600_000], 'time-draw', null]] as const), async ([name, moves, left, ending, winner]) => {
      const page = await come({...SIZES.laptop, still: true, game: {moves, minutes: 10, left: [...left]}}); await openBox(page); await press(page, 'Carry on'); const during = await buttons(page); await headed(page, 'The game is over', 15_000).catch(() => {});
      const now = await save(page), told = await card(page); times[name] = {ending: now.ending, winner: now.winner, told, left: now.left, right: now.ending === ending && now.winner === winner && now.left?.[0] === 0 && /time/i.test(told) && !during.includes('Take back') && !(await buttons(page)).includes('Take back')}; await gone(page, `time ${name}`);
    });
    check(24, 'Running out of time loses the game, or draws it where the other side could never win. A timed game has no taking back', Object.values(times).every(v => typeof v === 'object' && v && 'right' in v && v.right), times);
  }

  // ——— Looking about ———

  async function about() {
    const eye = await eyes(browser), page = await come({...SIZES.laptop, tier: 'light', light: 'day', still: true, game: {moves: 'e2e4 e7e5 g1f3 b8c6'}}); await openBox(page); await press(page, 'Carry on'); await page.mouse.move(640, 5); await settled(); await wait(700);
    const board = {x: 300, y: 260, width: 360, height: 240}, home = await shot(page, board); await dive(page, 'c6'); await page.mouse.move(640, 5); await wait(300); const beside = await shot(page, board), pressed = await buttons(page);
    await page.mouse.move(500, 400); await page.mouse.down(); await page.mouse.move(300, 380, {steps: 6}); await page.mouse.up(); await wait(200); const round = await shot(page, board);
    await press(page, 'Rise'); await page.mouse.move(640, 5); await wait(900); const back = await shot(page, board), moved = [await eye.compare(home, beside), await eye.compare(beside, round), await eye.compare(home, back)].map(({mean}) => mean);
    check(25, 'Diving comes down beside a piece, dragging looks round from there, and rising brings back the same view', moved[0] > 12 && moved[1] > 6 && moved[2] < 1.5 && pressed.includes('Rise') && !pressed.includes('Dive'), moved);
    const {x, y} = await spot(page, 'd8', true); await page.mouse.dblclick(x, y); await panel(page, 'Rise').waitFor({timeout: 4000}).catch(() => {}); const twice = await panel(page, 'Rise').isVisible(); await page.keyboard.press('Escape'); await wait(500);
    check(26, 'Two quick taps on a piece do the same, and Escape rises', twice && await panel(page, 'Dive').isVisible() && (await save(page)).count === 4);
    // The computer's move, seen from beside a piece. For 350 ms a tap where a piece was just sent is taken for one too many, and doesn't dive.
    await move(page, 'f1c4'); await wait(550); const {count: before} = await save(page); await dive(page, 'c4'); await answered(page, 6); const seen = await panel(page, 'Rise').isVisible(), told = await card(page); await press(page, 'Rise'); await wait(700);
    check(27, 'The opponent moves meanwhile, and that is told', seen && before === 5 && (await save(page)).count === 6 && /Rise to play\./.test(told), {before, told});
    await page.mouse.move(640, 5); await wait(300); const start = await shot(page, board); await page.mouse.move(400, 740); await page.mouse.down(); await page.mouse.move(400, 1040 - 260, {steps: 4}); await page.mouse.move(400, 795, {steps: 4}); await page.mouse.up();
    for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowUp'); await wait(300); const high = await page.evaluate(() => { const {position: [x, y, z], target} = window.requireValue(window.__space.chess?.world, 'world').eye; return Math.atan2(y - target[1], Math.hypot(x - target[0], z - target[2])) * 180 / Math.PI; });
    await page.mouse.move(450, 400); await page.mouse.wheel(0, -400); await page.mouse.move(640, 5); await wait(400); const near = await shot(page, board); await press(page, 'Whole board'); await page.mouse.move(640, 5); await wait(1000); const whole = await shot(page, board), far = [await eye.compare(start, near), await eye.compare(start, whole)].map(({mean}) => mean);
    check(28, 'The view tilts until it looks straight down, comes nearer, and goes back to the whole board at a press', high > 88 && far[0] > 12 && far[1] < 1.5 && !await panel(page, 'Whole board').isVisible(), {high, far}); await eye.close(); await gone(page, 'looking about');
  }
  return [byMouse, byTouch, byKeys, special, endings, about];
}
