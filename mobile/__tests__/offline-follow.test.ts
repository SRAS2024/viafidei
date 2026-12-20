/**
 * 1.5 (lane app-data): what the phone keeps follows an item that lives at another address now
 * (src/offline/moves.ts): its Saved entry, the reminders that pray it, and its download, which
 * waits for its own refresh to end. A move the client reports (an old slug's 308, or a slug that
 * differs in the answer) is followed once the app follows moves. An item page whose slug has gone
 * finds the id the phone knows for it (knownIdOf). None of this is the member's: nothing is sent.
 * And the words of an account change that could not go because the phone is offline.
 */
import { accountChangeErrorText, accountErrorText } from "@/account/messages";
import { MemoryCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import { ApiError } from "@/api/errors";
import { itemMoved } from "@/api/moves";
import type { ItemDetail } from "@/api/types";
import { translatorFor } from "@/i18n";
import { downloadItem, removeDownload, useDownloads } from "@/offline/downloads";
import {
  byIdPath,
  followMove,
  knownIdOf,
  startFollowingMoves,
  stopFollowingMoves,
} from "@/offline/moves";
import { photoErrorKey } from "@/profile/photo";
import { useFavorites, type Favorite } from "@/store/favorites";
import { cleanReminders, useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

const mockCopies = new MemoryCache();
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => "en",
  cache: mockCopies,
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async () => {
    throw new TypeError("Network request failed");
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));

/** The downloads as the phone has them (downloads.ts is lane app-prayalong's: only its surface). */
type MockDownload = { type: string; slug: string; title: string };
jest.mock("@/offline/downloads", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  const useDownloads = create<{ items: MockDownload[]; busy: string[] }>(() => ({
    items: [],
    busy: [],
  }));
  return {
    useDownloads,
    downloadItem: jest.fn(async (it: MockDownload) => {
      useDownloads.setState((s) => ({ items: [...s.items, it] }));
    }),
    removeDownload: jest.fn((type: string, slug: string) => {
      useDownloads.setState((s) => ({
        items: s.items.filter((d) => d.type !== type || d.slug !== slug),
      }));
    }),
  };
});

const SAVED_AT = "2026-12-01T10:00:00Z";
const favorite = (type: string, slug: string, more: Partial<Favorite> = {}): Favorite =>
  ({ id: `id-${slug}`, type, slug, title: slug, savedAt: SAVED_AT, ...more }) as Favorite;
const reminder = (id: string, prayer: object) => ({
  id,
  kind: "prayer" as const,
  enabled: true,
  hour: 8,
  minute: 0,
  repeat: { kind: "daily" as const },
  prayer,
});
const OLD = { type: "prayer", slug: "old-name" };
const NEW = { id: "p9", type: "prayer", slug: "new-name", title: "New Name" };
const detail = (over: Partial<ItemDetail> = {}) =>
  ({ ...NEW, subtitle: "A prayer", url: "https://etviafidei.com/x", body: {}, ...over }) as never;
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(async () => {
  await mockCopies.clear();
  jest.mocked(downloadItem).mockClear();
  jest.mocked(removeDownload).mockClear();
  useDownloads.setState({ items: [], busy: [] } as never);
  useFavorites.setState({ items: [], pending: [], synced: [] } as never);
  useReminders.setState({ items: [] });
  useSettings.setState({ myParish: null });
});

