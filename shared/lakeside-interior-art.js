import {PICTURE_SIZE} from './lakeside-pictures.js';

const deep = v => Array.isArray(v) ? Object.freeze(v.map(deep)) : v && typeof v === 'object' ? Object.freeze(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]))) : v;

// Dedicated realistic textures for the cabin interior, loaded lazily when approaching the door or starting indoors.
// Separate from SPACE_ART so the exterior yard keeps its oil-painted look and zero bytes load on yard arrival or ?space=0.
export const INTERIOR_ART = deep({
  version: 1, base: '/assets/lakeside-interior-v1/', budgetBytes: 2_500_000, quality: .9,
  // metres: world distance one tile covers; v: 8-char sha256 cache-bust tag pinned against export.json; lazy: loaded on demand.
  surfaces: {
    plaster:     {file: 'plaster.webp',     size: 512,  metres: 2.0,  v: '452bb1c3'},
    floorboards: {file: 'floorboards.webp', size: 1024, metres: 1.8,  v: '7af525f2'},
    wood:        {file: 'wood.webp',        size: 1024, metres: .9,   v: '86f0380e'},
    porcelain:   {file: 'porcelain.webp',   size: 512,  metres: .5,   v: '654c5c5b'},
    fabric:      {file: 'fabric.webp',      size: 512,  metres: .45,  v: '34d506eb'},
    rug:         {file: 'rug.webp',         size: 512,  metres: .65,  v: 'ce7c6c3f'},
    hearthstone: {file: 'hearthstone.webp', size: 1024, metres: 1.8,  v: '6d8089f0'},
    metal:       {file: 'metal.webp',       size: 512,  metres: .6,   v: '68f184b8'},
    wicker:      {file: 'wicker.webp',      size: 512,  metres: .35,  v: '828f9183'},
    'wallpaper-stripe':    {file: 'wallpaper-stripe.webp',    size: 512,  metres: .72, v: '57182c3b'},
    'wallpaper-botanical': {file: 'wallpaper-botanical.webp', size: 1024, metres: .92, v: '60659e52'},
    'wallpaper-sprig':     {file: 'wallpaper-sprig.webp',     size: 512,  metres: .68, v: 'a1cf5c89'},
    'wallpaper-trellis':   {file: 'wallpaper-trellis.webp',   size: 512,  metres: .64, v: '7eac62b9'},
    'wall-art': {file: 'wall-art.webp', size: PICTURE_SIZE, quality: .82, metres: 1, v: 'd4a9b0f3', clamp: true, lazy: true},
    'explorer-atlas':      {file: 'explorer-atlas.webp',      size: 2048, metres: 1.0, v: 'df08eda4', clamp: true, lazy: true},
  },
});

// One entry per file: {slot, file, width, height, alpha}. All files are opaque. Atlases clamp at their edges and tiles repeat.
export function interiorArtFiles(art = INTERIOR_ART) {
  return Object.entries(art.surfaces).map(([slot, s]) => ({slot, file: s.file, width: s.size, height: s.height ?? s.size, alpha: false}));
}
