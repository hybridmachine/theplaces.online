import type {WorldState} from '../shared/world-state.ts';

export interface DescriptionSource {
  world: Pick<WorldState,'epoch'> & Partial<Pick<WorldState,'action'|'bird'|'cottage'|'coincidences'|'environment'>> & {nest?: {materials?: number; stage?:string}};
}
export type Write = (text:string) => void;
export interface PuzzleDescription {
  atTable?: boolean;
  boxes?: number;
  unfinished?: string | null;
  hung?: readonly string[];
}
export interface DescriptionOptions {
  ship?: string;
  /** The captain's chess set, while the visitor is inside its box and it is what is drawn (ChessPage.describe). */
  chess?: string | null;
  oak?: string;
  /** What lies near, from MementoVisit.describe. */
  things?: string;
  scope?: string | null;
  puzzle?: PuzzleDescription | null;
  study?: string | null;
  paused?: boolean;
  disconnected?: boolean;
  staticCottage?: boolean;
  reducedMotion?: boolean;
  birdUnavailable?: boolean;
  coincidenceActive?: boolean;
  room?: string | null;
  lit?: {room?: string; lamp: boolean; fire?: string | null} | null;
  furnished?: boolean;
  pictureTitles?: readonly string[];
  skippedPieces?: readonly string[];
}

import { clockLabel, viewConditions } from '../shared/world.ts';
import {sampleSurface, surfaceDescription, surfaceFixture} from '../shared/surface-weather.ts';
import {cottageDescription} from '../shared/cottage.ts';
import {birdDescription} from '../shared/bird.ts';
import {sampleCoincidence} from '../shared/coincidences.ts';

const list = new Intl.ListFormat('en');

export function sceneText(snapshot: DescriptionSource, now: number, { oak = '', ship = '', chess = null, things = '', scope = null, puzzle = null, study = null, paused = false, disconnected = false, staticCottage = false, reducedMotion = false, birdUnavailable = false, coincidenceActive = false, room = null, lit = null, furnished = false, pictureTitles = [], skippedPieces = [] }: DescriptionOptions = {}) {
  const { calendar, weather } = viewConditions(snapshot.world.epoch, now, study);
  const near = things ? things + ' ' : '';
  // The box covers the cabin, so nothing aboard is claimed. Its moves are read out by the board itself, so the announcement speaks of none.
  if (chess !== null) {
    const announcement = (study ? 'Private light study. ' : '') + 'Inside the captain\'s chess box.' + (paused ? ' View paused.' : '') + (disconnected ? ' Connection lost.' : '');
    return {announcement, description: announcement + ' ' + chess};
  }
  if (ship) {
    const announcement = 'Aboard the Celestial. ' + ship + (/[.!?…]$/.test(ship) ? '' : '.');
    return {announcement, description: announcement + ' ' + near + 'Drag or use arrows to look around. Walk with WASD or tap a clear deck plank or stair tread. Choose a nearby action, or climb by the mainmast. Back or Escape leaves a close view. Return to Sky Room takes you to the pedestal.'};
  }
  if (scope) {
    const status = scope === 'shaded' ? 'The lens is shaded near the sun.' : calendar.period + '. ' + weather.name + '.';
    const announcement = (study ? 'Private light study. ' : '') + 'Through the sky-room telescope. ' + status +
      (paused ? ' View paused.' : '') + (disconnected ? ' Connection lost.' : '');
    return {announcement, description: announcement + ' Drag or use arrow keys to aim. Press Escape or Step back to return to the room.'};
  }
  // The table covers the room, so nothing in the room or beyond its window is claimed.
  if (puzzle?.atTable) {
    const announcement = (study ? 'Private light study. ' : '') + 'At the study desk, leaning over the jigsaw table. ' + calendar.period + '. ' + weather.name + '.' +
      (paused ? ' View paused.' : '') + (disconnected ? ' Connection lost.' : '');
    return {announcement, description: announcement + ' Press Step back to return to the room.'};
  }
  const nest = snapshot.world.nest?.stage === 'built'
    ? 'A completed nest rests in the oak.'
    : `A bird is building a nest in the oak. ${snapshot.world.nest?.materials ?? 0} strands gathered.`;
  const prefix = study ? 'Private light study. ' : '';
  const conditions = `${calendar.season}. ${calendar.period}. ${weather.name}. ${nest}`;
  const surface = surfaceDescription(study ? surfaceFixture(study) : snapshot.world.environment ? sampleSurface(snapshot.world.environment, snapshot.world.epoch, now) : null);
  const cottage=study?'':cottageDescription(snapshot.world.cottage);
  const cottageText=cottage?`${staticCottage?' The cottage is shown as a static painting. Shared cottage state: ':' '}${cottage}`:'';
  const bird=study?'':birdDescription(snapshot.world.bird,snapshot.world.action ?? null,now,{reducedMotion,unavailable:birdUnavailable});
  const ripple=!study&&!reducedMotion&&coincidenceActive&&sampleCoincidence(snapshot.world.coincidences,now)?' A small ripple is spreading on the lake.':'';
  const pictures = furnished && pictureTitles.length
    ? 'The room displays ' + list.format(pictureTitles.map(t => '“' + t + '”')) + '. ' : '';
  return {
    // Indoors the room comes first, then what is lit in it; the announcement keeps to the world's conditions.
    description: `${oak}${room ? `Inside the cabin, in the ${room}. ${furnished ? furnishedText(room, skippedPieces) + puzzleText(room, puzzle, skippedPieces) : ''}${pictures}${litText(lit)}` : ''}${near}${prefix}Year ${calendar.year}, day ${calendar.dayOfYear + 1}, ${clockLabel(calendar.hour)}. ${conditions}${surface ? ` ${surface}` : ''}${cottageText}${bird?` ${bird}`:''}${ripple}${paused ? ' This view is paused.' : ''}`,
    // Keep the exact clock available for inspection without announcing every minute.
    announcement: `${prefix}${conditions}${disconnected ? ' Connection lost; holding the last consistent view.' : ''}`,
  };
}

