// The museum object number identifies the offline JPEG. Coordinates in pixels from the top left.
// The surrounding paper extends through the gutter so adjacent works never share a painted edge.
export const PICTURE_SIZE = 2048;
export const FRAME_WIDTH = .032;
const cell = (x: number, y: number, width: number, height: number, object: number, frame: 'darkOak' | 'oak' | 'walnut', title: string) => {
  const inset = 10, left = x + inset, top = y + inset, w = width - 2 * inset, h = height - 2 * inset;
  const uv = Object.freeze([left / PICTURE_SIZE, 1 - (top + h) / PICTURE_SIZE, (left + w) / PICTURE_SIZE, 1 - top / PICTURE_SIZE]);
  return Object.freeze({object, frame, title, left, top, w, h, uv});
};
const landscape = (i: number, ...args: [number, 'darkOak' | 'oak' | 'walnut', string]) => cell(i % 4 * 512, Math.floor(i / 4) * 352, 512, 352, ...args);
const portrait = (i: number, ...args: [number, 'darkOak' | 'oak' | 'walnut', string]) => cell(i % 5 * 400, 1056 + Math.floor(i / 5) * 496, 400, 496, ...args);

export const PICTURES = Object.freeze({
  'picture-1': landscape(0, 11311, 'darkOak', 'Lake George'),
  'picture-2': landscape(1, 11227, 'darkOak', 'Autumn Oaks'),
  'picture-3': landscape(2, 11112, 'darkOak', 'Camp Fire'),
  'picture-stair-low': portrait(0, 291516, 'oak', 'Dictyota atomaria'),
  'picture-stair-high': portrait(1, 291568, 'oak', 'Dictyota atomaria'),
  'picture-sink': landscape(3, 435883, 'darkOak', 'Still Life with Apples and Pears'),
  'picture-4': portrait(2, 436293, 'darkOak', 'Still Life with Flowers and Fruit'),
  'picture-5': portrait(3, 436961, 'darkOak', 'Peonies'),
  'picture-study': portrait(4, 286511, 'walnut', 'Lower Yosemite Falls'),
  'picture-study-river': portrait(5, 286513, 'walnut', 'Cape Horn, Columbia River, Oregon'),
  'picture-passage': portrait(6, 11052, 'darkOak', 'Hummingbird and Passionflowers'),
  'picture-master-1': landscape(4, 11234, 'darkOak', 'Spring Blossoms, Montclair, New Jersey'),
  'picture-master-2': landscape(5, 11051, 'darkOak', 'Hummingbird and Apple Blossoms'),
  'picture-master-orchard': portrait(7, 436527, 'darkOak', 'The Flowering Orchard'),
  'picture-landing': landscape(6, 17053, 'oak', 'Boys in a Dory'),
  'picture-landing-boats': landscape(7, 11120, 'oak', 'Fishing Boats, Key West'),
  'picture-nook-moon': portrait(8, 262301, 'walnut', 'The Moon'),
  'picture-nook-pole': portrait(9, 267137, 'walnut', 'Lunar Photograph, South Pole'),
  'picture-bed2': landscape(8, 36528, 'oak', 'Sunset, Seta, Lake Biwa'),
  'picture-bed2-snow': landscape(9, 36533, 'oak', 'Evening Snow on Hira, Lake Biwa'),
  'picture-bed3': landscape(10, 36490, 'oak', 'South Wind, Clear Sky (Red Fuji)'),
  'picture-bed3-storm': landscape(11, 36492, 'oak', 'Storm below Mount Fuji'),
});
