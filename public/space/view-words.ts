// What the 3D view says about itself: the walking hint, and the accessible description's words for the Old Oak.
import {hasKey} from '../../shared/guards.ts';
import {oakNames, onOakDeck} from '../../shared/oak-rooms.ts';
import type {ViewPose} from './place-memory.ts';

/** How to walk (by tap where the pointer is coarse, else by `keys`), then where walking leads from here. */
export function walkWords({state, oakTreeArt, oakFailed, treehouse, interior, insideFailed}:
  {state: ViewPose; oakTreeArt: unknown; oakFailed: boolean; treehouse: boolean; interior: unknown; insideFailed: boolean}, touch: boolean, keys: string) {
  const indoors = state.place !== 'yard';
  const movement = touch ? `Tap the ${indoors ? 'floor' : 'path'} to walk. Drag to look around.` : keys;
  if (state.place==='ship') return movement+' Follow the blue handrail down to the great cabin. Select a nearby object or its named action. Back or Escape leaves a close view. Return to Sky Room is always available.';
  if (state.place === 'treehouse')
    return movement + (oakTreeArt ? (touch ? ' Tap a tree print to read it.' :
      ' Click a tree print or face it and press Enter to read it.') : '') + (touch ? ' Tap a tread to climb or descend. Tap the entrance door to go outside.' :
      ' Walk onto a stair to climb or descend. Walk forward at the entrance door to go outside.');
  if (oakFailed && !indoors) return movement + ' The Old Oak door is closed. Follow the stair back down to the garden.';
  if (treehouse && !indoors && !oakFailed)
    return movement + (touch ? ' Tap a tread to climb the Old Oak or a door to enter.' : ' Walk up the curved stair behind the Old Oak. Face a door and walk forward to enter.');
  if (!indoors && (!interior || insideFailed)) return movement;
  const door = touch ? 'Tap the front door' : 'Face the front door and walk forward';
  return `${movement} ${door} to ${indoors ? 'leave' : 'enter'}.`;
}

export function oakWords({state, live, oakInside}: {state: ViewPose; live: readonly string[];
  oakInside?: {skipped?: readonly string[]; printDescription?: (at: {surface: string; position: number[]}) => string | null | undefined} | null}) {
  if (state.place === 'treehouse') {
    const id = state.surface;
    if (!id) return '';
    if (id === 'A') return 'Inside the Old Oak, on the curved stair between the Great Fork and the Upper Gallery. ';
    if (/^[B-H]$/.test(id)) return 'Inside the Old Oak, on stair ' + id + '. ';
    const name = hasKey(oakNames,id) ? oakNames[id] : id;
    return 'Inside the Old Oak, in the ' + name + '. ' + (oakInside?.printDescription?.({...state, surface:id}) ?? '') +
      (live.includes('oak-green') ? 'Leaves fill the little window. ' :
        live.includes('oak-knothole') ? 'The slit looks across the grass. ' :
        live.includes('oak-lake') ? (oakInside?.skipped?.includes('table')
          ? 'Tall arches frame the lake beside the stair. '
          : 'Tall arches frame the lake beyond the table, beside the stair. ') :
        live.includes('oak-water') ? 'The south window looks over the lake. ' :
        live.includes('oak-lookout') ? 'A window faces the cottage. ' :
        live.includes('oak-nest') ? 'A low window looks onto the nesting branch. ' :
        (id === '02' || id === '21') && live.includes('oak-canopy') ? 'Tall arched windows rise beside the stair under a canopy of oak ribs. ' :
        onOakDeck(state) && live.includes('oak-canopy') ? 'The deck opens to the sky above the yard. ' : '');
  }
  if (state.surface === 'landing') return 'On the Old Oak landing. ';
  if (state.surface === 'stair') return 'On the curved stair of the Old Oak. ';
  return '';
}
