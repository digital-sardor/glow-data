// Start independent readers on the page transaction together. Return the same named fields
// that the view consumes, including their inferred row types.
export async function readFields<T extends Record<string, unknown>>(fields: T) {
  const pairs = await Promise.all(Object.entries(fields).map(async ([name, value]) => [name, await value]));
  return Object.fromEntries(pairs) as { [K in keyof T]: Awaited<T[K]> };
}
