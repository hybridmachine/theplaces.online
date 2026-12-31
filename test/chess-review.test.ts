import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {PLAIN} from '../public/space/chess/finish.ts';
import {createPieces} from '../public/space/chess/pieces.ts';
import {createIsland, type Marks} from '../public/space/chess/scene.ts';
import {chessTable} from '../public/space/chess/table.ts';
import {BoardView} from '../public/space/chess/view.ts';
import {moveText, square} from '../shared/chess/board.ts';
import {boardOf, lost, resign, runOut, type Game} from '../shared/chess/game.ts';
import type {Kept} from '../shared/chess/record.ts';
import {required} from '../shared/guards.ts';
import {faultsOf} from './chess-look-back-oracle.ts';
import {open} from './chess-page.ts';
import {browser, kept, played, stored, table, text} from './chess-table.ts';

type Table = ReturnType<typeof table>;
// Light hangs its queen and dark passes it by, then loses it for a bishop, and gives up.
const TWO = 'e2e4 e7e5 d1h5 g8f6 a2a3 a7a6 h5e5 f8e7 e5e7 d8e7', ended = (moves = TWO, over: Partial<Kept> = {}) => kept(moves, {game: resign(played(moves), 0), ...over});
const begun = (game = ended()) => table({storage: browser(game), slow: true});
/** Lets the look go on until there is nothing left to ask. */
const finish = async (crew: Table['crew']) => { for (let i = 0; i < 400 && crew.wondering; i++) await crew.tell(); };
const looked = async (it = begun()) => { void it.play.lookBack(); await finish(it.crew); assert.equal(it.play.review?.looking, false); return it; };
const stands = ({play}: Table) => ({fen: play.board.fen(), moves: text(play.moves), told: play.told.length, lost: structuredClone(play.lost)});

test('only a finished game of three moves or more can be looked back at', async () => {
  const may = (game: Game) => begun(kept('', {game, minutes: 10, left: [1000, 1000]})).play.canLookBack, short = 'e2e4 e7e5 g1f3 b8c6', three = `${short} f1b5`;
  assert.equal(may(resign(played(short), 0)), false); assert.equal(may(resign(played(three), 0)), true); assert.equal(begun(kept('', {game: runOut(played(three), 0), minutes: 10, left: [0, 1000]})).play.canLookBack, true); assert.equal(may(played('f2f3 e7e5 g2g4 d8h4')), false); assert.equal(may(played(three)), false, 'it is not over');
  const it = begun(kept(three)); it.play.carryOn(); await it.play.lookBack(); assert.equal(it.play.review, null); assert.equal(it.crew.searched.length, 0);
});

test('the board goes back to each moment, and to the end again', async () => {
  const it = begun(), {play, crew, cues} = it, end = stands(it), {game} = required(play.kept, 'a game'), before = it.storage?.getItem('a-view:chess:celestial'); await looked(it);
  const {points} = required(play.review, 'a look back'); assert.equal(points.length, 2); assert.deepEqual(faultsOf(game, points), []); assert.equal(play.phase, 'review'); assert.equal(cues.at(-1), 'chirp'); assert.equal(crew.searched.length, game.moves.length + 1);
  for (const [at, {ply, played: made, better, ledTo, instead, title}] of points.entries()) {
    const board = boardOf(game, ply), then = {moves: game.moves.slice(0, ply), ending: null}, saying = required(play.saying, 'words'); assert.equal(play.review?.at, at);
    assert.deepEqual(stands(it), {fen: board.fen(), moves: text(then.moves), told: ply, lost: [lost(then, 0), lost(then, 1)]}); assert.equal(play.board.turn, 0);
    assert.equal(saying.label, `${['One', 'Two'][at]} of two, at move ${ply / 2 + 1}`); assert.deepEqual([saying.title, saying.text, saying.better], [title, ledTo, instead]); assert.deepEqual([saying.arrow, saying.made], [better, made]); play.reviewStep(1);
  }
  assert.equal(play.review?.at, 1, 'there is no more'); play.reviewStep(-1); play.reviewStep(-1); assert.equal(play.review?.at, 0);
  play.closeReview(); assert.equal(play.phase, 'over'); assert.equal(play.review, null); assert.equal(play.saying, null); assert.deepEqual(stands(it), end); assert.equal(it.storage?.getItem('a-view:chess:celestial'), before, 'and nothing of it is kept');
  const asked = crew.searched.length; await play.lookBack(); assert.equal(it.play.review?.points.length, 2); assert.equal(crew.searched.length, asked, 'it is not worked out twice');
});

