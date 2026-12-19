/**
 * "{name} is now your parish" (DESIGN-1.1 §6.1, §9.1-4): Make this my parish (on the
 * parish's page) notes it here and goes to the Parish tab; the tab focuses the parish's
 * heading first and then says it, so the two never cut each other off.
 */
let pending: { id: string; name: string } | null = null;

export function noteNowYours(id: string, name: string): void {
  pending = { id, name };
}

/** The name to say for parish `id`, once (null when nothing waits for it). */
export function takeNowYours(id: string): string | null {
  if (!pending || pending.id !== id) return null;
  const { name } = pending;
  pending = null;
  return name;
}

/** Whether "{name} is now your parish" waits to be said for parish `id` (nothing is taken). */
export function waitsNowYours(id: string): boolean {
  return pending?.id === id;
}
