// The light each room of the Old Oak is given: which lamps, what glass and how much shade whatever stands in it is weighed by. One
// place says so for all that is built into a room and for anything that is put there afterwards.
import type {BufferGeometry} from 'three';
import {FORK, entrance, flightA, oakFittings, oakFlights, outdoors, type OakRoom} from '../../shared/oak-rooms.ts';
import {OAK_PANES} from '../../shared/window-views.ts';
import {heartLights} from './oak-heartwood.ts';

export interface RoomLight {
  readonly lamps: readonly (readonly number[])[];
  readonly pane: typeof OAK_PANES[keyof typeof OAK_PANES] | null | undefined;
  readonly dim: boolean;
}
/** The lamps of the Entrance Hall and the Great Fork, which the gallery above shares. */
export const hallLamps: RoomLight['lamps'] = [[entrance.x, -8.76, 6.82], [entrance.x, -5.2, 6.95], [0, -2.61, 6.59], [...oakFittings.table.slice(0,2), 7.12], [-5, .92, 6.48], [flightA.x, 3.75, 9.95], [0, 4.9, 6.54]];
export const hallLight: RoomLight = {lamps: hallLamps, pane: null, dim: false};
/** The Heartwood's shaft, its landings and the alcoves off it. */
export const heartLight: RoomLight = {lamps: heartLights, pane: null, dim: true};

/** What no lamp reaches: the open decks, and whatever is built before a room's own lamp hangs there. */
export const lampless: RoomLight = {lamps: [], pane: null, dim: false};

export function lightOf(room: OakRoom): RoomLight {
  const {id, base, top, connector, bounds: [w, e, s, n]} = room, x = (w + e) / 2, y = (s + n) / 2;
  if (outdoors(room)) return id === '16' ? {...lampless, lamps: [[x, y, base + 2.55]]} : lampless;
  if (id === '01' || id === '02' || id === '21') return hallLight;
  // Beside a flight that goes up from here, not under it.
  const up = connector ? undefined : oakFlights.find(f => f.from === id);
  return {lamps: connector ? [] : [[up?.ns ? w + .86 : x, up && !up.ns ? s + .65 : y, Math.min(top - .2, base + 2.55)]],
    pane: Object.values(OAK_PANES).find(p => p.room === id), dim: id === '08' || id === '09'};
}

const transom = [entrance.x,-10,5.3];
/** Gives every vertex its share of the day, the lamps and their glow, and shades its colour. */
export function weigh(THREE: typeof import('three'), g: BufferGeometry, colour: readonly number[] | null, {lamps, pane, dim}: RoomLight) {
  const {position: p, normal, color: colours} = g.attributes;
  const heart = lamps === heartLights, hall = lamps === hallLamps;
  const weights = new Float32Array(p.count * 4), spill = new Float32Array(p.count * 2);
  const colors = colours ?? new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3);
  const tint = colour ?? [1,1,1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = -p.getZ(i), z = p.getY(i);
    const nx=normal.getX(i), ny=-normal.getZ(i), nz=normal.getY(i);
    // Most lamps are on another turn. Reject these by squared distance
    // before normalising a direction or evaluating the falloff.
    let warmth = 0;
    for (let j=0; j<lamps.length; j++) {
      const lamp=lamps[j], u=lamp[0]-x, v=lamp[1]-y, w=lamp[2]-z;
      const dd=u*u+v*v+w*w;
      if (heart && dd>=4.3*4.3) continue;
      const d=Math.sqrt(dd), facing=Math.max(0,(u*nx+v*ny+w*nz)/(d||1));
      if (heart) warmth+=(lamp[3]??1)*(.4+.6*facing)*(1-d/4.3)**2*(1.18+3/(1+9*dd))/(1+.45*dd);
      else if (hall) warmth+=(.3+.7*facing)/(1+.62*dd);
      else warmth+=(.52+.48*facing)/(1+.18*dd);
    }
    let shade=.84+.15*nz+.08*nx;
    if (heart) {
      weights[4*i]=Math.max(0,Math.min(.18,(z+.6)*.045));
      weights[4*i+1]=.012+warmth;
      weights[4*i+2]=Math.min(1,warmth*.24);
      weights[4*i+3]=1;
      shade*=.57+.43*Math.min(1,warmth*1.8);
    } else {
      const source=pane?.centre ?? (y < -5.5 ? transom : OAK_PANES.lake.centre);
      const u=source[0]-x, v=source[1]-y, w=source[2]-z, dd=u*u+v*v+w*w;
      const facing=Math.max(0,(u*nx+v*ny+w*nz)/(Math.sqrt(dd)||1));
      if (hall) {
        const up=Math.max(0,nz);
        const roof=Math.max(0,1-Math.sqrt(x*x/25+y*y/16))*(.36+.64*up);
        const sideLight=Math.max(0,(x-1)*.085,(y+1)*.072);
        const sky=y < -5.5 ? .17 : .42+roof+sideLight+Math.max(0,z-7)*.09;
        weights[4*i]=sky+1.28*(.3+.7*facing)/(1+.62*dd);
        weights[4*i+1]=.045+warmth*1.6;
        weights[4*i+2]=Math.min(1,warmth*.22);
        shade*=.67+.33*Math.max(up,Math.min(1,Math.abs(z-FORK)*3));
      } else {
        weights[4*i]=(dim ? .16 : .48)+(.52+.48*facing)/(1+.18*dd);
        weights[4*i+1]=(dim ? .12 : .27)+warmth;
        weights[4*i+2]=Math.min(1,warmth*.22);
      }
    }
    for (let j=0;j<3;j++) colors.array[i*3+j]*=shade*tint[j];
    spill[2 * i + 1] = -1;
  }
  g.setAttribute('color', colors);
  g.setAttribute('light', new THREE.BufferAttribute(weights, 4));
  g.setAttribute('spill', new THREE.BufferAttribute(spill, 2));
}
