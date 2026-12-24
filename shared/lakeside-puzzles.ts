// The three jigsaws at the library desk. A seed fixes a puzzle's cut (shared/jigsaw.js), so never change one once released.
// wall is the frame's span along a on the study wall. Frames depend on the visitor, so they stay out of the blueprint.
const freeze = <T>(value: T): T => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

export const PUZZLES = freeze([
  {id: 'cottage',    title: 'The Lakeside Cottage', seed: 1041, ready: true,  wall: [14.72, 15.62]},
  {id: 'sealed-sea', title: 'The Sealed Sea',       seed: 2087, ready: true,  wall: [15.72, 16.62]},
  {id: 'lanterns',   title: 'Lanterns on the Lake', seed: 3119, ready: true,  wall: [16.72, 17.62]},
]);
export const available = () => PUZZLES.filter(p => p.ready);
export const pictureUrl = (id: string, small = false) => `/assets/lakeside-puzzles-v1/${id}${small ? '-small' : ''}.webp?v=1`;
export const FULL = freeze([1672, 941]), SMALL = freeze([836, 470]);
export const DESK_AREA = freeze({centre: [13.78, .45], size: [1.2, .66], top: .75}); // a, d; metres
export const DESK_REACH = 1.2;                                                      // metres from the chair side of the desk
export const FRAME_CENTRE = 1.55;
