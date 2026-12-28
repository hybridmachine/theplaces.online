// A small drawing of each object for its row in the bag: ink outlines and a light wash, as on the visitor's map. Everything is a
// presentation attribute, since the site's policy allows no inline styles.
import type {MementoId} from '../shared/mementos.ts';

const INK = '#2f4038', PAPER = '#f8f3e4', WASH = '#ebd9b5', BRASS = '#e0c480', WOOD = '#c4a87c', RED = '#d08a74', BLUE = '#a3b7bf', GLASS = '#ccd8d2', COPPER = '#dca582', LEAF = '#b4c398';
const line = (d: string, wide = 1.6) => `<path d="${d}" fill="none" stroke-width="${wide}"/>`;
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const blot = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`;

const DRAWINGS: Readonly<Record<MementoId, string>> = {
  brush: shape('M43 4C45 6 44 8 42 10L24 30L18 24L38 5C40 3 42 3 43 4Z', RED) + shape('M24 30L18 24L14 28L20 34Z', GLASS) + shape('M14 28L20 34C19 40 12 43 4 44C7 38 7 31 14 28Z', WASH) + blot('M10 36L13 40C10 42 7 43.4 4 44C5.6 41 6 38.6 7 36Z', INK),
  stone: shape('M5 29C4 20 13 13 25 13C37 13 44 19 43 28C42 36 33 38 22 38C12 38 6 36 5 29Z', BLUE) + blot('M27 13.6L32 14.2C25 21 20 29 18 37.4L13.6 36.8C16 27.6 20.6 19.6 27 13.6Z', PAPER) + line('M27 14C20.6 20 16 28 13.6 36.4M32 14.6C25 21 20 29 18 37'),
  seeds: shape('M10 6L37 4L39 42L12 44Z', PAPER) + shape('M10 6L37 4L37.5 11L10.5 13Z', LEAF) + shape('M20 24C22 21 28 21 30 23.4C30 29 27.6 34 25.6 38C22.6 34.4 20.4 29.6 20 24Z', COPPER) + line('M25 22L20.6 17M25 22L25.4 16M25 22L30 17'),
  candlestick: shape('M20 5H27V20H20Z', PAPER) + line('M23.5 5V2') + shape('M16 20H31L27 25V33H20V25Z', BRASS) + `<circle cx="40" cy="35" r="4" fill="none" stroke-width="1.6"/>` + shape('M5 33H37C36 40 31 43 21 43C11 43 6 40 5 33Z', BRASS),
  glasses: disc(13, 28, 9, GLASS) + disc(35, 28, 9, GLASS) + line('M21.6 25.6C23 23.6 25 23.6 26.4 25.6', 2.4) + line('M4.6 25L3 17C3 14 5 13 7 14M43.4 25L45 17C45 14 43 13 41 14', 2.4) + line('M9 28C9 26 10.4 24.4 12.4 24M31 28C31 26 32.4 24.4 34.4 24'),
  compass: shape('M21 7C21 3.6 27 3.6 27 7L26 11H22Z', BRASS) + disc(24, 28, 17, BRASS) + disc(24, 28, 12, PAPER) + blot('M31 20L26.4 30.4L21.6 25.6Z', RED) + blot('M17 36L26.4 30.4L21.6 25.6Z', INK) + line('M24 17.6V19.4M24 36.6V38.4M13.6 28H15.4M32.6 28H34.4'),
  bell: shape('M20.4 18C21.4 14 18.6 11 20 7C21 3.4 27 3.4 28 7C29.4 11 26.6 14 27.6 18Z', WOOD) + shape('M20 18H28C33 21 32 30 37 37H11C16 30 15 21 20 18Z', BRASS) + shape('M8.6 37H39.4C39.4 41 36 42 24 42C12 42 8.6 41 8.6 37Z', BRASS) + line('M20.6 24C20 28 19 31 17.6 33.4'),
  feather: shape('M8 40C8 26 18 9 43 5C44 18 34 33 15 37Z', PAPER) + blot('M43 5C38 5.8 33.6 7.2 30 9L32.4 23C39 18 43.4 11.4 43 5Z', BLUE) + blot('M22.6 13.4L18 18L21 34.6L26 31.4Z', BLUE) + line('M4 45C12 32 22 21 38 9M8 40C8 26 18 9 43 5C44 18 34 33 15 37'),
  boat: shape('M22 6V32H6C13 25 19 16 22 6Z', PAPER) + shape('M26 11C30 18 35 26 41 32H26Z', PAPER) + line('M24 3V36', 2.2) + shape('M3 35H45C43 41 39 44 34 44H13C8 44 5 41 3 35Z', RED) + line('M5 39H42.6'),
  lantern: `<circle cx="24" cy="6.4" r="3.6" fill="none" stroke-width="1.6"/>` + shape('M18 10H30L38 20H10Z', COPPER) + shape('M13 20H35V40H13Z', PAPER) + shape('M21 29H27V40H21Z', WASH) + shape('M24 22C26 25 26 28 24 28C22 28 22 25 24 22Z', BRASS) + shape('M10 40H38V45H10Z', COPPER) + line('M13 20V40M35 20V40', 2.6),
  acorn: shape('M10 21C10 34 18 38 24 45C30 38 38 34 38 21Z', BRASS) + shape('M6 21C6 12 15 9 24 9C33 9 42 12 42 21C42 23 40 23.6 38 23.6H10C8 23.6 6 23 6 21Z', WOOD) + line('M24 9C24 6 25 4 28 3', 2.6) + line('M13 23L21 9.6M22 23.4L31 10.4M31 23.4L38 14M12 13L20 23M20 9.6L30 23.4M30 10L39 21', 1.3),
  rope: `<path d="M5 41L17 27C10 14 18 6 25 6C33 6 38 15 31 27L43 41" fill="none" stroke-width="8.4"/><path d="M5 41L17 27C10 14 18 6 25 6C33 6 38 15 31 27L43 41" fill="none" stroke="${WASH}" stroke-width="5"/>` +
    shape('M14.6 24C18 20.6 30 20.6 33.4 24C35.4 28 34.4 32 32 33.6C28 35.6 20 35.6 16 33.6C13.6 32 12.6 28 14.6 24Z', WASH) + line('M20 21.8C18.6 25.6 18.6 30 20.4 34.8M27.6 21.8C26.2 25.6 26.2 30 28 34.8M8 34L11.6 37.2M40 34L36.4 37.2'),
};

export const smallDrawing = (id: MementoId): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><g stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${DRAWINGS[id]}</g></svg>`;
