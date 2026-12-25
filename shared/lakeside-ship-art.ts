// Opaque WebP, linear RGB multipliers. Quarter cells have 32 px gutters on
// the master and 16 px on the reduced export. The teak wraps as one tile.
export const SHIP_ART = Object.freeze({
  version:1, root:'/assets/lakeside-ship-v1/', seed:18050817,
  cells:Object.freeze({
    surfaces:['teak'],
    fittings:['sail','cushion','panel','compass'],
    papers:['log','map','botany','soundings']
  }),
  budget:2_000_000
});
export function shipCell(name: string,u: number,v: number) {
  const i=[...SHIP_ART.cells.fittings,...SHIP_ART.cells.papers].indexOf(name)%4;
  return [(i%2)*.5+(1+30*u)/64,1-Math.floor(i/2)*.5-(1+30*(1-v))/64];
}
export function shipArtPath(slot: string,tier: string) {
  return SHIP_ART.root+slot+(tier==='full'?'':'-small')+'.webp';
}