// What the furniture adds to the room's description (SpaceView.furnished): a fixed clause for each furnished room, nothing elsewhere.
const FURNISHED_TEXT: Record<string,string> = {
  'living room': 'A sofa and two armchairs are drawn up to the fire. ',
  'entry hall': 'Coats hang by the door and the stair climbs ahead. ',
  'kitchen': 'A range stands on the back wall and a table in the middle. ',
  'dining room': 'A table is laid for six by the window. ',
  'study': 'A desk stands at the window; a white cabinet with climbing ivy and moth orchids stands beside bookshelves holding a globe, a microscope and a sextant along the back wall. ',
  'closet passage': 'Wardrobes stand along one wall. ',
  'master bedroom': 'A double bed stands against the back wall, a lamp at each side. ',
  'bathroom': 'A bathtub stands along one wall, a basin and mirror opposite. ',
  'laundry': 'A wash tub and a drying rack stand here. ',
  'pantry': 'Shelves of jars line two walls. ',
  'landing': 'A cushioned seat stands against the front wall above the stair. ',
  'second bedroom': 'A single bed stands under the slope, a lamp beside it and a chest opposite. ',
  'third bedroom': 'A single bed stands under the slope and a desk catches the roof light. ',
  'sky room': 'A daybed and cushions lie under the roof window, a small telescope beside them. A ship in a bottle stands on a display pedestal across the room. A storm-at-sea sailing ship painting, a world map, star charts, a ship\'s wheel, a framed butterfly specimen case, a floor globe, a chart table with a brass armillary sphere, a map chest with a specimen bell jar and an expedition trunk furnish the room. ',
  'library nook': 'Shelves climb to the roof slope around a reading chair and lamp. ',
  'upstairs bathroom': 'A bathtub lies under the eaves and a shower stands in the far corner. ',
  'box room': 'Old trunks and crates are stored here. ',
  'linen cupboard': 'Shelves of folded linen line the walls. ',
};
function studyText(skippedPieces: readonly string[]) {
  const skip = new Set(skippedPieces || []);
  const hasDesk = !skip.has('desk');
  const hasBooks = !skip.has('bookshelf-study-2');
  const hasCabinet = !skip.has('study-cabinet');
  const hasIvy = hasCabinet && !skip.has('study-ivy');
  const hasOrchids = hasCabinet && (!skip.has('study-orchid-white') || !skip.has('study-orchid-purple'));
  const plants = hasIvy && hasOrchids ? ' with climbing ivy and moth orchids'
    : hasIvy ? ' with climbing ivy'
      : hasOrchids ? ' with moth orchids' : '';
  const curios = hasBooks
    ? [!skip.has('study-globe') && 'a globe', !skip.has('study-microscope') && 'a microscope', !skip.has('study-sextant') && 'a sextant'].filter(item => item !== false)
    : [];
  const joinList = (xs: readonly string[]) => xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
  const shelves = curios.length ? `bookshelves holding ${joinList(curios)}` : 'bookshelves';
  if (hasDesk && hasCabinet && hasBooks) return `A desk stands at the window; a white cabinet${plants} stands beside ${shelves} along the back wall. `;
  if (hasDesk && hasBooks) return curios.length ? `A desk stands at the window and ${shelves} stand along the back wall. ` : 'A desk stands at the window and books line the back wall. ';
  if (hasDesk && hasCabinet) return `A desk stands at the window and a white cabinet${plants} stands along the back wall. `;
  if (hasCabinet && hasBooks) return `A white cabinet${plants} stands beside ${shelves} along the back wall. `;
  if (hasDesk) return 'A desk stands at the window. ';
  if (hasBooks) return curios.length ? `Bookshelves holding ${joinList(curios)} stand along the back wall. ` : 'Books line the back wall. ';
  if (hasCabinet) return `A white cabinet${plants} stands along the back wall. `;
  return '';
}
function skyRoomText(skippedPieces: readonly string[]) {
  const skip = new Set(skippedPieces || []);
  const hasBed = !skip.has('daybed');
  const hasScope = !skip.has('telescope');
  const hasPedestal = !skip.has('sky-pedestal');
  const hasShip = hasPedestal && !skip.has('sky-ship-bottle');
  const base = hasBed && hasScope ? 'A daybed and cushions lie under the roof window, a small telescope beside them. '
    : hasBed ? 'A daybed and cushions lie under the roof window. '
      : hasScope ? 'A small telescope stands under the roof window. ' : '';
  const display = hasShip ? 'A ship in a bottle stands on a display pedestal across the room. '
    : hasPedestal ? 'A display pedestal stands across the room. ' : '';
  const hasStorm = !skip.has('sky-storm-painting');
  const hasMap = !skip.has('sky-wall-map-north');
  const hasCharts = !skip.has('sky-chart-south-1') || !skip.has('sky-chart-south-2') || !skip.has('sky-chart-south-3');
  const hasWheel = !skip.has('sky-ships-wheel');
  const hasButterflies = !skip.has('sky-butterfly-case');
  const hasGlobe = !skip.has('sky-floor-globe');
  const hasTable = !skip.has('sky-chart-table');
  const hasArmillary = hasTable && !skip.has('sky-armillary');
  const hasChest = !skip.has('sky-map-chest');
  const hasBellJar = hasChest && !skip.has('sky-bell-jar');
  const hasTrunk = !skip.has('sky-trunk');
  const items = [
    hasStorm && 'a storm-at-sea sailing ship painting',
    hasMap && 'a world map',
    hasCharts && 'star charts',
    hasWheel && "a ship's wheel",
    hasButterflies && 'a framed butterfly specimen case',
    hasGlobe && 'a floor globe',
    hasTable && (hasArmillary ? 'a chart table with a brass armillary sphere' : 'a chart table'),
    hasChest && (hasBellJar ? 'a map chest with a specimen bell jar' : 'a map chest'),
    hasTrunk && 'an expedition trunk',
  ].filter(item => item !== false);
  const joinList = (xs: readonly string[]) => xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const explorer = items.length ? `${cap(joinList(items))} furnish the room. ` : '';
  return `${base}${display}${explorer}`;
}
const furnishedText = (room: string, skippedPieces: readonly string[]) => room === 'study' ? studyText(skippedPieces)
  : room === 'sky room' ? skyRoomText(skippedPieces)
    : (FURNISHED_TEXT[room] ?? '');

