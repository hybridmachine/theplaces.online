import assert from 'node:assert/strict';
import type {Game} from '../shared/chess/game.ts';
import {LOOK, closingOf, positionsOf, turningPoints} from '../shared/chess/look-back.ts';
import {search, type Line} from '../shared/chess/search.ts';
import {faultsOf} from './chess-look-back-oracle.ts';

/** The whole of it, as the page and the worker do it between them. */
export const searched = (game: Game, nodes = LOOK.nodes) => {
  const found: {before: Line[]; after: Line[]} = {before: [], after: []};
  for (const {board, history} of positionsOf(game)) found[board.turn ? 'after' : 'before'].push(search(board, {nodes, history}).lines[0]);
  return found;
};
export const looked = (game: Game, nodes = LOOK.nodes) => {
  const found = searched(game, nodes);
  const points = turningPoints(game, found.before, found.after); assert.deepEqual(faultsOf(game, points), []); return {...found, points, end: closingOf(game, found.before, found.after)};
};
