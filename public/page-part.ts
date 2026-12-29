// A part of the page that goes with something the view loads late. It is loaded then, and told of every frame from there on.
/** Keeps one such part. A file that won't load is asked for again after 2, 4, 8 and 16 s. The same address will do: a browser keeps no
 * import that failed. A part that throws as it is made would only throw again, and may have begun to listen to the page, so it is made once. */
export function part<M>(wanted: () => unknown, load: () => Promise<M>, make: (module: M) => {sync(): void}, clock = () => performance.now()) {
  let made: {sync(): void} | null = null, pause = 2000, next = 0;
  const lost = (error: unknown) => { console.warn('Part of the page is unavailable.', error); };
  return () => {
    if (made) made.sync();
    else if (clock() >= next && wanted()) {
      next = Infinity;
      load().then(module => {
        try { made = make(module); } catch (error) { lost(error); }
      }, error => {
        lost(error);
        if (pause <= 16000) next = clock() + pause;
        pause *= 2;
      });
    }
  };
}