// A visitor's own puzzles in the study (SpaceView.puzzlesShown): how many boxes, the title of the one left out, and those framed.
function puzzleText(room: string, puzzle: PuzzleDescription | null, skippedPieces: readonly string[]) {
  if (room !== 'study' || !puzzle || skippedPieces?.includes('desk')) return '';
  const {boxes = 0, unfinished, hung = []} = puzzle, titles = list.format(hung.map(t => '“' + t + '”'));
  return (boxes > 1 ? `${['Two', 'Three'][boxes - 2] ?? 'Several'} puzzle boxes are stacked on the desk. ` : boxes ? 'A puzzle box lies on the desk. ' : '') +
    (unfinished ? `An unfinished jigsaw of “${unfinished}” lies ${boxes > 1 ? 'beside them' : boxes ? 'beside it' : 'on the desk'}. ` : '') +
    (hung.length > 1 ? `Finished jigsaws of ${titles} hang in frames on the front wall. ` : hung.length ? `A finished jigsaw of ${titles} hangs in a frame on the front wall. ` : '');
}
const puzzleKey = ({puzzle}: DescriptionOptions) => puzzle ? [puzzle.atTable, puzzle.boxes, puzzle.unfinished, puzzle.hung?.join('\0')].join('\0') : '';

// What is lit in the room (SpaceView.lit): its lamp, and in the living room the fire.
const FIRE_TEXT: Record<string, string> = {burning: 'the fire is burning', embers: 'the fire\'s embers are glowing', cold: 'the hearth is cold'};
const litText = (lit: DescriptionOptions['lit']) => lit ? `The lamp is ${lit.lamp ? 'lit' : 'out'}${lit.fire && FIRE_TEXT[lit.fire] ? `, and ${FIRE_TEXT[lit.fire]}` : ''}. ` : '';
const litKey = (lit: DescriptionOptions['lit']) => lit ? `${!!lit.lamp} ${lit.fire ?? ''}` : '';
const picturesKey = (options: DescriptionOptions) => options.furnished && options.pictureTitles?.length ? options.pictureTitles.join('\0') : '';