describe("followMove", () => {
  it("with the page: Saved, the reminders and the download follow, nothing is sent", async () => {
    useFavorites.setState({
      items: [favorite("prayer", "memorare"), favorite("prayer", "old-name", { id: "p9" })],
      synced: ["prayer/memorare", "prayer/old-name"],
    } as never);
    useReminders.setState({
      items: [
        reminder("r1", { type: "prayer", slug: "old-name", title: "Old Name", id: "p9" }),
        reminder("r2", { type: "prayer", slug: "memorare", title: "Memorare" }),
      ] as never,
    });
    useDownloads.setState({
      items: [{ ...OLD, title: "Old Name" }],
      busy: ["prayer:old-name"],
    } as never);

    followMove(OLD, NEW, detail());
    await flush();

    // Saved: in its place, saved when it was, under the new address.
    expect(useFavorites.getState().items).toEqual([
      favorite("prayer", "memorare"),
      expect.objectContaining({ id: "p9", slug: "new-name", title: "New Name", savedAt: SAVED_AT }),
    ]);
    expect(useFavorites.getState().pending).toEqual([]);
    // The reminder prays the item at its new address, its id kept; the other is as it was.
    expect(useReminders.getState().items.map((r) => r.prayer)).toEqual([
      { type: "prayer", slug: "new-name", title: "New Name", id: "p9" },
      { type: "prayer", slug: "memorare", title: "Memorare" },
    ]);
    // The download waits for its own refresh to end, then follows: the new one first.
    expect(downloadItem).not.toHaveBeenCalled();
    useDownloads.setState({ busy: [] } as never);
    await flush();
    expect(downloadItem).toHaveBeenCalledWith({
      type: "prayer",
      slug: "new-name",
      title: "New Name",
    });
    expect(removeDownload).toHaveBeenCalledWith("prayer", "old-name");
    expect(useDownloads.getState().items).toEqual([
      { type: "prayer", slug: "new-name", title: "New Name" },
    ]);
  });

  it("without the page: Saved follows all the same", () => {
    useFavorites.setState({ items: [favorite("prayer", "old-name", { id: "p9" })] } as never);
    followMove(OLD, { ...NEW, subtitle: "A prayer" });
    expect(useFavorites.getState().items).toEqual([
      expect.objectContaining({ id: "p9", slug: "new-name", subtitle: "A prayer" }),
    ]);
  });

  it("filed under another kind, its slug kept: Saved and the reminder follow it there", () => {
    useFavorites.setState({ items: [favorite("prayer", "old-name", { id: "p9" })] } as never);
    useReminders.setState({
      items: [reminder("r1", { type: "prayer", slug: "old-name", title: "Old Name" })] as never,
    });
    const devotion = { ...NEW, type: "devotion", slug: "old-name" };
    followMove(OLD, devotion, detail({ type: "devotion", slug: "old-name" } as never));
    expect(useFavorites.getState().items).toEqual([
      expect.objectContaining({ id: "p9", type: "devotion", slug: "old-name", savedAt: SAVED_AT }),
    ]);
    expect(useReminders.getState().items[0]?.prayer).toEqual({
      type: "devotion",
      slug: "old-name",
      title: "New Name",
      id: "p9",
    });
  });

  it("an item that has not moved, or one the phone does not keep: nothing changes", async () => {
    const items = [favorite("prayer", "memorare")];
    useFavorites.setState({ items } as never);
    followMove({ type: "prayer", slug: "memorare" }, { ...NEW, slug: "memorare" });
    followMove(OLD, NEW);
    await flush();
    expect(useFavorites.getState().items).toBe(items);
    expect(downloadItem).not.toHaveBeenCalled();
  });

  it("a move the client reports is followed while the app follows moves", () => {
    useFavorites.setState({ items: [favorite("prayer", "old-name", { id: "p9" })] } as never);
    startFollowingMoves();
    startFollowingMoves();
    itemMoved({ from: OLD, to: NEW, detail: null });
    expect(useFavorites.getState().items[0]).toMatchObject({ slug: "new-name" });
    stopFollowingMoves();
    itemMoved({
      from: { type: "prayer", slug: "new-name" },
      to: { ...NEW, slug: "newer" },
      detail: null,
    });
    expect(useFavorites.getState().items[0]).toMatchObject({ slug: "new-name" });
  });
});

describe("knownIdOf: the id this phone knows for an item whose slug has gone", () => {
  it("from Saved, a reminder, My parish or the page kept here, of the types asked", async () => {
    useFavorites.setState({ items: [favorite("devotion", "a", { id: "d1" })] } as never);
    useReminders.setState({
      items: [reminder("r1", { type: "novena", slug: "b", title: "B", id: "n1" })] as never,
    });
    useSettings.setState({
      myParish: { id: "par-1", slug: "c", title: "C" },
    } as never);
    await mockClient.store("/items/saint/d", {}, { id: "s1", type: "saint", slug: "d" });

    expect(await knownIdOf(["devotion"], "a")).toEqual({ id: "d1", type: "devotion" });
    expect(await knownIdOf(["prayer", "novena"], "b")).toEqual({ id: "n1", type: "novena" });
    expect(await knownIdOf(["parish"], "c")).toEqual({ id: "par-1", type: "parish" });
    expect(await knownIdOf(["saint"], "d")).toEqual({ id: "s1", type: "saint" });
    // Of another type, or not kept at all: not known.
    expect(await knownIdOf(["prayer"], "a")).toBeNull();
    expect(await knownIdOf(["prayer"], "nowhere")).toBeNull();
  });

  it("byIdPath: the address that follows merges", () => {
    expect(byIdPath("cm 1/2")).toBe("/items/by-id/cm%201%2F2");
  });
});

