/** Fail the offline build immediately if a browser cannot provide pixel access. */
export function context2d(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings) {
  const g = canvas.getContext('2d', options);
  if (!g) throw new Error('A 2D canvas is required for asset painting');
  return g;
}
