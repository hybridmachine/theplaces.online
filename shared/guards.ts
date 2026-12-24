/** Narrow untrusted JSON before inspecting its fields. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Resolve a required lookup and name the broken invariant if its target is missing. */
export function required<T>(value: T | null | undefined, description: string): T {
  if (value == null) throw new Error('Missing ' + description);
  return value;
}

/** Only own properties can be selected from authored lookup tables. */
export function hasKey<T extends object>(table: T, key: PropertyKey): key is keyof T {
  return Object.hasOwn(table, key);
}

/** World timestamps and counters must retain their exact integer values in JSON. */
export function safeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}
