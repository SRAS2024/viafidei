/**
 * What the phone does when an item it keeps (a favorite, My parish) turns out to have moved or
 * been withdrawn (docs/api-v1.md §1.3, §4.4, §7.3):
 *
 * - Moved (a 308 the app followed: an old slug, a merged duplicate, or a withdrawn parish
 *   whose place another parish took): the favorite and My parish follow it to the item kept.
 * - Withdrawn with nothing in its place (410): a favorite stays, marked "no longer listed";
 *   My parish becomes the notice "Your parish, <name>, is no longer listed".
 *
 * These are changes made for the member, not by them, so none is sent to the account (which
 * moved or marked them itself); see applyWithoutSending.
 */
import { getApiClient } from "@/api";
import { ApiError } from "@/api/errors";
import type { ItemDetail, ItemType, ParishBody } from "@/api/types";
import { useFavorites } from "@/store/favorites";
import { useSettings, type MyParish } from "@/store/settings";
import { applyWithoutSending } from "@/sync/account";

/** Pure and tested: the summary kept as My parish, from the parish's page. */
export function myParishFrom(d: ItemDetail<ParishBody>): MyParish {
  const lines = d.body?.addressLines ?? [];
  return {
    id: d.id,
    slug: d.slug,
    title: d.title,
    designationLabel: d.body?.designationLabel,
    place: lines.length ? (lines[lines.length - 2] ?? null) : null,
    country: lines.length ? (lines[lines.length - 1] ?? null) : null,
    url: d.url,
  };
}

/** The page asked for at `from` answered for another slug: what pointed at `from` follows. */
export function followMovedItem(from: { type: string; slug: string }, d: ItemDetail): void {
  if (!d.slug || d.slug === from.slug) return;
  useFavorites.getState().moveTo(from, {
    id: d.id,
    type: d.type as ItemType,
    slug: d.slug,
    title: d.title,
    subtitle: d.subtitle ?? undefined,
  });
  const mine = useSettings.getState().myParish;
  if (d.type === "parish" && from.type === "parish" && mine?.slug === from.slug) {
    const next = myParishFrom(d as ItemDetail<ParishBody>);
    applyWithoutSending(() => useSettings.setState({ myParish: next, parishNotice: null }));
  }
}

/** The page at type/slug answered 410 (`reason`: a parish's, as §4.4, or null). */
export function noteWithdrawn(type: string, slug: string, reason: string | null): void {
  useFavorites.getState().markWithdrawn(type, slug, reason);
  const mine = useSettings.getState().myParish;
  if (type !== "parish" || mine?.slug !== slug) return;
  applyWithoutSending(() =>
    useSettings.setState({
      myParish: null,
      parishNotice: { id: mine.id, name: mine.title, nameOriginal: null, reason, source: "phone" },
    }),
  );
}

/** The parishes this run has already checked (one quiet request each, at most). */
const checked = new Set<string>();

/**
 * Once a run, the kept parish is asked for: one whose place another parish took is followed
 * (My parish becomes that parish), one withdrawn becomes the "no longer listed" notice. The
 * account says the same for a signed-in member; this also covers a phone that is not.
 */
export function checkMyParish(mine: MyParish): Promise<void> {
  if (checked.has(mine.id)) return Promise.resolve();
  checked.add(mine.id);
  return getApiClient()
    .get<ItemDetail>(`/items/parish/${encodeURIComponent(mine.slug)}`)
    .then((r) => {
      if (r.data && r.data.slug) followMovedItem({ type: "parish", slug: mine.slug }, r.data);
    })
    .catch((e: unknown) => {
      if (e instanceof ApiError && e.code === "withdrawn") {
        noteWithdrawn("parish", mine.slug, e.reason ?? null);
      }
    });
}

/** Tests: every parish is checked again. */
export function resetParishChecks(): void {
  checked.clear();
}
