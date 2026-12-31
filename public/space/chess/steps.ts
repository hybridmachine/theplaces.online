// The chess world is made while its visitor still stands in the cabin, so everything slow about it is a generator that stops often enough to
// let the cabin be drawn. Each cleans up after itself if it is never taken up again.

/** The whole of it at once, for whoever has no frames to keep up. */
export function toTheEnd<T>(steps: Iterator<void, T>): T {
  let result; do result = steps.next(); while (!result.done);
  return result.value;
}
