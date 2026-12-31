// The swallow, for check-chess-browser.ts --swallow: the gentle start, hints, questions, warnings and the look back.
import {eyes, shot} from './puzzle-visitor.ts';
import {SIZES, answered, buttons, card, choose, focus, headed, heading, heard, move, openBox, panel, press, save, settled, tapPiece, turn, usable, tabTo, wait, words, type Kit} from './chess-visitor.ts';
import {boardClip} from './chess-saving-browser.ts';

/** Lost by a queen left where a pawn can take her, with a mate passed over before that. */
const SLIPS = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 b1c3 f6h5 g1f3 d7d6 e1g1 c8g4';
const answeredNow = (page: Parameters<typeof card>[0], timeout = 20_000) => page.waitForFunction(() => { const play = window.__space.chess?.world?.play; return !!play?.saying && !play.wondering && !play.review?.looking; }, null, {timeout});

export function swallow(kit: Kit) {
  const {check, come, gone, browser} = kit;

  async function gentle() {
    const page = await come({...SIZES.portrait}), steps: string[] = []; await openBox(page); await press(page, 'I\'m new to chess'); await wait(400); const setup = await save(page);
    for (let i = 0; i < 6 && await panel(page, 'Next').isVisible(); i++) { steps.push(await card(page)); await press(page, 'Next'); await wait(150); } steps.push(await card(page)); await press(page, 'Let\'s play'); await headed(page, 'Your move');
    check(43, 'I\'m new to chess begins against the ship\'s boy without a clock and with warnings, and explains the aim in a few short steps', setup.opponent === 'boy' && setup.minutes === 0 && setup.warnings && steps.length === 4 && steps.every((text, i) => text.includes(`New to chess, ${i + 1} of 4`) && text.length < 330) && /trap the other king/.test(steps[0]) && /Ask me about anything/.test(steps[3]), steps);
    await turn(page, 'e2e4'); const after = await page.innerText('.chess-swallow'); await gone(page, 'gentle start');
    const skips = await come({...SIZES.laptop}); await openBox(skips); await press(skips, 'I\'m new to chess'); await press(skips, 'Skip all this'); await wait(300); const quiet = await heading(skips) === 'Your move'; await turn(skips, 'e2e4'); await press(skips, 'New game'); await press(skips, 'Put it away');
    const again = await skips.locator('.chess-form input:checked').evaluateAll(all => all.map(input => input.closest('label')?.querySelector('span')?.textContent)); await gone(skips, 'gentle start skipped');
    const ignores = await come({...SIZES.laptop, still: true}); await openBox(ignores); await press(ignores, 'I\'m new to chess'); await settled(); await turn(ignores, 'e2e4'); const gone2 = await heading(ignores), {intro} = await save(ignores); await gone(ignores, 'gentle start ignored');
    check(44, 'It can be skipped at once or simply played through, and isn\'t brought up again', after === '' && quiet && gone2 === 'Your move' && !intro, {after, quiet, gone2, intro});
    check(45, 'Its choices are suggested for the next game like any others', again.join() === 'The ship\'s boy,No clock,Also before a serious mistake', again);
  }

  async function silent() {
    const page = await come({...SIZES.laptop, still: true}); await openBox(page); await press(page, 'Begin'); await headed(page, 'Your move'); await heard(page);
    for (const way of ['a2a3', 'f2f3', 'g2g4']) { const {count, ending} = await save(page); if (ending) break; await move(page, way); if (!await answered(page, count + 2, 8000).then(() => true, () => false)) break; }
    const said = (await heard(page)).filter(({what}) => /swallow/.test(what)), {opponent, warnings} = await save(page);
    // This one it would warn of, if that had been asked for.
    const gives = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5 g1f3 b8c6'}}); await openBox(gives); await press(gives, 'Carry on'); await settled(); await heard(gives); await move(gives, 'f3e5'); await wait(2500); const lost = (await heard(gives)).filter(({what}) => /swallow/.test(what)); await gone(gives, 'silent');
    check(46, 'In an ordinary game the swallow says nothing unless it is asked, however badly one plays', !said.length && !lost.length && !warnings && opponent === 'boy' && await page.innerText('.chess-swallow') === '', [...said, ...lost]); await gone(page, 'silent');
  }

  async function hints() {
    const eye = await eyes(browser), page = await come({...SIZES.laptop, tier: 'light', still: true, light: 'day', game: {moves: 'e2e4 e7e5 g1f3 b8c6'}}); await openBox(page); await press(page, 'Carry on'); await page.mouse.move(640, 5); await wait(700); const clip = await boardClip(page), plain = await shot(page, clip), pictures: number[] = [], told: string[] = [], offered: string[][] = [];
    await press(page, 'Ask the swallow'); const asks = await usable(page); await press(page, 'What should I play?'); await answeredNow(page);
    for (const next of ['Show me where to look', 'Show me the move', null]) { await page.mouse.move(640, 5); await wait(1500); pictures.push((await eye.compare(plain, await shot(page, clip))).far); told.push(await card(page)); offered.push(await buttons(page)); if (next) await press(page, next); }
    const named = /\b[a-h][1-8]\b/; const count = (await save(page)).count; await press(page, 'Play it'); await answered(page, 6); const played = await save(page);
    check(47, 'Asked what to play, the swallow gives an idea, then where to look, then the move with a reason, drawing more each time', ['What should I play?', 'What is dark up to?', 'What does a piece do?'].every(name => asks.includes(name)) && /First, an idea/.test(told[0]) && /Then, where to look/.test(told[1]) && /Then the move, and why/.test(told[2]) && named.test(told[2]) && pictures[0] < .003 && pictures[1] > .005 && pictures[2] > .005, {told, pictures});
    check(48, 'Nothing is moved until Play it is pressed, and then that move is made', count === 4 && offered[2].includes('Play it') && !offered[0].includes('Play it') && played.count === 6 && told[2].includes(played.moves.split(' ')[4].slice(2, 4)), {moves: played.moves, offered});
    await press(page, 'Ask the swallow'); await press(page, 'What should I play?'); await answeredNow(page); await press(page, 'That\'s enough'); await wait(300); await page.mouse.move(640, 5); const stops = await heading(page);
    await press(page, 'Ask the swallow'); await press(page, 'What is dark up to?'); await answeredNow(page); const threat = await card(page); await press(page, 'Thank you');
    check(49, 'It can be stopped after any step, and says what dark is up to when asked that', stops === 'Your move' && /What dark is up to/.test(threat) && threat.length > 60, threat); await eye.close(); await gone(page, 'hints');
  }

  async function questions() {
    const page = await come({...SIZES.landscape, game: {moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b1c3 f8b4'}}); await openBox(page); await press(page, 'Carry on'); const about: Record<string, string> = {};
    for (const at of ['f3', 'c6'] as const) { await press(page, 'Ask the swallow'); await press(page, /^What does (a|this)/); await tapPiece(page, at); await answeredNow(page); about[at] = await card(page); await press(page, 'Thank you'); }
    check(50, 'It explains any piece that is tapped, of either side', /Your knight/.test(about.f3) && /Their knight/.test(about.c6) && Object.values(about).every(text => /jump|L/i.test(text)), about);
    // A move that isn't allowed is only remarked on, and explained when somebody asks why.
    const why: Record<string, string> = {}; for (const [name, moves, way] of [
      ['blocked', 'e2e4 e7e5', 'a1a3'], ['not how it moves', 'e2e4 e7e5', 'g1g3'], ['the king exposed', 'e2e4 e7e5 d2d3 f8b4 b1c3 a7a6', 'c3d5'], ['castling', 'e2e4 e7e5 g1f3 b8c6', 'e1g1'], ['castling lost', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1e2 a7a6 e2e1 a6a5', 'e1g1'], ['in check', 'e2e4 e7e5 f2f3 d8h4', 'a2a3']] as const) {
      const other = await come({...SIZES.laptop, still: true, game: {moves}}); await openBox(other); await press(other, 'Carry on'); await settled(); await move(other, way); await wait(300); const quiet = await other.innerText('.chess-swallow'), hint = await card(other), same = (await save(other)).moves === moves;
      await press(other, 'Why can\'t it go there?'); await answeredNow(other); why[name] = quiet === '' && /can't go there/.test(hint) && same ? await other.innerText('.chess-swallow') : `not refused quietly: ${hint}`; await gone(other, `refused: ${name}`);
    }
    check(51, 'After a move that isn\'t allowed it can be asked why, and gives the actual cause', /in the way/.test(why.blocked) && /isn't how it moves/.test(why['not how it moves']) && /king open to their bishop on b4/.test(why['the king exposed']) && /f1/.test(why.castling) && /starting squares all game/.test(why['castling lost']) && /attacked by their queen on h4/.test(why['in check']), why);
    await gone(page, 'questions');
    const checks = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5 f2f3 d8h4'}}); await openBox(checks); await press(checks, 'Carry on'); await press(checks, 'Ask the swallow'); const terms = (await usable(checks)).filter(name => /^What is (?!dark)/.test(name)); await press(checks, 'What is check?'); await answeredNow(checks); const meant = await card(checks); await gone(checks, 'terms');
    const over = await come({...SIZES.laptop, still: true, game: {moves: 'f2f3 e7e5 g2g4 d8h4'}}); await openBox(over); await press(over, 'Ask the swallow'); const last = (await usable(over)).filter(name => /^What is/.test(name)); await gone(over, 'terms at the end');
    check(52, 'It explains the words that have come up in the game, and no others', terms.join() === 'What is check?' && /king/.test(meant) && last.includes('What is checkmate?') && !last.includes('What is castling?'), {terms, meant, last});
  }

  async function warnings() {
    const BAD = 'f3e5', page = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5 g1f3 b8c6', warnings: true, opponent: 'captain'}}); await openBox(page); await press(page, 'Carry on'); await settled(); await heard(page);
    await move(page, 'f1c4'); await answered(page, 6); const quiet = !(await heard(page)).some(({what}) => /swallow/.test(what)); await gone(page, 'a sound move');
    const one = await come({...SIZES.portrait, still: true, game: {moves: 'e2e4 e7e5 g1f3 b8c6', warnings: true}}); await openBox(one); await press(one, 'Carry on'); await settled(); await move(one, BAD); await panel(one, 'Take it back').waitFor({timeout: 8000}); const said = await card(one), before = (await save(one)).count; await press(one, 'Take it back'); await headed(one, 'Your move'); const taken = await save(one);
    await wait(700); await move(one, BAD); await panel(one, 'Play it anyway').waitFor({timeout: 8000}); await press(one, 'Play it anyway'); await answered(one, 6); const refused = await save(one);
    check(53, 'With warnings on, a move that loses a piece is spoken of before it counts, and can be taken back or played all the same', before === 4 && /knight/.test(said) && taken.moves === 'e2e4 e7e5 g1f3 b8c6' && refused.moves.startsWith('e2e4 e7e5 g1f3 b8c6 f3e5 '), {said, taken: taken.moves, refused: refused.moves});
    check(54, 'A sound move is made without a word', quiet); await gone(one, 'warnings');
    const keys = await come({...SIZES.laptop, still: true, game: {moves: 'e2e4 e7e5 g1f3 b8c6'}}); await openBox(keys, {how: 'keys'}); await press(keys, 'Carry on'); await press(keys, 'Ask the swallow'); await choose(keys, /^Also before a serious/); const on = (await save(keys)).warnings; await press(keys, 'Never mind'); await settled(); await move(keys, BAD, 'keys');
    await panel(keys, 'Take it back').waitFor({timeout: 8000}); await wait(100); const at = await focus(keys); await keys.keyboard.press('Enter'); await headed(keys, 'Your move'); await wait(100); const then = await focus(keys);
    check(55, 'Warnings can be switched on during a game. One takes the keyboard to Take it back, and gives it back to the board', on && at === 'Take it back' && then === 'Chess board' && (await save(keys)).count === 4, {on, at, then}); await gone(keys, 'warnings by keyboard');
  }

  async function looking() {
    // Three pieces given away, and then two, so that there is something to step between.
    const THREE = 'e2e4 e7e5 g1f3 b8c6 f3e5 c6e5 f1a6 b7a6 b1c3 g8f6 c3b5 a6b5', TWO = 'e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 h5e5 f8e7 e5e7 d8e7', eye = await eyes(browser), tried: Record<string, unknown> = {}, apart: Record<string, number[]> = {}, nearest: Record<string, number[][]> = {}; let all: string[] = [], stood: string[] = [], working = '';
    for (const [how, moves, plies] of [['by mouse', THREE, [4, 6, 10]], ['by keyboard', TWO, [4, 8]]] as const) {
      const count = plies.length, keys = how === 'by keyboard', page = await come({...SIZES.laptop, still: true, light: 'day', game: {moves, resigned: true}}); await openBox(page); await page.mouse.move(640, 5); await wait(600);
      const go = async (name: string) => { if (keys) { await settled(); await tabTo(page, new RegExp(`^${name}$`)); await page.keyboard.press('Enter'); } else { await press(page, name); await page.mouse.move(640, 5); } };
      const clip = await boardClip(page), end = await shot(page, clip); await go('Look back'); if (!working) working = await card(page); await answeredNow(page, 60_000);
      /** What is written, what is said of the picture, the picture itself, and which way one can go. */
      const now = async () => { await wait(1500); const names = await usable(page); return {text: await panel(page, 'That\'s enough').or(panel(page, 'Thank you')).first().evaluate(node => node.closest('.chess-card')?.querySelector('.chess-swallow')?.textContent ?? ''), said: await words(page), picture: await shot(page, clip), on: names.includes('Next'), back: names.includes('Previous'), focus: await focus(page)}; };
      const seen = [await now()]; while (seen.length < count) { await go('Next'); seen.push(await now()); }
      const again = [seen[count - 1]]; while (again.length < count) { await go('Previous'); again.unshift(await now()); }
      const differ: number[] = [], same: number[] = []; for (const [i, {picture}] of seen.entries()) { same.push((await eye.compare(picture, again[i].picture)).far); for (const other of [end, ...seen.slice(0, i).map(one => one.picture)]) differ.push((await eye.compare(picture, other)).far); } apart[how] = differ;
      // The same game broken off before each of those moves. The marks differ, so a picture need only be nearest to its own.
      const stops: Buffer[] = []; for (const ply of plies) { const stop = await come({...SIZES.laptop, still: true, light: 'day', game: {moves: moves.split(' ').slice(0, ply).join(' ')}}); await openBox(stop); await press(stop, 'Carry on'); await stop.mouse.move(640, 5); await wait(1500); stops.push(await shot(stop, clip)); await gone(stop, `broken off at ${ply}`); }
      const near: number[][] = []; for (const {picture} of seen) { const row: number[] = []; for (const stop of stops) row.push((await eye.compare(picture, stop)).far); near.push(row); } nearest[how] = near;
      const texts = seen.map(({text}) => text); await go('That\'s enough'); await headed(page, 'The game is over'); await page.mouse.move(640, 5); await wait(700); const back = (await eye.compare(end, await shot(page, clip))).far, kept = await save(page);
      const rules = {
        'each has words of its own': new Set(texts).size === count && texts.every(text => text.length > 40), 'one can go on but from the last, and back but from the first': [...seen, ...again].every(({on, back}, i) => on === (i % count < count - 1) && back === (i % count > 0)),
        'going back shows the same again': again.every(({text}, i) => text === texts[i]) && same.every(far => far < .004), 'the board is another each time': differ.every(far => far > .003), 'and is the one before that move': near.every((row, i) => row.every((far, k) => k === i || far > row[i])), 'the keyboard is never left nowhere': !keys || [...seen, ...again].every(({focus}) => focus !== ''), 'the game stands as it ended': back < .004 && kept.moves === moves && kept.ending === 'resigned'
      }, broken = Object.entries(rules).filter(([, holds]) => !holds).map(([rule]) => rule); tried[how] = !broken.length || {broken, texts, differ, same, near, ways: [...seen, ...again].map(({on, back, focus}) => ({on, back, focus}))};
      all = [...all, ...texts]; stood = [...stood, ...seen.map(({said}) => said)]; await gone(page, `looking back ${how}`);
    }
    check(56, 'Looking back shows two or three turning points, each with the board as it stood then, what was played, what it led to and what else there was', /Let me look…/.test(working) && all.length === 5 && all.every(text => /You (moved|took)/.test(text) && /I'd have played/.test(text)) && stood.every(text => /The board shows how it stood before that move was made\./.test(text)), {all, stood});
    check(57, 'Next and Previous step between them, by mouse and by keyboard, the words changing each time and the board standing as it did before that move. One can leave, and the game stands as it ended', Object.values(tried).every(v => v === true), tried); kit.measured.lookedBack = {texts: all, apart, nearest};
    const brief = await come({...SIZES.laptop, still: true, game: {moves: 'f2f3 e7e5 g2g4 d8h4'}}); await openBox(brief); const none = !(await buttons(brief)).includes('Look back'); await gone(brief, 'a short game');
    const goes = await come({...SIZES.portrait, still: true, game: {moves: SLIPS, resigned: true}}); await openBox(goes); await press(goes, 'Look back'); await press(goes, 'Never mind'); await headed(goes, 'The game is over'); const shutAt = await buttons(goes); await gone(goes, 'a look back given up');
    check(58, 'It can be given up while the swallow is still looking, and isn\'t offered for a game of fewer than three moves', none && shutAt.includes('Look back'), {none, shutAt}); await eye.close();
  }
  return [gentle, silent, hints, questions, warnings, looking];
}
