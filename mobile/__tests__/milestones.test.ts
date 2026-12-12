/**
 * Milestones (1.4, design D5) behind the page: the website's presets and rules, the calls to
 * docs/api-v1.md §7.12, the phone's copy, and what happens to them offline, sent twice, held
 * for the Terms & Conditions, crossing each other, and when the member goes.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act } from "@testing-library/react-native";

import { clearAccountDataHere, handOver, signOut } from "@/account";
import { ApiError } from "@/api/errors";
import { MilestonesApi, milestoneFailure } from "@/api/milestones";
import { SUPPORTED_LOCALES, translate, type Translate } from "@/i18n";
import {
  keepDraft,
  recordPreset,
  refreshMilestones,
  removeMilestone,
  resetMilestonesForTests,
  savePersonal,
} from "@/milestones/actions";
import { milestonesChanged } from "@/milestones/changed";
import {
  MILESTONE_PRESETS,
  milestoneFrom,
  milestoneName,
  milestoneProblems,
  newPersonalSlug,
  saysTheSame,
  sortMilestones,
  storableWords,
  type Milestone,
} from "@/milestones/model";
import { countWords, failureKey } from "@/milestones/words";
import { useAccount } from "@/store/account";
import {
  forgetMilestones,
  MILESTONES_STORAGE_KEY,
  settleDraft,
  useMilestones,
  type MilestoneDraft,
} from "@/store/milestones";
import {
  AGREEMENT_REQUIRED,
  BROKEN,
  MilestonesServer,
  OFFLINE,
  OLDER,
  TOO_MANY,
  WEBSITE_PRESETS,
} from "./milestonesServer";

let mockServer: MilestonesServer;
jest.mock("@/api/index", () => jest.requireActual("./milestonesServer").apiOf(() => mockServer));

const EMMA = {
  id: "emma",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};
const MARCUS = { ...EMMA, id: "marcus", email: "marcus.bryan@example.com", firstName: "Marcus" };

const store = () => useMilestones.getState();
const server = () => mockServer;
const slugs = () => store().items.map((m) => m.slug);
const posts = () => server().asked.filter((a) => a.startsWith("POST")).length;
const en = ((key, vars) => translate("en", key, vars)) as Translate;
en.locale = "en";

const milestone = (over: Partial<Milestone> = {}): Milestone => ({
  id: "m1",
  tier: "sacrament",
  slug: "baptism",
  title: "Baptism",
  description: null,
  goalId: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  ...over,
});
const baptism = MILESTONE_PRESETS.sacrament[0]!;
const confirmation = MILESTONE_PRESETS.sacrament[1]!;

beforeEach(() => {
  mockServer = new MilestonesServer();
  resetMilestonesForTests();
  forgetMilestones();
  useAccount.setState({ user: EMMA, previous: null, agreementRequired: false });
});

describe("the website's presets", () => {
  it("are the same thirteen, in the same order, with the titles it stores", () => {
    for (const tier of ["sacrament", "spiritual"] as const) {
      expect(MILESTONE_PRESETS[tier].map((p) => [p.slug, p.title])).toEqual(WEBSITE_PRESETS[tier]);
      expect(MILESTONE_PRESETS[tier].every((p) => p.tier === tier)).toBe(true);
    }
  });

  it("have a name in each of the 12 languages, their own title in English", () => {
    const presets = [...MILESTONE_PRESETS.sacrament, ...MILESTONE_PRESETS.spiritual];
    for (const { name, title } of presets) expect(translate("en", name)).toBe(title);
    // None of the others falls back on English: French has this one word in common with it.
    const sameAsEnglish = SUPPORTED_LOCALES.filter((l) => l !== "en").flatMap((l) =>
      presets.filter((p) => translate(l, p.name) === p.title).map((p) => `${l} ${p.slug}`),
    );
    expect(sameAsEnglish).toEqual(["fr confirmation"]);
  });

  it("show their name to the reader; what a member wrote stays as it was written", () => {
    const es = ((key, vars) => translate("es", key, vars)) as Translate;
    expect(milestoneName(milestone(), es)).toBe("Bautismo");
    // The website's rule: a preset's slug that was kept with another title shows that title.
    expect(milestoneName(milestone({ title: "My baptism day" }), es)).toBe("My baptism day");
    expect(milestoneName(milestone({ tier: "spiritual" }), es)).toBe("Baptism");
    const own = milestone({ tier: "personal", slug: "personal-1", title: "Baptism" });
    expect(milestoneName(own, es)).toBe("Baptism");
  });
});

describe("what a milestone is", () => {
  it("is read from an answer or the phone, and anything else is not one", () => {
    const whole = milestone({ description: "At Saint Rita", goalId: "g1" });
    expect(milestoneFrom({ ...whole, later: "a field this app does not know" })).toEqual(whole);
    expect(milestoneFrom({ ...whole, description: "", goalId: undefined })).toEqual(
      milestone({ description: null, goalId: null }),
    );
    for (const x of [null, 3, "m1", {}, { ...whole, id: "" }, { ...whole, tier: "virtue" }]) {
      expect(milestoneFrom(x)).toBeNull();
    }
  });

  it("stands in the server's order, each once", () => {
    const at = (id: string, tier: Milestone["tier"], second: number) =>
      milestone({ id, tier, slug: id, createdAt: `2026-12-01T08:00:0${second}.000Z` });
    const items = [
      at("p1", "personal", 9),
      at("s1", "sacrament", 1),
      at("v1", "spiritual", 5),
      at("s2", "sacrament", 3),
      at("s3", "sacrament", 3),
      at("s1", "sacrament", 1),
    ];
    expect(sortMilestones(items).map((m) => m.id)).toEqual(["s3", "s2", "s1", "v1", "p1"]);
  });

  it("keeps the member's words as the server cleans them, and knows when they are the same", () => {
    expect(storableWords({ title: " My wedding\0 ", description: "Line\r\ntwo \n" })).toEqual({
      title: "My wedding",
      description: "Line\ntwo",
    });
    expect(storableWords({ title: "x", description: "  " }).description).toBeNull();
    const kept = milestone({ title: "My wedding", description: null });
    expect(saysTheSame(kept, { title: "My wedding ", description: "\n" })).toBe(true);
    expect(saysTheSame(kept, { title: "Our wedding", description: "" })).toBe(false);
    expect(saysTheSame(kept, { title: "My wedding", description: "In May" })).toBe(false);
  });

  it("needs a title, and keeps to the website's limits", () => {
    const problems = (title: string, description = "") => milestoneProblems({ title, description });
    expect(problems(" \n ")).toEqual({ title: "required", description: null });
    expect(problems("x".repeat(200), "y".repeat(4000))).toEqual({ title: null, description: null });
    expect(problems("x".repeat(201), "y".repeat(4001))).toEqual({
      title: "tooLong",
      description: "tooLong",
    });
  });

  it("gets a slug of its own that the server takes", () => {
    const made = Array.from({ length: 50 }, newPersonalSlug);
    // The server's own rule for them (src/lib/api-v1/milestones.ts there).
    for (const slug of made) expect(slug).toMatch(/^personal-[0-9A-Za-z_-]{1,100}$/);
    expect(new Set(made).size).toBe(50);
  });
});

describe("the calls", () => {
  const calls = (answers: unknown[]) => {
    const send = jest.fn(async (..._call: unknown[]) => answers.shift());
    return { send, api: new MilestonesApi({ send: send as never }) };
  };

  it("reads every page the server counts, and leaves out what it cannot read", async () => {
    const { send, api } = calls([
      { items: [milestone(), { id: "x" }], page: { number: 1, size: 100, total: 3, count: 2 } },
      { items: [milestone({ id: "m2", slug: "confirmation" })], page: { count: 2 } },
    ]);
    expect((await api.list()).map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(send.mock.calls).toEqual([
      ["GET", "/me/milestones?page=1&pageSize=100", undefined, { auth: true }],
      ["GET", "/me/milestones?page=2&pageSize=100", undefined, { auth: true }],
    ]);
  });

  it("takes nothing for a list that is not one, and never asks without end", async () => {
    await expect(calls([null]).api.list()).rejects.toMatchObject({ status: 500 });
    await expect(calls([{ items: "none" }]).api.list()).rejects.toMatchObject({ status: 500 });
    const send = jest.fn(async () => ({ items: [], page: { count: 1_000_000 } }));
    await expect(new MilestonesApi({ send: send as never }).list()).resolves.toEqual([]);
    expect(send).toHaveBeenCalledTimes(50);
  });

  it("records a preset by its slug alone, and a personal one with the member's words", async () => {
    const { send, api } = calls(Array.from({ length: 3 }, () => ({ milestone: milestone() })));
    await api.recordPreset("sacrament", "baptism");
    await api.recordPersonal("personal-1", { title: "My wedding", description: "In May" });
    await api.recordPersonal("personal-2", { title: "My wedding", description: null });
    expect(send.mock.calls.map((c) => [c[0], c[1], c[2]])).toEqual([
      ["POST", "/me/milestones", { tier: "sacrament", slug: "baptism" }],
      [
        "POST",
        "/me/milestones",
        {
          tier: "personal",
          slug: "personal-1",
          title: "My wedding",
          description: "In May",
        },
      ],
      ["POST", "/me/milestones", { tier: "personal", slug: "personal-2", title: "My wedding" }],
    ]);
    await expect(calls([{}]).api.recordPreset("sacrament", "baptism")).rejects.toMatchObject({
      status: 500,
    });
  });

  it("removes one by its id", async () => {
    const { send, api } = calls([null]);
    await api.remove("a/b");
    expect(send).toHaveBeenCalledWith("DELETE", "/me/milestones/a%2Fb", undefined, { auth: true });
  });

  it("tells apart what went wrong, each with its own words", () => {
    const failures = [OFFLINE, OLDER, TOO_MANY, AGREEMENT_REQUIRED, BROKEN].map(milestoneFailure);
    expect(failures).toEqual(["offline", "unavailable", "rate_limited", "agreement", "server"]);
    expect(milestoneFailure(new ApiError("invalid_request", 400))).toBe("invalid");
    expect(milestoneFailure(new ApiError("invalid_request", 413))).toBe("invalid");
    // Another 403 is not the Agreement's.
    expect(milestoneFailure(new ApiError("forbidden", 403))).toBe("server");
    expect(milestoneFailure(new Error("a bug"))).toBe("server");
    expect(en(failureKey("record", "offline"))).toMatch(/^No answer came back/);
    expect(en(failureKey("remove", "server"))).toBe(
      "Could not remove that milestone. Please try again.",
    );
    // Saving the member's words: each sentence says they are still there.
    for (const failure of ["offline", "rate_limited", "agreement", "invalid", "server"] as const) {
      expect(en(failureKey("save", failure))).toMatch(/Your writing is still here/);
    }
  });

  it("counts in the reader's plural", () => {
    expect([0, 1, 2].map((n) => countWords(en, n))).toEqual([
      "None recorded yet.",
      "1 milestone recorded.",
      "2 milestones recorded.",
    ]);
    const pl = ((key, vars) => translate("pl", key, vars)) as Translate;
    pl.locale = "pl";
    expect([1, 3, 5].map((n) => countWords(pl, n))).toEqual([
      "1 zapisany kamień milowy.",
      "3 zapisane kamienie milowe.",
      "5 zapisanych kamieni milowych.",
    ]);
  });
});

describe("the phone's copy", () => {
  it("is the last list, kept for offline reading with the member it belongs to", async () => {
    server().add("sacrament", "baptism", "Baptism");
    await refreshMilestones();
    const kept = JSON.parse((await AsyncStorage.getItem(MILESTONES_STORAGE_KEY))!) as {
      state: Record<string, unknown>;
    };
    expect(kept.state).toEqual({
      owner: "emma",
      items: server().items,
      fetched: true,
      draft: null,
    });
  });

  it("is read back, and what is not a milestone or a draft is left out", async () => {
    const restore = async (state: unknown) => {
      await AsyncStorage.setItem(MILESTONES_STORAGE_KEY, JSON.stringify({ state, version: 1 }));
      await useMilestones.persist.rehydrate();
      return store();
    };
    const draft = { slug: "personal-1", title: "My wedding", description: "" };
    expect(
      await restore({ owner: "emma", items: [milestone(), { id: 4 }], fetched: true, draft }),
    ).toMatchObject({ owner: "emma", items: [milestone()], fetched: true, draft });
    expect(await restore({ owner: 7, items: "x", fetched: 1, draft: { title: 1 } })).toMatchObject({
      owner: null,
      items: [],
      fetched: false,
      draft: null,
    });
    // A draft without the slug it was made under gets one, so it can still be saved.
    const { draft: repaired } = await restore({ draft: { title: "My wedding", description: "" } });
    expect(repaired).toMatchObject({ title: "My wedding", slug: expect.stringMatching(/^pers/) });
  });

  it("is another member's no longer once someone else claims it", () => {
    store().claim("emma");
    store().setList([milestone()]);
    store().setDraft({ slug: "personal-1", title: "My wedding", description: "" });
    store().claim("emma");
    expect(store().items).toHaveLength(1);
    store().claim("marcus");
    expect(store()).toMatchObject({ owner: "marcus", items: [], fetched: false, draft: null });
  });

  it("lets go of unsaved words the server has after all, and of nothing else", () => {
    const draft: MilestoneDraft = { slug: "personal-1", title: "My wedding", description: "" };
    const recorded = milestone({ tier: "personal", slug: "personal-1", title: "My wedding" });
    expect(settleDraft(null, [recorded])).toBeNull();
    expect(settleDraft(draft, [milestone()])).toBe(draft);
    expect(settleDraft(draft, [recorded])).toBeNull();
    // Changed since: what is in the list stays, and the new words are another milestone.
    const changed = settleDraft({ ...draft, title: "Our wedding" }, [recorded]);
    expect(changed).toMatchObject({ title: "Our wedding", description: "" });
    expect(changed!.slug).not.toBe("personal-1");
  });
});

describe("asking for the list", () => {
  it("keeps the copy when the server cannot be reached, and says why", async () => {
    server().add("sacrament", "baptism", "Baptism");
    await refreshMilestones();
    server().down = OFFLINE;
    expect(await refreshMilestones()).toEqual({ ok: false, failure: "offline" });
    server().down = BROKEN;
    expect(await refreshMilestones()).toEqual({ ok: false, failure: "server" });
    expect(slugs()).toEqual(["baptism"]);
  });

  it("remembers an older server only until a newer one answers", async () => {
    server().down = OLDER;
    expect(await refreshMilestones()).toEqual({ ok: false, failure: "unavailable" });
    expect(store().unavailable).toBe(true);
    server().down = null;
    expect((await refreshMilestones()).ok).toBe(true);
    expect(store().unavailable).toBe(false);
  });

  it("is one request however many ask at once", async () => {
    await Promise.all([refreshMilestones(), refreshMilestones(), refreshMilestones()]);
    expect(server().asked).toEqual(["GET /me/milestones"]);
    await refreshMilestones();
    expect(server().asked).toHaveLength(2);
  });

  it("asks for nothing when nobody is signed in", async () => {
    useAccount.setState({ user: null });
    expect(await refreshMilestones()).toEqual({ ok: false, failure: "signed_out" });
    expect(server().asked).toEqual([]);
  });

  it("never undoes with an old answer what was done meanwhile", async () => {
    server().add("spiritual", "retreat", "Spiritual Retreat");
    // The list is on its way back, as it was before these two changes.
    let arrive = () => {};
    const slow = new Promise<void>((resolve) => (arrive = resolve));
    let first = true;
    server().wait = (method) => {
      if (method !== "GET" || !first) return undefined;
      first = false;
      return slow;
    };
    const list = refreshMilestones();
    await recordPreset(baptism);
    await removeMilestone("m1");
    arrive();
    await list;
    expect(slugs()).toEqual(["baptism"]);
    // The old answer was put aside and the list asked for again.
    expect(server().asked.filter((a) => a.startsWith("GET"))).toHaveLength(2);
  });
});

describe("recording and removing", () => {
  it("records a preset once, however often it is sent", async () => {
    const [one, two] = await Promise.all([recordPreset(baptism), recordPreset(baptism)]);
    expect([one.ok, two.ok]).toEqual([true, true]);
    await recordPreset(baptism);
    expect(slugs()).toEqual(["baptism"]);
    expect(server().items).toHaveLength(1);
  });

  it("finds it recorded when only the answer was lost", async () => {
    server().loseAnswers = 1;
    expect(await recordPreset(baptism)).toEqual({ ok: false, failure: "offline" });
    expect(slugs()).toEqual([]);
    expect(await recordPreset(baptism)).toMatchObject({ ok: true, value: { slug: "baptism" } });
    expect(server().items).toHaveLength(1);
  });

  it("says each refusal for what it is, and records nothing", async () => {
    for (const [down, failure] of [
      [OFFLINE, "offline"],
      [TOO_MANY, "rate_limited"],
      [BROKEN, "server"],
    ] as const) {
      server().down = down;
      expect(await recordPreset(baptism)).toEqual({ ok: false, failure });
    }
    server().down = null;
    server().agreed = false;
    expect(await recordPreset(baptism)).toEqual({ ok: false, failure: "agreement" });
    server().down = OLDER;
    expect(await recordPreset(baptism)).toEqual({ ok: false, failure: "unavailable" });
    expect(store()).toMatchObject({ items: [], unavailable: true });
  });

  it("removes one, also while the Terms & Conditions wait, and one that is gone already", async () => {
    const { id } = server().add("sacrament", "baptism", "Baptism");
    await refreshMilestones();
    server().agreed = false;
    server().loseAnswers = 1;
    expect(await removeMilestone(id)).toEqual({ ok: false, failure: "offline" });
    expect(slugs()).toEqual(["baptism"]);
    expect(await removeMilestone(id)).toEqual({ ok: true, value: undefined });
    expect(slugs()).toEqual([]);
  });
});

describe("a personal milestone", () => {
  const words = { title: "My wedding", description: "" };

  it("is recorded in the member's words, and nothing is left to save", async () => {
    const saved = await savePersonal("emma", "personal-1", {
      title: "  My wedding ",
      description: "At Saint Rita\r\nin May ",
    });
    expect(saved).toMatchObject({
      ok: true,
      value: { title: "My wedding", description: "At Saint Rita\nin May", tier: "personal" },
    });
    expect(store().draft).toBeNull();
    expect(slugs()).toEqual(["personal-1"]);
  });

  it("keeps every word as it was typed until the server has them", async () => {
    server().down = OFFLINE;
    const typed = { title: "My wedding ", description: "In May\n" };
    expect(await savePersonal("emma", "personal-1", typed)).toEqual({
      ok: false,
      failure: "offline",
    });
    expect(store().draft).toEqual({ slug: "personal-1", ...typed });
  });

  it("is recorded once when only the answer was lost", async () => {
    server().loseAnswers = 1;
    expect((await savePersonal("emma", "personal-1", words)).ok).toBe(false);
    expect((await savePersonal("emma", "personal-1", words)).ok).toBe(true);
    expect(server().items).toHaveLength(1);
    expect(store().items).toHaveLength(1);
    // Left alone instead, the next list shows it, and there is nothing to save any more.
    server().loseAnswers = 1;
    await savePersonal("emma", "personal-2", { title: "My jubilee", description: "" });
    expect(store().draft).not.toBeNull();
    await refreshMilestones();
    expect(store().draft).toBeNull();
    expect(slugs()).toEqual(["personal-2", "personal-1"]);
  });

  it("is recorded once, in the latest words, when they were changed after a lost answer", async () => {
    server().loseAnswers = 1;
    await savePersonal("emma", "personal-1", words);
    const changed = { title: "Our wedding", description: "In May" };
    expect(await savePersonal("emma", "personal-1", changed)).toMatchObject({
      ok: true,
      value: changed,
    });
    expect(server().items).toMatchObject([{ slug: "personal-1", ...changed }]);
    expect(store().items).toEqual(server().items);
  });

  it("ends the same when changing it is cut off at any point", async () => {
    const changed = { title: "Our wedding", description: "" };
    // The first try is recorded and its answer lost; then so many more answers are lost.
    for (const lost of [1, 2, 3]) {
      mockServer = new MilestonesServer();
      forgetMilestones();
      server().loseAnswers = 1;
      await savePersonal("emma", "personal-1", words);
      server().loseAnswers = lost;
      let tries = 0;
      while (!(await savePersonal("emma", "personal-1", changed)).ok) {
        tries += 1;
        expect(store().draft).toEqual({ slug: "personal-1", ...changed });
      }
      expect([lost, tries > 0]).toEqual([lost, true]);
      expect(server().items.map((m) => m.title)).toEqual(["Our wedding"]);
      expect(store().items).toEqual(server().items);
      expect(store().draft).toBeNull();
    }
  });

  it("keeps what the form had when it closes, for the member who opened it only", () => {
    const draft = { slug: "personal-1", ...words };
    keepDraft("emma", draft);
    expect(store()).toMatchObject({ owner: "emma", draft });
    keepDraft("emma", null);
    expect(store().draft).toBeNull();
    useAccount.setState({ user: MARCUS });
    keepDraft("emma", draft);
    keepDraft(null, draft);
    expect(store().draft).toBeNull();
  });

  it("is never recorded for another member than the one who wrote it", async () => {
    const gone = { ok: false, failure: "signed_out" };
    useAccount.setState({ user: MARCUS });
    expect(await savePersonal("emma", "personal-1", words)).toEqual(gone);
    expect(await savePersonal(null, "personal-1", words)).toEqual(gone);
    expect(server().asked).toEqual([]);
    expect(store()).toMatchObject({ items: [], draft: null });
  });
});

describe("milestonesChanged()", () => {
  const earned = milestone({
    id: "m9",
    tier: "personal",
    slug: "goal-g1",
    title: "Pray the Rosary daily",
    goalId: "g1",
  });

  it("brings a finished goal's milestone without the page asking", async () => {
    await refreshMilestones();
    server().add("personal", "goal-g1", "Pray the Rosary daily", { goalId: "g1" });
    milestonesChanged();
    await act(async () => {});
    expect(slugs()).toEqual(["goal-g1"]);
  });

  it("puts aside a list that was asked for before the goal was finished", async () => {
    let arrive = () => {};
    const slow = new Promise<void>((resolve) => (arrive = resolve));
    server().wait = () => slow;
    const list = refreshMilestones();
    server().add("personal", "goal-g1", "Pray the Rosary daily", { goalId: "g1" });
    milestonesChanged();
    arrive();
    await list;
    expect(slugs()).toEqual(["goal-g1"]);
  });

  it("shows the milestone at once when it is handed over, also offline", async () => {
    server().down = OFFLINE;
    milestonesChanged(earned);
    expect(store().items).toEqual([earned]);
    await act(async () => {});
    expect(store().items).toEqual([earned]);
  });

  it("never throws and asks for nothing when nobody is signed in", async () => {
    useAccount.setState({ user: null });
    expect(() => milestonesChanged(earned)).not.toThrow();
    await act(async () => {});
    expect(server().asked).toEqual([]);
    expect(store().items).toEqual([]);
  });
});

describe("the member goes", () => {
  const seeded = () => {
    store().claim("emma");
    store().setList([milestone()]);
    store().setDraft({ slug: "personal-1", title: "My wedding", description: "" });
  };
  const forgotten = { owner: null, items: [], fetched: false, draft: null };

  it("takes the milestones and the unsaved words along when signing out", async () => {
    seeded();
    await act(async () => signOut());
    expect(store()).toMatchObject(forgotten);
  });

  it("leaves none for another account that signs in, and keeps them for the same one", async () => {
    seeded();
    const previous = { favorites: [], parishId: null };
    useAccount.setState({ previous: { id: "emma", ...previous } });
    await act(async () => handOver("emma"));
    expect(store().items).toHaveLength(1);
    useAccount.setState({ previous: { id: "emma", ...previous } });
    await act(async () => handOver("marcus"));
    expect(store()).toMatchObject(forgotten);
  });

  it("forgets them with the deleted account", async () => {
    seeded();
    await act(async () => clearAccountDataHere());
    expect(store()).toMatchObject(forgotten);
  });

  it("writes nothing that arrives after they have gone, for anyone", async () => {
    const leave: [string, () => Promise<void> | void][] = [
      ["signed out", () => signOut()],
      ["deleted", () => clearAccountDataHere()],
      [
        "another member",
        async () => {
          await signOut();
          handOver("marcus");
          useAccount.setState({ user: MARCUS });
          store().claim("marcus");
        },
      ],
    ];
    const asks: [string, () => Promise<{ ok: boolean }>][] = [
      ["list", () => refreshMilestones()],
      ["record", () => recordPreset(confirmation)],
      ["remove", () => removeMilestone("m1")],
      ["save", () => savePersonal("emma", "personal-9", { title: "My wedding", description: "" })],
    ];
    for (const [how, go] of leave) {
      for (const [what, ask] of asks) {
        mockServer = new MilestonesServer();
        resetMilestonesForTests();
        forgetMilestones();
        useAccount.setState({ user: EMMA, previous: null });
        server().add("sacrament", "baptism", "Baptism");
        let arrive = () => {};
        const slow = new Promise<void>((resolve) => (arrive = resolve));
        server().wait = () => slow;
        const answer = ask();
        await act(async () => go());
        arrive();
        expect([how, what, await answer]).toEqual([
          how,
          what,
          { ok: false, failure: "signed_out" },
        ]);
        expect([how, what, store().items, store().draft]).toEqual([how, what, [], null]);
        expect(store().owner).toBe(how === "another member" ? "marcus" : null);
      }
    }
  });

  it("lets the next member ask at once, whatever the last one was still waiting for", async () => {
    let arrive = () => {};
    const slow = new Promise<void>((resolve) => (arrive = resolve));
    server().wait = () => slow;
    const emmas = refreshMilestones();
    await act(async () => signOut());
    useAccount.setState({ user: MARCUS });
    server().wait = () => undefined;
    server().add("sacrament", "baptism", "Baptism");
    expect((await refreshMilestones()).ok).toBe(true);
    arrive();
    expect(await emmas).toEqual({ ok: false, failure: "signed_out" });
    expect(store()).toMatchObject({ owner: "marcus", fetched: true });
    expect(posts()).toBe(0);
  });
});
