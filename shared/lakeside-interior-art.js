const deep = v => Array.isArray(v) ? Object.freeze(v.map(deep)) : v && typeof v === 'object' ? Object.freeze(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]))) : v;

// Dedicated realistic textures for the cabin interior, loaded lazily when approaching the door or starting indoors.
// Separate from SPACE_ART so the exterior yard keeps its oil-painted look and zero bytes load on yard arrival or ?space=0.
export const INTERIOR_ART = deep({
  version: 1, base: '/assets/lakeside-interior-v1/', budgetBytes: 2_500_000, quality: .9,
  // metres: world distance one tile covers
  surfaces: {
    plaster:     {file: 'plaster.webp',     size: 512,  metres: 2.0},
    floorboards: {file: 'floorboards.webp', size: 1024, metres: 1.8},
    wood:        {file: 'wood.webp',        size: 1024, metres: .9},
    porcelain:   {file: 'porcelain.webp',   size: 512,  metres: .5},
    fabric:      {file: 'fabric.webp',      size: 512,  metres: .45},
    rug:         {file: 'rug.webp',         size: 512,  metres: .65},
    hearthstone: {file: 'hearthstone.webp', size: 1024, metres: 1.8},
    metal:       {file: 'metal.webp',       size: 512,  metres: .6},
    wicker:      {file: 'wicker.webp',      size: 512,  metres: .35},
    'wallpaper-stripe':    {file: 'wallpaper-stripe.webp',    size: 512,  metres: .72},
    'wallpaper-botanical': {file: 'wallpaper-botanical.webp', size: 1024, metres: .92},
    'wallpaper-sprig':     {file: 'wallpaper-sprig.webp',     size: 512,  metres: .68},
    'wallpaper-trellis':   {file: 'wallpaper-trellis.webp',   size: 512,  metres: .64},
    'explorer-atlas':      {file: 'explorer-atlas.webp',      size: 2048, metres: 1.0, clamp: true, rev: 2},
  },
});

// One entry per file: {slot, file, width, height, alpha}. All interior surfaces are opaque seamless tiles.
export function interiorArtFiles(art = INTERIOR_ART) {
  return Object.entries(art.surfaces).map(([slot, s]) => ({slot, file: s.file, width: s.size, height: s.size, alpha: false}));
}
