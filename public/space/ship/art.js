import {SHIP_ART,shipArtPath} from '../../../shared/lakeside-ship-art.js';

// A failed decorative sheet falls back independently. One owner shares
// the wood tile across interior and exterior and releases it once on exit.
export async function loadShipArt(THREE,tier='full',metrics={}) {
  const loader=new THREE.TextureLoader();
  const sheets={};
  await Promise.all(Object.keys(SHIP_ART.cells).map(async slot=>{
    try {
      const map=await loader.loadAsync(shipArtPath(slot,tier));
      const ready=performance.now();
      // Image load may complete before the browser has unpacked the WebP.
      // Keep that work out of the first WebGL upload.
      try { await map.image?.decode?.(); }
      catch { map.dispose(); return; }
      metrics.decode=Math.max(metrics.decode??0,performance.now()-ready);
      if(slot==='surfaces') map.wrapS=map.wrapT=THREE.RepeatWrapping;
      map.anisotropy=4;
      sheets[slot]=map;
    } catch { /* The model, pick bounds and legible log remain available. */ }
  }));
  return {...sheets,dispose(){
    for(const map of Object.values(sheets)) map.dispose();
    for(const key of Object.keys(sheets)) delete sheets[key];
  }};
}