test('one position is asked about at a time, and none while the page is hidden or covered', async () => {
  const it = begun(), {play, crew} = it; void play.lookBack(); assert.equal(crew.searched.length, 1); assert.deepEqual({...play.review}, {points: [], at: 0, looking: true}); assert.equal(play.board.fen(), boardOf(ended().game).fen());
  await crew.tell(); assert.equal(crew.searched.length, 2); play.hold('hidden', true); play.hold('page', true); await crew.tell(); await it.wait(2000); assert.equal(crew.searched.length, 2); play.hold('hidden', false); await it.wait(100); assert.equal(crew.searched.length, 2);
  play.hold('page', false); await it.wait(50); assert.equal(crew.searched.length, 3); assert.equal(new Set(crew.searched).size, 3); await finish(crew); assert.equal(it.play.review?.points.length, 2);
  // What is found while it is covered waits as well.
  const other = begun(); void other.play.lookBack(); while (other.crew.wondered.filter(({what}) => what === 'look').length < 3) await other.crew.tell(); other.play.hold('page', true); await other.crew.tell(); assert.equal(other.play.review?.looking, true); other.play.hold('page', false); await other.wait(50); assert.equal(other.play.review?.looking, false);
  const covered = begun(); covered.play.hold('page', true); void covered.play.lookBack(); await covered.wait(500); assert.equal(covered.crew.searched.length, 0); covered.play.hold('page', false); await covered.wait(50); assert.equal(covered.crew.searched.length, 1);
});

