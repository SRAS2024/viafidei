/**
 * What the phone keeps follows an item that lives at another address now (1.5, docs/api-v1.md
 * §1.3): its Saved entry and My parish (src/screens/myParish.ts), the reminders that pray it, and
 * its download. Every answer the client sees reports its move (src/api/moves.ts); an item page
 * whose slug has gone without a move asks for the item by its id, which the phone knows from what
 * it keeps (knownIdOf). None of these changes is the member's: nothing is sent to the account,
 * which follows the move itself.
 */
import { getApiClient } from "@/api";
import { onItemMoved, type ItemAt, type ItemMove, type MovedItem } from "@/api/moves";
import type { ItemDetail, ItemType } from "@/api/types";
import { downloadItem, removeDownload, useDownloads } from "@/offline/downloads";
import { followMovedItem } from "@/screens/myParish";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

const key = (at: ItemAt) => `${at.type}:${at.slug}`;

/** The download at `from` waits for its own refresh to end before it follows (downloads.ts). */
function whenNotBusy(from: ItemAt): Promise<void> {
  const busy = () => useDownloads.getState().busy.includes(key(from));
  if (!busy()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useDownloads.subscribe(() => {
      if (busy()) return;
      stop();
      resolve();
    });
  });
}

/** Downloads in flight to their new address, so that one move is followed once. */
const following = new Set<string>();

/**
 * The download follows: the item is downloaded at its new address, and only then does the old
 * one go (its clips stay where the new one has them too). Offline, or refused, the old download
 * stays as it is, and its page still opens: the next refresh follows the move again.
 */
async function followDownload(from: ItemAt, to: MovedItem): Promise<void> {
  const had = () =>
    useDownloads.getState().items.find((d) => d.type === from.type && d.slug === from.slug);
  if (!had() || following.has(key(from))) return;
  following.add(key(from));
  try {
    await whenNotBusy(from);
    const old = had();
    if (!old) return;
    await downloadItem({ type: to.type, slug: to.slug, title: to.title || old.title });
    removeDownload(from.type, from.slug);
  } catch {
    // Kept as it is until the next refresh.
  } finally {
    following.delete(key(from));
  }
}

/**
 * Everything the phone keeps of the item at `from` follows it to `to`. `detail`: the item's page,
 * when the answer was one (My parish keeps its address from it; without it, My parish follows
 * when its page is asked for next).
 */
export function followMove(from: ItemAt, to: MovedItem, detail?: ItemDetail | null): void {
  if (from.type === to.type && from.slug === to.slug) return;
  const title = to.title || detail?.title || "";
  const subtitle = to.subtitle ?? detail?.subtitle ?? null;
  // Saved follows a new slug or a new kind (followMovedItem, below, follows a new slug only).
  useFavorites.getState().moveTo(from, {
    id: to.id,
    type: to.type as ItemType,
    slug: to.slug,
    title,
    ...(subtitle ? { subtitle } : null),
  });
  // My parish keeps its address from the parish's page.
  if (detail) {
    followMovedItem(from, {
      ...detail,
      id: to.id,
      type: to.type as ItemType,
      slug: to.slug,
      title,
    });
  }
  useReminders.getState().moveItem(from, { id: to.id, type: to.type, slug: to.slug, title });
  void followDownload(from, to);
}

/** A move the client saw: followed. */
const follow = ({ from, to, detail }: ItemMove) =>
  followMove(from, to, (detail as ItemDetail | null) ?? null);

let stop: (() => void) | null = null;

/** Once per run (the root layout): every move the client sees is followed. */
export function startFollowingMoves(): void {
  stop ??= onItemMoved(follow);
}

/** Tests: moves are no longer followed. */
export function stopFollowingMoves(): void {
  stop?.();
  stop = null;
}

/**
 * The id the phone knows for the item at `slug` (of one of `types`), and the type it was kept
 * as: its Saved entry, a reminder that prays it, My parish, or the copy of its page kept here.
 * Null: none is known.
 */
export async function knownIdOf(
  types: readonly string[],
  slug: string,
): Promise<{ id: string; type: string } | null> {
  const ofType = (type: string) => types.includes(type);
  const saved = useFavorites.getState().items.find((f) => ofType(f.type) && f.slug === slug);
  if (saved?.id) return { id: saved.id, type: saved.type };
  const prayer = useReminders
    .getState()
    .items.find((r) => r.prayer?.slug === slug && r.prayer.id && ofType(r.prayer.type))?.prayer;
  if (prayer?.id) return { id: prayer.id, type: prayer.type };
  const mine = useSettings.getState().myParish;
  if (ofType("parish") && mine?.slug === slug && mine.id) return { id: mine.id, type: "parish" };
  for (const type of types) {
    const copy = await getApiClient()
      .cached<ItemDetail>(`/items/${type}/${encodeURIComponent(slug)}`)
      .catch(() => null);
    if (copy?.id && copy.slug === slug) return { id: copy.id, type };
  }
  return null;
}

/** Pure and tested: the by-id address of an item (§4.4: it follows merges). */
export const byIdPath = (id: string): string => `/items/by-id/${encodeURIComponent(id)}`;