// The label timer and snapshot arrival can run before the frame that starts or
// stops drawing a ripple, that moves the visitor into another room, or that lights
// or puts out the room's lamp or fire. This keeps
// the description in step with what was drawn.
export class SceneDescriber {
  describe: Write;
  announce: Write;
  ripple: boolean | null;
  room: string | null | undefined;
  lit: string | undefined;
  pictures: string | undefined;
  declare ship: string | undefined;
  declare chess: string | null | undefined;
  declare oak: string | undefined;
  declare things: string | undefined;
  declare scope: string | null | undefined;
  declare puzzle: string;

  constructor({describe,announce}: {describe: Write; announce: Write}){this.describe=describe;this.announce=announce;this.ripple=null;this.room=undefined;this.lit=undefined;this.pictures=undefined;}
  update(snapshot: DescriptionSource,now: number,options: DescriptionOptions,{announce=true}={}){
    const {description,announcement}=sceneText(snapshot,now,options);
    this.ship=options.ship;this.chess=options.chess;this.oak=options.oak;this.things=options.things;this.pictures=picturesKey(options);this.scope=options.scope;this.puzzle=puzzleKey(options);this.ripple=!!options.coincidenceActive;this.room=options.room??null;this.lit=litKey(options.lit);this.describe(description);
    if(announce)this.announce(announcement);
  }
  // Call after each frame with the rendered snapshot and its displayed time.
  // The live announcement keeps the cadence of update().
  rendered(snapshot: DescriptionSource,now: number,options: DescriptionOptions){
    if(this.ship===options.ship&&this.chess===options.chess&&this.oak===options.oak&&this.things===options.things&&picturesKey(options)===this.pictures&&options.scope===this.scope&&puzzleKey(options)===this.puzzle&&!!options.coincidenceActive===this.ripple&&(options.room??null)===this.room&&litKey(options.lit)===this.lit)return false;
    this.update(snapshot,now,options,{announce:false});return true;
  }
}