test('whatever ends it ends the search too', async () => {
  const ends: Record<string, [act: (it: Table) => void, phase: string]> = {
    'never minding': [({play}) => play.closeReview(), 'over'], hushing: [({play}) => play.hush(), 'over'], leaving: [({play}) => play.leave(), 'over'], 'a new game': [({play}) => play.begin({opponent: 'boy', minutes: 0, warnings: false}), 'yours'],
    'another tab': [it => { it.storage?.setItem('a-view:chess:celestial', required(browser(kept('d2d4 d7d5'), 9).getItem('a-view:chess:celestial'), 'a record')); it.play.lookAgain(); }, 'setup'], 'the visit': [({play}) => play.dispose(), '']
  };
  for (const isFound of [false, true]) for (const [name, [act, phase]] of Object.entries(ends)) {
    const it = begun(), about = `${name}, ${isFound ? 'once it had found something' : 'while it looked'}`; if (isFound) await looked(it); else { void it.play.lookBack(); await it.crew.tell(); await it.crew.tell(); assert.equal(it.crew.searched.length, 3); }
    const asked = it.crew.searched.length; act(it); if (phase) { assert.equal(it.play.phase, phase, about); assert.equal(it.play.review, null, about); } assert.equal(it.crew.wondering, false, about); const chirps = it.cues.length, said = it.play.saying;
    await it.crew.tell(); await it.wait(2000); assert.equal(it.crew.searched.length, asked, about); assert.equal(it.play.review, null, about); assert.equal(it.cues.length, chirps, about); assert.equal(it.play.saying, said, about); assert.deepEqual([it.lost, it.failures], [[], []], about);
  }
  // Taking back is allowed only where the game was played out.
  for (const isFound of [false, true]) { const it = begun(kept('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7')); void it.play.lookBack(); if (isFound) await finish(it.crew); assert.equal(it.play.canTakeBack, true); it.play.takeBack(); assert.equal(it.play.review, null); assert.equal(it.play.phase, 'yours'); assert.equal(it.moves, 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'); await it.crew.tell(); await it.wait(1000); assert.equal(it.play.review, null); }
});

test('a search that was stopped goes on where it was', async () => {
  const it = begun(), {play, crew} = it; void play.lookBack(); await crew.tell(); await crew.tell(); play.closeReview(); void play.lookBack(); await finish(crew); assert.equal(play.review?.points.length, 2); assert.equal(crew.searched.length, TWO.split(' ').length + 2, 'only the one it was in the middle of is asked again');
});

test('one move is weighed at a time, and none twice', async () => {
  const it = begun(), {play, crew} = it, looks = () => crew.wondered.filter(({what}) => what === 'look').length; void play.lookBack(); while (!looks()) await crew.tell(); assert.equal(looks(), 1);
  await crew.tell(); assert.equal(looks(), 2); assert.equal(play.review?.looking, true); play.hold('page', true); await crew.tell(); await it.wait(500); assert.equal(looks(), 2, 'none while the page is covered'); play.hold('page', false); await it.wait(50); assert.equal(looks(), 3);
  const whole = looks(); play.closeReview(); void play.lookBack(); assert.equal(looks(), whole + 1, 'the one it was in the middle of'); await finish(crew); assert.equal(looks(), 4); assert.equal(play.review?.points.length, 2); assert.equal(crew.searched.length, TWO.split(' ').length + 1);
});

test('an engine that fails leaves the game as it was', async () => {
  for (const after of [0, 4, 11]) {
    const it = begun(), {play, crew} = it, end = stands(it); void play.lookBack(); for (let i = 0; i < after; i++) await crew.tell(); crew.fail(new Error('gone')); await it.wait(50);
    assert.equal(play.phase, 'over'); assert.equal(play.review, null); assert.deepEqual(stands(it), end); assert.match(play.saying?.text ?? '', /^I can't see clearly just now\./); assert.equal(it.lost.length, 1); assert.equal(it.failures.length, 0); play.hush(); assert.equal(play.canLookBack, true); await looked(it);
  }
  // Nor is an answer believed that isn't about this game.
  const {points} = required((await looked()).play.review, 'a look back');
  for (const wrong of [{...points[0], ply: 0}, {...points[0], better: {from: 0, to: 63, promotion: 0 as const}}, {...points[0], ply: 40}]) for (const said of [{points: [wrong], end: null}, {weighed: wrong}]) { const it = begun(); void it.play.lookBack(); while (it.crew.wondered.at(-1)?.what !== 'look') await it.crew.tell(); await it.crew.tell(said); assert.equal(it.play.phase, 'over'); assert.equal(it.lost.length, 1); }
});

test('nothing can be played in a look back', async () => {
  const it = await looked(), {play} = it, was = stands(it); it.tap('e2', 'e4'); it.move('e2e4'); play.promote(5); play.playHint(); play.point(); play.resign(); play.refuse(12, 40); play.nextStep(); play.answerWarning('anyway'); await play.ask('hint'); await play.ask({term: 'check'}); await it.wait(3000);
  assert.deepEqual(stands(it), was); assert.equal(play.phase, 'review'); assert.equal(play.selected, null); assert.deepEqual(play.ways(12), []); assert.equal(play.review?.at, 0); assert.deepEqual(stored(it.storage).game, ended().game);
});

test('a game taken up after a reload can still be looked back at', async () => { const it = await looked(begun()), again = begun(stored(it.storage)); assert.equal(again.play.phase, 'over'); assert.equal(again.play.canLookBack, true); await looked(again); assert.deepEqual(again.play.review?.points.map(({better}) => moveText(better)), it.play.review?.points.map(({better}) => moveText(better))); });

test('what can be asked about is what the end of the game brought up', async () => {
  // Dark castles last, and light has long lost its queen.
  const game = ended('e2e4 e7e5 d1h5 g8f6 a2a3 f6h5 a3a4 f8e7 b2b3 e8g8'), {terms} = begun(game).play; assert.ok(terms.length); const {play} = await looked(begun(game)); assert.ok(play.review?.points.length); assert.deepEqual(play.terms, terms); play.closeReview(); assert.deepEqual(play.terms, terms);
});

// ——— The panel ———

const at = (p: ReturnType<typeof open>) => p.page.activeElement === p.surface ? 'the board' : p.page.activeElement?.textContent;
const words = (p: ReturnType<typeof open>) => p.all(node => node.className === 'chess-swallow').map(node => node.children.map(child => child.children.length ? child.children.map(({textContent}) => textContent).join('') : child.textContent).join(' ')).join();
const pause = () => new Promise(resolve => { setTimeout(resolve, 400); });

test('the panel steps through it and keeps the focus where it helps', async () => {
  const p = open(ended()); assert.deepEqual(p.buttons(), ['Dive', 'Fold the box', 'Look back', 'Set up again', 'Ask the swallow']); p.find('Look back').focus(); p.press('Look back', 0);
  assert.deepEqual(p.buttons(), ['Dive', 'Fold the box', 'Never mind']); assert.equal(at(p), 'Never mind'); assert.equal(p.title(), 'Let me look…'); assert.match(words(p), /I'm going back over your game\./); await finish(p.it.crew);
  const {points} = required(p.play.review, 'a look back'); assert.deepEqual(p.buttons().slice(2), ['Next', 'That\'s enough']); assert.equal(at(p), 'Next'); assert.equal(words(p), `One of two, at move ${points[0].ply / 2 + 1} ${points[0].title} ${points[0].ledTo} I'd have played: ${points[0].instead}`); assert.ok(!p.it.said.some(line => line.includes(points[0].title)), 'nor is it read out a second time');
  // The group round the focus goes by the number, so that the words aren't read twice.
  const [card] = p.all(node => /^chess-card/.test(node.className ?? '')); assert.equal(card.attributes['aria-labelledby'], 'swallow-label'); assert.match(card.className ?? '', / review$/);
  await pause(); p.press('Next', 0); assert.deepEqual(p.buttons().slice(2), ['Previous', 'Thank you']); assert.equal(at(p), 'Thank you', 'there is nothing more to go on to'); assert.match(words(p), /^Two of two/);
  await pause(); p.find('Previous').focus(); p.press('Previous', 0); assert.equal(at(p), 'Next'); await pause(); p.press('Next', 0); await pause(); p.press('Thank you', 0); assert.equal(p.play.phase, 'over'); assert.equal(at(p), 'Look back'); assert.equal(p.title(), 'The game is over'); assert.equal(p.text().match(/One of two|Two of two/), null);
});

test('the choices keep one order from the end of the game on', async () => {
  const p = open(kept('a2a3 a7a6 f2f3 e7e5'), 'd8h4'), order = ['Look back', 'Set up again', 'Take back', 'Ask the swallow']; p.press('Carry on'); p.it.move('g2g4'); p.it.crew.answer(); await p.it.wait(4000); assert.equal(p.play.phase, 'over'); assert.deepEqual(p.buttons().slice(2), order);
  p.press('Look back'); await finish(p.it.crew); p.play.closeReview(); assert.deepEqual(p.buttons().slice(2), order); p.press('Take back'); assert.equal(p.play.phase, 'yours'); assert.ok(p.buttons().includes('Take back'));
});

test('no press answers what it wasn\'t meant for', async () => {
  const p = open(ended()); p.press('Look back'); p.press('Never mind', 2); assert.equal(p.play.review?.looking, true, 'the second click of a double click'); await finish(p.it.crew); await pause();
  // Next has gone, and something else has come to where it was.
  p.press('Next'); p.press('Previous', 2); p.press('Previous'); p.press('Thank you'); assert.equal(p.play.review?.at, 1); await pause(); p.press('Previous'); assert.equal(p.play.review?.at, 0);
  // A key that is held down presses nothing more.
  await pause(); p.press('Next', 0); const key = Object.assign(new Event('keydown', {cancelable: true}), {key: 'Enter', repeat: true}); p.find('Thank you').dispatchEvent(key); assert.equal(key.defaultPrevented, true);
  // What stops the search is another button than what closes the look back, so a press that was begun on the one can't end on the other.
  const q = open(ended()); q.press('Look back'); const stop = q.find('Never mind'); await finish(q.it.crew); assert.equal(q.root.contains(stop), false); assert.notEqual(q.find('That\'s enough'), stop);
});

test('Escape closes it, and whoever is beside a piece comes up first', async () => {
  const p = open(ended()); p.press('Look back'); assert.equal(p.panel.back(), true); assert.equal(p.play.phase, 'over'); assert.equal(p.panel.back(), false);
  await pause(); p.dive('beside'); p.press('Look back'); assert.equal(p.acts.at(-1), 'rise'); await finish(p.it.crew); p.acts.length = 0; await pause(); p.press('Next'); assert.deepEqual(p.acts, ['rise']); assert.equal(p.panel.back(), true); assert.equal(p.play.phase, 'over'); assert.equal(p.title(), 'The game is over');
});

test('a game with nothing amiss is told so, and one that can\'t be seen', async () => {
  const p = open(kept('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7')); p.press('Look back'); await finish(p.it.crew); assert.equal(words(p), 'Looking back I didn\'t see anything go badly wrong.'); assert.deepEqual(p.buttons().slice(2), ['Thank you']); assert.equal(p.play.moves.length, 7);
  const q = open(ended()); q.press('Look back'); q.it.crew.fail(new Error('gone')); await q.it.wait(50); assert.match(words(q), /I can't tell I can't see clearly just now\. The game is as you left it, and you can ask me again\./); q.press('Thank you'); assert.ok(q.buttons().includes('Look back'));
});

test('the board marks the move that was made, and points out the better one', async t => {
  const {page} = open(), it = begun(), island = createIsland(THREE, {tier: 'plain', textures: PLAIN}), pieces = createPieces(THREE, {textures: PLAIN}), view = new BoardView({reduced: true}); let marks: Marks | null = null;
  const surface = Object.assign(new EventTarget(), {ownerDocument: page, style: {cursor: ''}, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({left: 0, top: 0}), matches: () => false, focus() {}});
  const board = chessTable(THREE, {play: it.play, view, surface, panel: Object.assign(page.createElement('section'), {id: 'chess-panel'}), island: {...island, mark(shown) { marks = shown; }}, pieces, now: () => it.time, say() {}, leave() {}});
  t.after(() => { board.dispose(); island.dispose(); pieces.dispose(); });
  const last = () => { board.follow(); return marks?.last; }; assert.deepEqual(last(), [square('d8'), square('e7')]); await looked(it);
  assert.deepEqual(last(), [square('a2'), square('a3')]); assert.ok(it.play.saying?.arrow); assert.notDeepEqual([it.play.saying.arrow.from, it.play.saying.arrow.to], last()); assert.ok(marks); it.play.reviewStep(1); assert.deepEqual(last(), [square('e5'), square('e7')]);
  it.play.closeReview(); assert.deepEqual(last(), [square('d8'), square('e7')]);
});
