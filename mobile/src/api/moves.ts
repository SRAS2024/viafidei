/**
 * Items that live at another address now (docs/api-v1.md §1.3, 1.5): an old slug, or a duplicate
 * merged into the row that was kept. The website answers the old address with a 308 to the new
 * one; the phone follows it by itself, so an answer for another slug than the one asked for is a
 * move too. The client reports each move it sees here (client.ts); what the phone keeps follows
 * it (src/offline/moves.ts). Nothing here knows the stores.
 */

/** Where an item was asked for. */
export type ItemAt = { type: string; slug: string };

/** The item as the new address answers it. */
export type MovedItem = ItemAt & { id: string; title: string; subtitle?: string | null };

export type ItemMove = {
  from: ItemAt;
  to: MovedItem;
  /** The item's whole page, when the answer was one (My parish keeps its address from it). */
  detail: Record<string, unknown> | null;
};

/** `/items/<type>/<slug>` and its offline bundle, `/items/<type>/<slug>/offline`. */
const ITEM_PATH = /^\/items\/([a-z0-9-]+)\/([^/?#]+)(\/offline)?$/i;

const decoded = (segment: string): string => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

/** Pure and tested: the item a path asks for; null for any other path (a list, by-id, …). */
export function itemAt(path: string): ItemAt | null {
  const m = ITEM_PATH.exec(path);
  if (!m || m[1] === "by-id") return null;
  return { type: m[1]!, slug: decoded(m[2]!) };
}

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** The item an answer is: an item page, or the page inside an offline bundle. */
function itemOf(path: string, data: unknown): Record<string, unknown> | null {
  const body = (data ?? null) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return null;
  const page = path.endsWith("/offline") ? body.item : body;
  return page && typeof page === "object" ? (page as Record<string, unknown>) : null;
}

/**
 * Pure and tested: the move an answer shows. `path` is what was asked for, `to` the address that
 * answered (a redirect the phone followed), when it is known. An item answered under another
 * slug or type than the one asked for has moved there.
 */
export function moveIn(path: string, data: unknown, to: string | null = null): ItemMove | null {
  const from = itemAt(path);
  if (!from) return null;
  const page = itemOf(to ?? path, data);
  const type = text(page?.type) ?? (to ? itemAt(to)?.type : null) ?? null;
  const slug = text(page?.slug) ?? (to ? itemAt(to)?.slug : null) ?? null;
  const id = text(page?.id);
  if (!type || !slug || !id || (type === from.type && slug === from.slug)) return null;
  const subtitle = text(page?.subtitle);
  return {
    from,
    to: { id, type, slug, title: text(page?.title) ?? "", ...(subtitle ? { subtitle } : null) },
    detail: path.endsWith("/offline") ? null : page,
  };
}

/** What the website's 308 says in its body: `{ moved: { id, type, slug } }` (§1.3). */
export function movedBody(json: unknown): MovedItem | null {
  const moved = (json as { moved?: Record<string, unknown> } | null | undefined)?.moved;
  const id = text(moved?.id);
  const type = text(moved?.type);
  const slug = text(moved?.slug);
  return id && type && slug ? { id, type, slug, title: "" } : null;
}

/** The path a 308 for `path` points to, from its Location, else from its body; null if neither. */
export function nextPath(
  path: string,
  base: string,
  location: string | null,
  moved: MovedItem | null,
): string | null {
  if (location) {
    const at = location.replace(/^https?:\/\/[^/]+/i, "");
    const prefix = base.replace(/^https?:\/\/[^/]+/i, "");
    const rest = at.startsWith(prefix) ? at.slice(prefix.length) : null;
    const p = rest?.split(/[?#]/)[0];
    if (p && p.startsWith("/")) return p;
  }
  const from = itemAt(path);
  if (!from || !moved) return null;
  const tail = path.endsWith("/offline") ? "/offline" : "";
  return `/items/${moved.type}/${encodeURIComponent(moved.slug)}${tail}`;
}

/** The API path of a full URL under `base`, without its query; null for another place. */
export function pathUnder(base: string, url: string): string | null {
  if (!url.startsWith(base)) return null;
  const p = url.slice(base.length).split(/[?#]/)[0];
  return p && p.startsWith("/") ? p : null;
}

type Listener = (move: ItemMove) => void;
const listeners = new Set<Listener>();

/** Hears of every move the client sees; the answer stops it. */
export function onItemMoved(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A move was seen: whoever listens follows it. One listener's failure stops none of the others. */
export function itemMoved(move: ItemMove): void {
  for (const listener of [...listeners]) {
    try {
      listener(move);
    } catch {
      // What keeps that copy follows it the next time it is asked for.
    }
  }
}
