/** Does every one of these, whatever any of them throws, and then throws the first of that. */
export function finish(jobs: Iterable<() => unknown>) {
  const thrown: unknown[] = [];
  for (const job of jobs) try { job(); } catch (error) { thrown.push(error); }
  if (thrown.length) throw thrown[0];
}
