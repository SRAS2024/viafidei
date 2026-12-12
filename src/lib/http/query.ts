/**
 * A whole number named in an address, kept between `min` and `max`; `fallback` where there is
 * none. The database refuses a fraction, and any number too large for it, as an error.
 */
export function wholeNumberParam(
  raw: string | null,
  { fallback, min, max }: { fallback: number; min: number; max: number },
): number {
  const n = Math.trunc(Number(raw));
  return n ? Math.min(Math.max(n, min), max) : fallback;
}
