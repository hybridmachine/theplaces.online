import {required} from '../../shared/guards.ts';
import type {Texture} from 'three';

export interface InteriorManifest {
  base: string;
  surfaces: Record<string, {file: string; size: number; v?: string; clamp?: boolean; lazy?: boolean}>;
}

export interface InteriorArt {
  surfaces: Record<string, Texture>;
  dispose(): void;
}
import {INTERIOR_ART, interiorArtFiles} from '../../shared/lakeside-interior-art.ts';

function makeTexture(THREE: typeof import('three'), renderer: Pick<import('three').WebGLRenderer, 'capabilities'> | null | undefined, art: InteriorManifest, image: HTMLImageElement, {slot}: {slot: string}) {
  const anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
  const t = new THREE.Texture(image);
  t.name = `interior-${slot}`; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = anisotropy;
  const wrap = art.surfaces?.[slot]?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapS = t.wrapT = wrap;
  t.needsUpdate = true;
  return t;
}

function surfaceUrl(art: InteriorManifest, file: {file: string; slot: string; width: number}) {
  const surface = art.surfaces?.[file.slot];
  const tag = surface?.v ?? `${file.width}`;
  return `${art.base}${file.file}?v=${tag}`;
}

/** Loads a single interior texture slot on demand (e.g. lazy `explorer-atlas` when approaching the stairs or upstairs). */
export function loadInteriorSurface(THREE: typeof import('three'), renderer: Pick<import('three').WebGLRenderer, 'capabilities'> | null | undefined, slot: string, art: InteriorManifest = INTERIOR_ART, {timeoutMs = 10000} = {}) {
  const file = interiorArtFiles(art).find(f => f.slot === slot);
  if (!file) return Promise.reject(new Error(`Unknown interior art slot: ${slot}`));
  let settled = false;
  return new Promise<import('three').Texture>((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      image.onload = image.onerror = null; image.src = '';
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error(`${file.file} did not load within ${timeoutMs} ms`)), timeoutMs);
    image.onload = () => {
      if (settled) return;
      if (image.naturalWidth !== file.width || image.naturalHeight !== file.height)
        return fail(new Error(`${file.file} is ${image.naturalWidth} × ${image.naturalHeight}, expected ${file.width} × ${file.height}`));
      settled = true; clearTimeout(timer);
      resolve(makeTexture(THREE, renderer, art, image, file));
    };
    image.onerror = () => fail(new Error(`${file.file} could not be loaded`));
    image.src = surfaceUrl(art, file);
  });
}

// Loads the cabin interior's core realistic surface bundle as repeating sRGB three textures with mipmaps and anisotropy.
// Slots marked `lazy: true` (such as the upstairs-only `explorer-atlas`) are skipped unless `includeLazy` is set so
// ground-floor visitors avoid downloading or uploading their bytes/VRAM. Rejects when any file fails to load, decodes to
// the wrong size, or the bundle exceeds `timeoutMs`; any textures made before failure are disposed.
export function loadInteriorArt(THREE: typeof import('three'), renderer: Pick<import('three').WebGLRenderer, 'capabilities'> | null | undefined, art: InteriorManifest = INTERIOR_ART, {timeoutMs = 10000, includeLazy = false} = {}) {
  const files = interiorArtFiles(art).filter(f => includeLazy || !art.surfaces?.[f.slot]?.lazy);
  const made = new Map<string, Texture>(), images: HTMLImageElement[] = [];
  let settled = false;
  const disposeAll = () => { for (const t of made.values()) t.dispose(); made.clear(); };
  return new Promise<InteriorArt>((resolve, reject) => {
    const fail = (error: unknown) => {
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
        made.set(file.slot, makeTexture(THREE, renderer, art, image, file));
        if (--left) return;
        settled = true; clearTimeout(timer);
        const surfaces = Object.fromEntries(files.map(f => [f.slot, required(made.get(f.slot), f.slot)]));
        resolve({surfaces, dispose: disposeAll});
      };
      image.onerror = () => fail(new Error(`${file.file} could not be loaded`));
      image.src = surfaceUrl(art, file);
    }
  });
}
