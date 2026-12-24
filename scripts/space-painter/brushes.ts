export type Random = () => number;
export type Colour = number[];
export interface Sample {
  pick(): Colour;
  mean: Colour;
}
export type Palette = Record<string, Sample>;

export interface Dab {
  len: number;
  width: number;
  color: Colour;
  angle?: number;
  alpha?: number;
  bend?: number;
  bristles?: number;
  ridge?: number;
  taper?: number;
}

export interface Stone {
  round: number;
  sides: number[];
  moss?: boolean;
}
export interface Courses {
  mortar: Colour;
  course: number[];
  length: number[];
  gap: number[];
  round: number;
  sides?: number[];
  moss?: number;
}

export interface Blade {
  len: number;
  lean: number;
  width: number;
  color: Colour;
  curl?: number;
  rib?: boolean;
}

interface Lobe {
  x: number;
  y: number;
  rad: number;
  rx?: number;
  column?: boolean;
}
export interface Branch extends Lobe {
  parent: Branch | null;
}
export interface Leaves {
  lobes: Lobe[];
  holes?: number[][];
  floor?: number;
  count: number;
  leaf: number[];
  rosette?: boolean;
  light: Sample;
  mid: Sample;
  dark: Sample;
  contrast: number;
  calm?: number;
  taper?: number;
}
