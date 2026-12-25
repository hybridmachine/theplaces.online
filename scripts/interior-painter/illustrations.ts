export interface StarChart {
  title: string;
  constellations: {pts: number[][]; lines: [number, number][]}[];
  milkyAngle: number;
}

export type Butterfly = {
  name: string;
  inner: string;
  mid: string;
  edge: string;
  vein: string;
  stripe?: boolean;
  tail?: boolean;
} & ({eyespot: true; spotBg: string; spotCore: string} | {eyespot?: false; dots?: string});

export interface Illustrations {
  stormShip: HTMLImageElement;
}
