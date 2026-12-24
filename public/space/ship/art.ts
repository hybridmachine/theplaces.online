import {hasKey} from '../../../shared/guards.ts';
import {SHIP_ART,shipArtPath} from '../../../shared/lakeside-ship-art.ts';

/**
 * A failed decorative sheet falls back independently. One owner shares
 * the wood tile across interior and exterior and releases it once on exit.
 */
export async function loadShipArt(THREE: typeof import('three'),tier='full',metrics: {decode?: number}={}) {
  const loader=new THREE.TextureLoader();
  const sheets: Partial<Record<keyof typeof SHIP_ART.cells, import('three').Texture>> = {};
  async function sheet(path: string) {
    // A decoded <img> may still be unpacked again synchronously in
    // texSubImage2D. Decode directly into an uploadable, flipped bitmap.
    if(typeof createImageBitmap==='function') {
      const response=await fetch(path);
      if(!response.ok) throw Error('Missing ship sheet');
      const data=await response.blob(), start=performance.now();
      try {
        const bitmap=await createImageBitmap(data,{imageOrientation:'flipY',premultiplyAlpha:'none'});
        const map=new THREE.Texture(bitmap);
        map.name=path;
        map.needsUpdate=true;
        metrics.decode=Math.max(metrics.decode??0,performance.now()-start);
        return map;
      } catch { /* Older browsers may only decode WebP as an image. */ }
    }
    const map=await loader.loadAsync(path), start=performance.now();
    try { await map.image?.decode?.(); }
    catch(error) { map.dispose(); throw error; }
    metrics.decode=Math.max(metrics.decode??0,performance.now()-start);
    return map;
  }
  await Promise.all(Object.keys(SHIP_ART.cells).map(async slot=>{
    try {
      const map=await sheet(shipArtPath(slot,tier));
      if(slot==='surfaces') map.wrapS=map.wrapT=THREE.RepeatWrapping;
      map.anisotropy=4;
      if (hasKey(SHIP_ART.cells,slot)) sheets[slot]=map;
    } catch { /* The model, pick bounds and legible log remain available. */ }
  }));
  let full=tier==='full';
  return {
    ...sheets,
    // A visitor can change tier during loading or after boarding. Replace
    // each upload in place so the flat and lit materials keep sharing it.
    reduce() {
      if(!full) return;
      full=false;
      return Promise.all(Object.entries(sheets).map(async ([slot,map])=>{
        let small;
        try {
          small=await sheet(shipArtPath(slot,'light'));
          if(!hasKey(sheets,slot) || sheets[slot]!==map) { small.image.close?.(); return; }
          map.dispose();
          map.image?.close?.();
          map.name=small.name;
          map.image=small.image;
          map.needsUpdate=true;
        } catch { /* Keep the working image if its smaller export fails. */ }
        finally { small?.dispose(); }
      }));
    },
    dispose(){
      full=false;
      for(const map of Object.values(sheets)) { map.dispose(); map.image?.close?.(); }
      for(const key of Object.keys(sheets)) if(hasKey(sheets,key)) delete sheets[key];
    }
  };
}
