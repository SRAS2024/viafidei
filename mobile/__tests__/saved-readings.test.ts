/**
 * The Saved tab's data (1.3, T1 and K1): the readings saved with the account
 * (src/store/savedReadings.ts), their addresses (src/api/account.ts §7.9) and where each opens
 * (SavedReadingCard), the merge with the account and the sync that sends what waits
 * (src/sync/account.ts), and which of the member's things each Saved page lists
 * (src/mycontent/saved.ts).
 */
import { act, waitFor } from "@testing-library/react-native";

import { onAgreementPrompt, resetAgreementPrompt } from "@/account/agreementPrompt";
import {
  AccountApi,
  savedReadingPath,
  type ReadingRef,
  type ServerSavedReading,
} from "@/api/account";
import type { ApiClient } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { PrayingItem } from "@/mycontent/praying";
import { SACRAMENT_ART, SACRAMENT_ART_ASPECT } from "@/mycontent/sacramentArt";
import {
  favoriteKeyOf,
  prayersAndDevotions,
  SAVED_PAGES,
  savedCounts,
  savedJournalsCount,
  savedSacraments,
  savedSaints,
} from "@/mycontent/saved";
import { savedReadingHref } from "@/mycontent/SavedReadingCard";
import { addDays, type Reminder } from "@/reminders/model";
import { SACRAMENT_GROUPS } from "@/screens/sections";
import { useAccount } from "@/store/account";
import type { Favorite } from "@/store/favorites";
import {
  forgetSavedReadings,
  queueOp,
  readingKey,
  readingRef,
  useSavedReadings,
  type SavedReading,
  type SavedReadingOp,
} from "@/store/savedReadings";
import { mergeSavedReadings, setAccountApi, syncSavedReadings } from "@/sync/account";

jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock("@/api", () => ({
  getAccountApi: () => ({ logout: async () => undefined }),
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));

// eslint-disable-next-line import/first
import { signOut } from "@/account";

const USER = { id: "u1", email: "emma@example.org", firstName: "Emma", lastName: "Dawson" };
const HELD = new ApiError("forbidden", 403, { reason: "agreement_required" });

const ADVENT: ReadingRef = { date: "2026-12-06", church: "roman", mass: null, variant: null };
const VIGIL: ReadingRef = { date: "2026-12-24", church: "roman", mass: "vigil", variant: null };
const FOREFATHERS: ReadingRef = {
  date: "2026-12-13",
  church: "byzantine",
  mass: null,
  variant: null,
};
const kept = (r: ReadingRef, title: string, savedAt: string): SavedReading => ({
  ...r,
  title,
  savedAt,
});
const server = (r: ReadingRef, title: string, savedAt: string): ServerSavedReading => ({
  ...r,
  savedId: `s-${r.date}`,
  title,
  savedAt,
});
const put = (r: ReadingRef, title: string): SavedReadingOp => ({
  op: "put",
  key: readingKey(r),
  ref: r,
  title,
});
const del = (r: ReadingRef): SavedReadingOp => ({ op: "delete", key: readingKey(r), ref: r });

beforeEach(async () => {
  resetAgreementPrompt();
  await act(async () => {
    useAccount.setState({
      user: USER as never,
      agreementRequired: false,
      syncedUserId: "u1",
      settingsUserId: "u1",
    });
    forgetSavedReadings();
  });
});
afterEach(() => onAgreementPrompt(null));

describe("a reading's name, key and addresses", () => {
  it("readingRef takes only what the website accepts; the day's Mass is the readings asked without one", () => {
    expect(readingRef({ date: "2026-12-06", church: "roman" })).toEqual(ADVENT);
    expect(readingRef({ date: "2026-12-06", church: "roman", mass: "day" })).toEqual(ADVENT);
    expect(readingRef({ date: "2026-12-24", church: "roman", mass: "vigil" })).toEqual(VIGIL);
    expect(readingRef({ date: "2026-12-25", church: "roman", variant: "night" })).toMatchObject({
      variant: "night",
    });
    expect(readingRef({ date: "2026-12-25", church: "roman", variant: "Night!" })).toMatchObject({
      variant: null,
    });
    for (const bad of [
      { date: "2026-12-6", church: "roman" },
      { date: "2026-12-06", church: "anglican" },
      { date: 20261206, church: "roman" },
      { church: "roman" },
    ]) {
      expect(readingRef(bad)).toBeNull();
    }
  });

  it("readingKey and the waiting queue: the latest change of a reading wins, the rest keep their order", () => {
    expect(readingKey(VIGIL)).toBe("2026-12-24|roman|vigil|");
    expect(readingKey(ADVENT)).toBe("2026-12-06|roman||");
    const queue = queueOp(queueOp([], put(ADVENT, "Advent")), put(VIGIL, "Vigil"));
    expect(queueOp(queue, del(ADVENT))).toEqual([put(VIGIL, "Vigil"), del(ADVENT)]);
  });

  it("the account's address (the date in the path) and where a saved reading opens (in its own Church)", () => {
    expect(savedReadingPath(ADVENT)).toBe("/me/readings/2026-12-06?church=roman");
    expect(savedReadingPath({ ...VIGIL, date: "2026-12-25", variant: "night" })).toBe(
      "/me/readings/2026-12-25?church=roman&mass=vigil&variant=night",
    );
    expect(savedReadingHref(kept(ADVENT, "", ""))).toBe(
      "/calendar?date=2026-12-06&part=readings&church=roman",
    );
    expect(savedReadingHref(kept({ ...FOREFATHERS, mass: "vigil" }, "", ""))).toBe(
      "/calendar?date=2026-12-13&mass=vigil&part=readings&church=byzantine",
    );
  });

  it("AccountApi: every page of the list, then PUT with the day's name and DELETE, signed in", async () => {
    const send = jest.fn(async (method: string, url: string) => {
      if (method !== "GET") return null;
      const page = Number(/page=(\d+)/.exec(url)?.[1]);
      const items = Array.from({ length: page === 1 ? 100 : 20 }, (_, i) =>
        server({ ...ADVENT, date: `2026-01-${String((i % 28) + 1).padStart(2, "0")}` }, "", ""),
      );
      return { items, page: { number: page, size: 100, total: 120, count: 2 } };
    });
    const api = new AccountApi(
      { send } as unknown as ApiClient,
      {} as never,
      () => new Uint8Array(),
    );
    expect(await api.savedReadings()).toHaveLength(120);
    expect(send.mock.calls.map((c) => c[1])).toEqual([
      "/me/readings?page=1&pageSize=100",
      "/me/readings?page=2&pageSize=100",
    ]);
    send.mockClear();
    await api.putSavedReading(VIGIL, "Christmas Eve");
    await api.deleteSavedReading(ADVENT);
    expect(send.mock.calls).toEqual([
      [
        "PUT",
        "/me/readings/2026-12-24?church=roman&mass=vigil",
        { title: "Christmas Eve" },
        { auth: true },
      ],
      ["DELETE", "/me/readings/2026-12-06?church=roman", undefined, { auth: true }],
    ]);
  });
});

describe("the readings kept on the phone (the account's)", () => {
  it("saved newest first; saved again: its new name, its place and first time kept; one change waits per reading", () => {
    const s = () => useSavedReadings.getState();
    act(() => s().save({ ...ADVENT, title: "Second Sunday of Advent" }, "u1"));
    act(() => s().save({ ...VIGIL, title: "  The Nativity of the Lord  " }, "u1"));
    expect(s().items.map((i) => [i.date, i.title])).toEqual([
      ["2026-12-24", "The Nativity of the Lord"],
      ["2026-12-06", "Second Sunday of Advent"],
    ]);
    const first = s().items[1]!.savedAt;
    act(() => s().save({ ...ADVENT, title: "Advent II" }, "u1"));
    expect(s().items[1]).toMatchObject({ date: "2026-12-06", title: "Advent II", savedAt: first });
    expect(s().owner).toBe("u1");
    expect(s().pending).toEqual([put(VIGIL, "The Nativity of the Lord"), put(ADVENT, "Advent II")]);
    // Removed: gone here, and its delete replaces the waiting save.
    act(() => s().remove(ADVENT));
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-24"]);
    expect(s().pending).toEqual([put(VIGIL, "The Nativity of the Lord"), del(ADVENT)]);
    // Not a reading the website would take: nothing changes.
    const before = s().edits;
    act(() => s().save({ ...ADVENT, church: "anglican", title: "x" }, "u1"));
    expect(s().edits).toBe(before);
  });

  it("another account's readings never meet this one's; forgetting leaves nothing", () => {
    const s = () => useSavedReadings.getState();
    act(() => s().save({ ...ADVENT, title: "Advent" }, "u-other"));
    act(() => s().save({ ...VIGIL, title: "Vigil" }, "u1"));
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-24"]);
    expect(s().pending).toEqual([put(VIGIL, "Vigil")]);
    act(() => forgetSavedReadings());
    expect(s()).toMatchObject({ owner: null, items: [], pending: [] });
  });

  it("what was stored is read back cleanly (anything malformed left out)", () => {
    const merge = useSavedReadings.persist.getOptions().merge!;
    const state = merge(
      {
        owner: 7,
        items: [
          kept(ADVENT, "Advent", "2026-12-06T10:00:00Z"),
          { date: "never", church: "roman" },
          kept(ADVENT, "again", "x"),
          { ...VIGIL, title: 3 },
        ],
        pending: [put(VIGIL, "Vigil"), { op: "zap", ref: ADVENT }, { op: "delete", ref: {} }],
      },
      useSavedReadings.getState(),
    );
    expect(state.owner).toBeNull();
    expect(state.items).toEqual([
      kept(ADVENT, "Advent", "2026-12-06T10:00:00Z"),
      kept(VIGIL, "", new Date(0).toISOString()),
    ]);
    expect(state.pending).toEqual([put(VIGIL, "Vigil")]);
  });
});

describe("the account's list merged with what waits here", () => {
  it("the account's order; a delete waiting takes one out; a save waiting is shown (new ones first)", () => {
    const list = [
      server(ADVENT, "Second Sunday of Advent", "2026-12-06T10:00:00Z"),
      server({ ...FOREFATHERS, church: "anglican" }, "?", "2026-12-05T10:00:00Z"),
      server({ ...VIGIL, mass: "day" }, "Christmas Eve", "2026-12-04T10:00:00Z"),
      server(ADVENT, "duplicate", "2026-12-01T10:00:00Z"),
    ];
    expect(mergeSavedReadings(list, [], [])).toEqual([
      kept(ADVENT, "Second Sunday of Advent", "2026-12-06T10:00:00Z"),
      // The day's Mass is the readings without one.
      kept({ ...VIGIL, mass: null }, "Christmas Eve", "2026-12-04T10:00:00Z"),
    ]);
    const local = [kept(FOREFATHERS, "Holy Forefathers", "2026-12-07T09:00:00Z")];
    expect(
      mergeSavedReadings(list, local, [
        del({ ...VIGIL, mass: null }),
        put(ADVENT, "Advent II"),
        put(FOREFATHERS, "Holy Forefathers"),
      ]),
    ).toEqual([
      kept(FOREFATHERS, "Holy Forefathers", "2026-12-07T09:00:00Z"),
      kept(ADVENT, "Advent II", "2026-12-06T10:00:00Z"),
    ]);
  });

  it("many saved offline are merged in one pass, the last one first", () => {
    const days = Array.from({ length: 1000 }, (_, i) => addDays("2026-12-06", i));
    let looks = 0;
    const local = days.map((date) =>
      Object.defineProperty(kept(ADVENT, date, "2026-12-07T09:00:00Z"), "date", {
        get: () => ((looks += 1), date),
      }),
    );
    const merged = mergeSavedReadings(
      [],
      local,
      days.map((date) => put({ ...ADVENT, date }, date)),
    );
    expect(merged.map((r) => r.title)).toEqual([...days].reverse());
    expect(merged.every((r) => r.savedAt === "2026-12-07T09:00:00Z")).toBe(true);
    expect(looks).toBeGreaterThanOrEqual(days.length);
    expect(looks).toBeLessThan(days.length * 10);
  });
});

describe("the sync (signed in)", () => {
  /** The account as a fake server: its list, what it was sent, and a refusal to give. */
  function fakeAccount(opts: { refuse?: (op: string, r: ReadingRef) => Error | null } = {}) {
    const list: ServerSavedReading[] = [];
    const calls: string[] = [];
    let hold: Promise<void> | null = null;
    const api = {
      savedReadings: jest.fn(async () => {
        calls.push("GET");
        return [...list];
      }),
      putSavedReading: jest.fn(async (r: ReadingRef, title: string) => {
        calls.push(`PUT ${readingKey(r)}`);
        if (hold) await hold;
        const no = opts.refuse?.("put", r);
        if (no) throw no;
        if (!list.some((i) => readingKey(i) === readingKey(r))) {
          list.unshift(server(r, title, "2026-12-06T12:00:00Z"));
        }
        return {};
      }),
      deleteSavedReading: jest.fn(async (r: ReadingRef) => {
        calls.push(`DELETE ${readingKey(r)}`);
        const no = opts.refuse?.("delete", r);
        if (no) throw no;
        const at = list.findIndex((i) => readingKey(i) === readingKey(r));
        if (at >= 0) list.splice(at, 1);
        return {};
      }),
    };
    setAccountApi(api as unknown as AccountApi);
    return {
      list,
      calls,
      holdPuts: () => {
        let release = () => undefined as void;
        hold = new Promise<void>((r) => (release = r));
        return () => {
          hold = null;
          release();
        };
      },
    };
  }
  const s = () => useSavedReadings.getState();

  it("sends what waits in order, then takes the account's list (the account's time for each)", async () => {
    const account = fakeAccount();
    account.list.push(server(FOREFATHERS, "Holy Forefathers", "2026-12-01T08:00:00Z"));
    act(() => s().save({ ...ADVENT, title: "Second Sunday of Advent" }, "u1"));
    await act(async () => syncSavedReadings());
    expect(account.calls).toEqual(["PUT 2026-12-06|roman||", "GET"]);
    expect(s().pending).toEqual([]);
    expect(s().items).toEqual([
      kept(ADVENT, "Second Sunday of Advent", "2026-12-06T12:00:00Z"),
      kept(FOREFATHERS, "Holy Forefathers", "2026-12-01T08:00:00Z"),
    ]);
    act(() => s().remove(FOREFATHERS));
    await act(async () => syncSavedReadings());
    expect(account.calls.slice(2)).toEqual(["DELETE 2026-12-13|byzantine||", "GET"]);
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-06"]);
  });

  it("no saved readings on this server yet (404), or offline: everything stays here, to go later", async () => {
    let answer: Error | null = new ApiError("not_found", 404);
    const account = fakeAccount({ refuse: () => answer });
    act(() => s().save({ ...ADVENT, title: "Advent" }, "u1"));
    act(() => s().save({ ...VIGIL, title: "Vigil" }, "u1"));
    await act(async () => syncSavedReadings());
    answer = new ApiError("offline", 0);
    await act(async () => syncSavedReadings());
    expect(account.calls).toEqual(["PUT 2026-12-06|roman||", "PUT 2026-12-06|roman||"]);
    expect(s().pending).toEqual([put(ADVENT, "Advent"), put(VIGIL, "Vigil")]);
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-24", "2026-12-06"]);
    // Live again: both go, in order.
    answer = null;
    await act(async () => syncSavedReadings());
    expect(account.calls.slice(2)).toEqual([
      "PUT 2026-12-06|roman||",
      "PUT 2026-12-24|roman|vigil|",
      "GET",
    ]);
    expect(s().pending).toEqual([]);
  });

  it("a reading the website refuses (400) is dropped; the others still go", async () => {
    const account = fakeAccount({
      refuse: (_, r) => (r.date === ADVENT.date ? new ApiError("invalid_request", 400) : null),
    });
    act(() => s().save({ ...ADVENT, title: "Advent" }, "u1"));
    act(() => s().save({ ...VIGIL, title: "Vigil" }, "u1"));
    await act(async () => syncSavedReadings());
    expect(account.calls).toEqual(["PUT 2026-12-06|roman||", "PUT 2026-12-24|roman|vigil|", "GET"]);
    expect(s().pending).toEqual([]);
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-24"]);
  });

  it("held for the Agreement (403): nothing is lost, nothing opens, and nothing is sent while held", async () => {
    const shown: string[] = [];
    onAgreementPrompt((why) => shown.push(why));
    let held = true;
    const account = fakeAccount({ refuse: () => (held ? HELD : null) });
    act(() => s().save({ ...ADVENT, title: "Advent" }, "u1"));
    await act(async () => syncSavedReadings());
    expect(useAccount.getState().agreementRequired).toBe(true);
    // The app asks for it at a calm moment (agreement-comes.test.tsx).
    expect(shown).toEqual([]);
    expect(s().pending).toEqual([put(ADVENT, "Advent")]);
    await act(async () => syncSavedReadings());
    expect(account.calls).toEqual(["PUT 2026-12-06|roman||"]);
    // Accepted: it goes.
    held = false;
    await act(async () => useAccount.getState().setAgreementRequired(false));
    await act(async () => syncSavedReadings());
    expect(s().pending).toEqual([]);
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-06"]);
  });

  it("a change made while the sync is on its way is kept, and a second run sends it", async () => {
    const account = fakeAccount();
    act(() => s().save({ ...ADVENT, title: "Advent" }, "u1"));
    const release = account.holdPuts();
    await act(async () => {
      const first = syncSavedReadings();
      s().save({ ...VIGIL, title: "Vigil" }, "u1");
      // Asked again meanwhile (as the change itself asks): one more run follows this one.
      void syncSavedReadings();
      release();
      await first;
    });
    await waitFor(() =>
      expect(account.calls).toEqual([
        "PUT 2026-12-06|roman||",
        "GET",
        "PUT 2026-12-24|roman|vigil|",
        "GET",
      ]),
    );
    await act(async () => undefined);
    expect(s().pending).toEqual([]);
    expect(s().items.map((i) => i.date)).toEqual(["2026-12-24", "2026-12-06"]);
  });

  it("another account's readings left here are never sent to this one", async () => {
    const account = fakeAccount();
    act(() => s().save({ ...ADVENT, title: "Theirs" }, "u-other"));
    account.list.push(server(VIGIL, "Mine", "2026-12-02T08:00:00Z"));
    await act(async () => syncSavedReadings());
    expect(account.calls).toEqual(["GET"]);
    expect(s().owner).toBe("u1");
    expect(s().items).toEqual([kept(VIGIL, "Mine", "2026-12-02T08:00:00Z")]);
  });

  it("signing out sends what waits, takes the account's readings off the phone, and nothing is sent after", async () => {
    const account = fakeAccount();
    act(() => s().save({ ...ADVENT, title: "Advent" }, "u1"));
    await act(async () => signOut());
    expect(account.calls[0]).toMatch(/^PUT /);
    expect(s()).toMatchObject({ owner: null, items: [], pending: [] });
    account.calls.length = 0;
    await act(async () => syncSavedReadings());
    expect(account.calls).toEqual([]);
  });
});

describe("what each Saved page lists", () => {
  const reminder = (id: string, over: Partial<Reminder>): Reminder => ({
    id,
    kind: "prayer",
    enabled: true,
    hour: 7,
    minute: 0,
    repeat: { kind: "daily" },
    ...over,
  });
  const praying = (r: Reminder): PrayingItem => ({
    id: r.id,
    hour: r.hour,
    minute: r.minute,
    repeat: r.repeat,
    notify: true,
    href: null,
    edit: null,
    reminder: r,
  });
  const fav = (type: Favorite["type"], slug: string, extra: Partial<Favorite> = {}): Favorite => ({
    id: `${type}-${slug}`,
    type,
    slug,
    title: slug,
    savedAt: "2026-12-01",
    ...extra,
  });
  const HAIL = reminder("rem-hail", {
    prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
  });
  const HAIL_AGAIN = reminder("rem-hail-2", {
    hour: 21,
    prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
  });
  const ROSARY = reminder("rem-rosary", { kind: "rosary" });
  const CHAPLET = reminder("rem-chaplet", { kind: "chaplet" });
  const HOUR = reminder("rem-hour", { kind: "hour", hourKey: "lauds" as never });

  it("the favorite a prayed reminder is: its prayer, or the Rosary's and the Chaplet's guides", () => {
    expect(favoriteKeyOf(HAIL)).toBe("prayer:hail-mary");
    expect(
      favoriteKeyOf(
        reminder("n", { prayer: { type: "novena", slug: "st-jude-novena", title: "St Jude" } }),
      ),
    ).toBe("novena:st-jude-novena");
    expect(favoriteKeyOf(ROSARY)).toBe("guide:how-to-pray-the-rosary");
    expect(favoriteKeyOf(CHAPLET)).toBe("guide:how-to-pray-the-divine-mercy-chaplet");
    expect(favoriteKeyOf(HOUR)).toBeNull();
    expect(favoriteKeyOf(undefined)).toBeNull();
  });

  it("Prayers & Devotions: what is prayed (each once with its favorite), then the prayer-like favorites, newest first", () => {
    const favorites = [
      fav("prayer", "memorare"),
      fav("saint", "saint-agnes"),
      fav("guide", "how-to-pray-the-rosary"),
      fav("prayer", "hail-mary"),
      fav("devotion", "first-saturdays"),
      fav("sacrament", "baptism"),
      fav("spiritual-practice", "lectio-divina"),
      fav("novena", "novena-of-grace"),
      fav("guide", "examination-of-conscience"),
    ];
    const list = prayersAndDevotions(
      [praying(HAIL), praying(ROSARY), praying(HAIL_AGAIN), praying(HOUR)],
      favorites,
    );
    expect(list.map((e) => [e.kind, e.id, e.favorite?.slug ?? null])).toEqual([
      ["praying", "rem-hail", "hail-mary"],
      ["praying", "rem-rosary", "how-to-pray-the-rosary"],
      // The same prayer twice a day: two cards; the favorite is the first one's.
      ["praying", "rem-hail-2", null],
      ["praying", "rem-hour", null],
      ["favorite", "prayer:memorare", "memorare"],
      ["favorite", "devotion:first-saturdays", "first-saturdays"],
      ["favorite", "spiritual-practice:lectio-divina", "lectio-divina"],
      ["favorite", "novena:novena-of-grace", "novena-of-grace"],
      ["favorite", "guide:examination-of-conscience", "examination-of-conscience"],
    ]);
    expect(prayersAndDevotions([], [])).toEqual([]);
  });

  it("Saints holds the saints, Our Lady, Doctors and popes; Sacraments paints the seven in the Catechism's order", () => {
    const favorites = [
      fav("saint", "saint-agnes"),
      fav("prayer", "memorare"),
      fav("marian-title", "our-lady-of-guadalupe"),
      fav("apparition", "lourdes"),
      fav("doctor", "saint-teresa-of-avila"),
      fav("pope", "saint-john-paul-ii"),
      fav("sacrament", "matrimony"),
      fav("sacrament", "the-sacraments-of-the-church"),
      fav("sacrament", "anointing-of-the-sick", { withdrawn: { reason: null } }),
      fav("sacrament", "the-sacrament-of-penance"),
      fav("sacrament", "baptism"),
    ];
    expect(savedSaints(favorites).map((f) => f.slug)).toEqual([
      "saint-agnes",
      "our-lady-of-guadalupe",
      "lourdes",
      "saint-teresa-of-avila",
      "saint-john-paul-ii",
    ]);
    const { painted, plain } = savedSacraments(favorites);
    expect(painted.map((p) => [p.key, p.favorite.slug])).toEqual([
      ["BAPTISM", "baptism"],
      ["RECONCILIATION", "the-sacrament-of-penance"],
      ["MATRIMONY", "matrimony"],
    ]);
    // None of the seven, or no longer listed: a plain card, after the paintings.
    expect(plain.map((f) => f.slug)).toEqual([
      "the-sacraments-of-the-church",
      "anointing-of-the-sick",
    ]);
    expect(savedCounts([praying(HAIL)], favorites, 4)).toEqual({
      prayers: 2,
      readings: 4,
      saints: 5,
      sacraments: 5,
    });
  });

  it("Journals is counted only once its list has come from the server, and not while it has none", () => {
    const two = ["j1", "j2"];
    expect(savedJournalsCount({ entries: two, fetched: true, unavailable: false })).toBe(2);
    expect(savedJournalsCount({ entries: [], fetched: true, unavailable: false })).toBe(0);
    // Not brought yet (a new entry or one opened from a link may be kept): no number.
    expect(savedJournalsCount({ entries: [], fetched: false, unavailable: false })).toBeUndefined();
    expect(
      savedJournalsCount({ entries: two, fetched: false, unavailable: false }),
    ).toBeUndefined();
    // A server without the journal routes yet.
    expect(savedJournalsCount({ entries: two, fetched: true, unavailable: true })).toBeUndefined();
  });

  it("the five pages in the owner's order, and a painting for each of the seven sacraments (4:5)", () => {
    expect(Object.values(SAVED_PAGES)).toEqual([
      "/saved/prayers-devotions",
      "/saved/readings",
      "/saved/saints",
      "/saved/sacraments",
      "/saved/journals",
    ]);
    expect(Object.keys(SACRAMENT_ART).sort()).toEqual(
      SACRAMENT_GROUPS.flatMap((g) => g.keys).sort(),
    );
    for (const source of Object.values(SACRAMENT_ART)) expect(source).toBeTruthy();
    expect(SACRAMENT_ART_ASPECT).toBe(0.8);
  });
});