describe("the stores", () => {
  it("a reminder follows only its own item, keeps its title when none is given, and its id", () => {
    useReminders.setState({
      items: [
        reminder("r1", { type: "novena", slug: "old-name", title: "Old Name" }),
        reminder("r2", { type: "devotion", slug: "old-name", title: "Another" }),
      ] as never,
    });
    useReminders
      .getState()
      .moveItem(
        { type: "novena", slug: "old-name" },
        { id: "n9", type: "novena", slug: "new-name", title: "" },
      );
    expect(useReminders.getState().items.map((r) => r.prayer)).toEqual([
      { type: "novena", slug: "new-name", title: "Old Name", id: "n9" },
      { type: "devotion", slug: "old-name", title: "Another" },
    ]);
    // Not a slug: nothing.
    const items = useReminders.getState().items;
    useReminders
      .getState()
      .moveItem(
        { type: "novena", slug: "new-name" },
        { id: "n9", type: "novena", slug: "not a slug!", title: "X" },
      );
    expect(useReminders.getState().items).toBe(items);
  });

  it("what was stored: a prayer's id is kept when it is one, dropped when it is not", () => {
    const stored = (id: unknown) =>
      cleanReminders({
        items: [reminder("r1", { type: "prayer", slug: "angelus", title: "The Angelus", id })],
      }).find((r) => r.id === "r1")?.prayer;
    expect(stored("cmabc12345")).toEqual({
      type: "prayer",
      slug: "angelus",
      title: "The Angelus",
      id: "cmabc12345",
    });
    for (const bad of ["", "has space", "x".repeat(65), 42, null]) {
      expect(stored(bad)).toEqual({ type: "prayer", slug: "angelus", title: "The Angelus" });
    }
  });

  it("'no longer listed' is taken back for that item alone, and nothing is sent", () => {
    const withdrawn = { reason: null };
    useFavorites.setState({
      items: [
        favorite("prayer", "memorare", { withdrawn }),
        favorite("prayer", "angelus", { withdrawn }),
      ],
    } as never);
    useFavorites.getState().clearWithdrawn("prayer", "memorare");
    expect(useFavorites.getState().items).toEqual([
      favorite("prayer", "memorare"),
      favorite("prayer", "angelus", { withdrawn }),
    ]);
    expect(useFavorites.getState().pending).toEqual([]);
    const items = useFavorites.getState().items;
    useFavorites.getState().clearWithdrawn("prayer", "memorare");
    expect(useFavorites.getState().items).toBe(items);
  });
});

describe("an account change while the phone is offline", () => {
  const t = translatorFor("en");
  const NOTHING_CHANGED =
    "You're offline. This change needs the internet, so nothing was changed. Connect to the internet and try again.";

  /** The phone is offline (src/offline/network.ts): round 4, only then the offline words. */
  const offline = true;

  it("never sent: nothing was changed, and the page says so", () => {
    const e = new ApiError("offline", 0, { notSent: true });
    expect(accountChangeErrorText(t, e, offline)).toBe(NOTHING_CHANGED);
    expect(t(photoErrorKey(e, undefined, offline))).toBe(NOTHING_CHANGED);
  });

  it("sent without an answer: it may have been made, so not that", () => {
    const e = new ApiError("offline", 0);
    expect(accountChangeErrorText(t, e, offline)).toBe(accountErrorText(t, e, offline));
    expect(accountChangeErrorText(t, e, offline)).not.toBe(NOTHING_CHANGED);
    expect(photoErrorKey(e, undefined, offline)).toBe("account.offline");
  });

  it("in every language the app speaks", () => {
    for (const locale of ["es", "fr", "it", "de", "pt", "pl", "la", "tl", "vi", "ko", "zh"]) {
      const words = accountChangeErrorText(
        translatorFor(locale as never),
        new ApiError("offline", 0, { notSent: true }),
        offline,
      );
      expect(words).not.toBe(NOTHING_CHANGED);
      expect(words.length).toBeGreaterThan(20);
    }
  });
});
