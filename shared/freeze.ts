/** Copy plain scene data recursively so authored tables cannot be mutated through a nested alias. */
export function freezeCopy<T>(value: T): T {
  if (Array.isArray(value)) return Object.freeze(value.map(freezeCopy)) as T;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [key, freezeCopy(item)]);
    return Object.freeze(Object.fromEntries(entries)) as T;
  }
  return value;
}
