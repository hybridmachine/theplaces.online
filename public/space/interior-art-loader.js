import {INTERIOR_ART, interiorArtFiles} from '../../shared/lakeside-interior-art.js';

// Loads the cabin interior's realistic surface bundle as repeating sRGB three textures with mipmaps and anisotropy.
// Rejects when any file fails to load, decodes to the wrong size, or the bundle exceeds `timeoutMs`; any textures made
// before failure are disposed. Uses the browser's image decoder; three is passed in.
export function loadInteriorArt(THREE, renderer, art = INTERIOR_ART, {timeoutMs = 10000} = {}) {
  const files = interiorArtFiles(art), made = new Map(), images = [];
  const anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
  let settled = false;
  const disposeAll = () => { for (const t of made.values()) t.dispose(); made.clear(); };
  const texture = (image, {slot}) => {
    const t = new THREE.Texture(image);
    t.name = `interior-${slot}`; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = anisotropy;
    const wrap = art.surfaces?.[slot]?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.wrapS = t.wrapT = wrap;
    t.needsUpdate = true;
    return t;
  };
  return new Promise((resolve, reject) => {
    const fail = error => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      for (const image of images) { image.onload = image.onerror = null; image.src = ''; }
      disposeAll(); reject(error);
    };
    const timer = setTimeout(() => fail(new Error(`The cabin's interior textures did not load within ${timeoutMs} ms`)), timeoutMs);
    let left = files.length;
    if (!left) { settled = true; clearTimeout(timer); resolve({surfaces: {}, dispose: disposeAll}); return; }
    for (const file of files) {
      const image = new Image(); images.push(image);
      image.decoding = 'async';
      image.onload = () => {
        if (settled) return;
        if (image.naturalWidth !== file.width || image.naturalHeight !== file.height)
          return fail(new Error(`${file.file} is ${image.naturalWidth} × ${image.naturalHeight}, expected ${file.width} × ${file.height}`));
        made.set(file.slot, texture(image, file));
        if (--left) return;
        settled = true; clearTimeout(timer);
        const surfaces = Object.fromEntries(Object.keys(art.surfaces).map(k => [k, made.get(k)]));
        resolve({surfaces, dispose: disposeAll});
      };
      image.onerror = () => fail(new Error(`${file.file} could not be loaded`));
      const surface = art.surfaces?.[file.slot];
      const tag = surface?.rev ? `${surface.rev}-${file.width}` : `${file.width}`;
      image.src = `${art.base}${file.file}?v=${tag}`;
    }
  });
}
