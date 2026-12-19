/**
 * Milestones (1.4, design D5) behind the page: the website's presets and rules, the calls to
 * docs/api-v1.md §7.12, the phone's copy, and what happens to them offline (they are recorded on
 * this phone and go by themselves, once), sent twice, held for the Terms & Conditions, crossing
 * each other, and when the member goes.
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
  sendMilestoneAgain,
} from "@/milestones/actions";
import { milestonesChanged } from "@/milestones/changed";
import {
  MILESTONE_PRESETS,
  ORDERS_WITHOUT_DEGREE,
  milestoneFrom,
  milestoneName,
  milestoneProblems,
  newPersonalSlug,
  sortMilestones,
  storableWords,
  type Milestone,
  type MilestoneWords,
} from "@/milestones/model";
import {
  listWith,
  saysTheSame,
  stillWaiting,
  unsentMilestonesFrom,
  type WaitingMilestone,
} from "@/milestones/unsent";
import { countWords, removeFailure, savedWords, whyNotThere } from "@/milestones/words";
import { useAccount } from "@/store/account";
import {
  findMilestone,
  forgetMilestones,
  giveBackMilestones,
  MILESTONES_STORAGE_KEY,
  milestonesHere,
  NEW_MILESTONE,
  sendWaitingMilestones,
  takeUnsentMilestones,
  useMilestones,
} from "@/store/milestones";
import {
  AGREEMENT_REQUIRED,
  BROKEN,
  MilestonesServer,
  OFFLINE,
  OLDER,
  TOO_MANY,
  UNOFFERED,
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
/** Those the account is known to have, and those the page shows. */
const slugs = () => store().items.map((m) => m.slug);
const shown = () => milestonesHere(store()).map((m) => m.slug);
/** How a milestone that is only on this phone stands. */
const only = (why: WaitingMilestone["why"] = null) => ({ is: "new", why });
/** What a form saves. */
const saving = (title: string, description = "", id: string | null = null) =>
  savePersonal({ fields: { title, description }, id });
const waiting = (over: Partial<WaitingMilestone> = {}): WaitingMilestone => ({
  ...{ id: "personal-1", tier: "personal", title: "My wedding", description: null },
  ...{ at: "2026-12-02T08:00:00.000Z", sent: false, why: null },
  ...over,
});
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
  it("are the fifteen it offers, in the same order, with the titles it stores", () => {
    for (const tier of ["sacrament", "spiritual"] as const) {
      expect(MILESTONE_PRESETS[tier].map((p) => [p.slug, p.title])).toEqual(
        WEBSITE_PRESETS[tier].filter(([slug]) => !UNOFFERED.includes(slug)),
      );
      expect(MILESTONE_PRESETS[tier].every((p) => p.tier === tier)).toBe(true);
    }
    expect(MILESTONE_PRESETS.sacrament.length + MILESTONE_PRESETS.spiritual.length).toBe(15);
    // 1.4's Holy Orders without its order is still known, by the website's own title.
    const [slug, title] = WEBSITE_PRESETS.sacrament.find(([known]) => known === "holy-orders")!;
    expect([ORDERS_WITHOUT_DEGREE.slug, ORDERS_WITHOUT_DEGREE.title]).toEqual([slug, title]);
  });

  it("have a name in each of the 12 languages, their own title in English but where 1.5 renamed it", () => {
    const presets = [...MILESTONE_PRESETS.sacrament, ...MILESTONE_PRESETS.spiritual];
    const renamed = presets
      .filter(({ name, title }) => translate("en", name) !== title)
      .map((p) => [p.slug, translate("en", p.name)]);
    // The stored titles never change; only the words shown do (as on the website).
    expect(renamed).toEqual([
      ["reconciliation", "First Confession"],
      ["holy-orders-deacon", "Holy Orders: Deacon"],
      ["holy-orders-priest", "Holy Orders: Priest"],
      ["holy-orders-bishop", "Holy Orders: Bishop"],
    ]);
    // None of the others falls back on English: French has this one word in common with it.
    const sameAsEnglish = SUPPORTED_LOCALES.filter((l) => l !== "en").flatMap((l) =>
      presets.filter((p) => translate(l, p.name) === p.title).map((p) => `${l} ${p.slug}`),
    );
    expect(sameAsEnglish).toEqual(["fr confirmation"]);
  });

  it("show their name to the reader; what a member wrote stays as it was written", () => {
    const es = ((key, vars) => translate("es", key, vars)) as Translate;
    expect(milestoneName(milestone(), es)).toBe("Bautismo");
    // 1.5: First Confession, Holy Orders by its order, and 1.4's Holy Orders without one.
    const en = ((key, vars) => translate("en", key, vars)) as Translate;
    const named = (slug: string, title: string) => milestoneName(milestone({ slug, title }), en);
    expect(named("reconciliation", "First Reconciliation")).toBe("First Confession");
    expect(named("holy-orders-priest", "Holy Orders (Priest)")).toBe("Holy Orders: Priest");
    expect(named("holy-orders", "Holy Orders")).toBe("Holy Orders");
    // Holy Orders' own name, which begins each order's ("Orden sagrado: Diácono"); the
    // Sacraments page keeps its title ("Orden sacerdotal").
    expect(milestoneName(milestone({ slug: "holy-orders", title: "Holy Orders" }), es)).toBe(
      "Orden sagrado",
    );
    expect(translate("es", "sacrament.holyOrders")).toBe("Orden sacerdotal");
    const pl = ((key, vars) => translate("pl", key, vars)) as Translate;
    expect(milestoneName(milestone({ slug: "holy-orders", title: "Holy Orders" }), pl)).toBe(
      "Sakrament święceń",
    );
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
    const mine = { tier: "personal" as const, title: "My wedding", description: null };
    expect(saysTheSame(kept, mine)).toBe(true);
    expect(saysTheSame(kept, { ...mine, title: "Our wedding" })).toBe(false);
    expect(saysTheSame(kept, { ...mine, description: "In May" })).toBe(false);
    // A preset says what the website does: its title there may have been another one.
    expect(saysTheSame(kept, { ...mine, tier: "sacrament", title: "Matrimony" })).toBe(true);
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

  it("takes nothing for a list that is not one", async () => {
    await expect(calls([null]).api.list()).rejects.toMatchObject({ status: 500 });
    await expect(calls([{ items: "none" }]).api.list()).rejects.toMatchObject({ status: 500 });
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
    expect(en(removeFailure("offline", true))).toMatch(/^This needs the internet/);
    // Round 4, round 2: the phone online, Via Fidei is not answering.
    expect(en(removeFailure("offline", false))).toMatch(/^Via Fidei isn't answering right now/);
    expect(en(removeFailure("server"))).toBe("Could not remove that milestone. Please try again.");
    // Saving the member's words: each sentence says that they are still there.
    for (const why of ["agreement", "invalid"] as const) {
      expect(en(whyNotThere("personal", why))).toMatch(
        /(Your writing|What you wrote) is still here/,
      );
    }
    for (const why of ["rate_limited", "server"] as const) {
      expect(en(whyNotThere("personal", why))).toMatch(/kept on this device and sent again by/);
      expect(whyNotThere("sacrament", why)).toBe(whyNotThere("personal", why));
    }
    expect(whyNotThere("sacrament", "agreement")).toBe("milestones.held");
  });

  it("says where one was recorded: in the account, or on this phone so far", () => {
    expect(savedWords(en, milestone())).toBe("“Baptism” has been recorded.");
    expect(savedWords(en, { ...milestone(), waits: { is: "new", why: null } }, true)).toBe(
      "Baptism. Saved on this device. It goes to your account when you are online again.",
    );
    expect(savedWords(en, { ...milestone(), waits: { is: "new", why: null } }, false)).toBe(
      "Baptism. Saved on this device. It goes to your account once Via Fidei answers again.",
    );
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
  const words: MilestoneWords = { title: "My wedding ", description: "" };

  it("is the last list, kept for offline reading with the member it belongs to", async () => {
    server().add("sacrament", "baptism", "Baptism");
    await refreshMilestones();
    const kept = async () =>
      (
        JSON.parse((await AsyncStorage.getItem(MILESTONES_STORAGE_KEY))!) as {
          state: Record<string, unknown>;
        }
      ).state;
    const list = { owner: "emma", items: server().items, fetched: true };
    expect(await kept()).toEqual({ ...list, drafts: {}, waiting: [], gone: [] });
    server().down = OFFLINE;
    await recordPreset(confirmation);
    await new Promise((r) => setImmediate(r));
    expect(await kept()).toMatchObject({
      ...list,
      waiting: [{ id: "confirmation", tier: "sacrament", title: "Confirmation", sent: true }],
    });
  });

  it("is read back, and what is not a milestone or unsaved words is left out", async () => {
    const restore = async (state: unknown) => {
      await AsyncStorage.setItem(MILESTONES_STORAGE_KEY, JSON.stringify({ state, version: 1 }));
      await useMilestones.persist.rehydrate();
      return store();
    };
    const whole = {
      ...{ owner: "emma", items: [milestone()], fetched: true, drafts: { new: words } },
      ...{ waiting: [waiting({ sent: true, why: "server" })], gone: ["retreat"] },
    };
    expect(await restore(whole)).toMatchObject(whole);
    expect(
      await restore({
        ...{ owner: 7, items: [{ id: 4 }], fetched: 1, drafts: { new: { title: 1 }, x: null } },
        waiting: [{ id: "personal-1" }, { ...waiting(), tier: "virtue" }, waiting({ id: "" }), 3],
        gone: [null, 4],
      }),
    ).toMatchObject({
      ...{ owner: null, items: [], fetched: false, drafts: {}, waiting: [], gone: [] },
    });
    expect(unsentMilestonesFrom({ waiting: [{ ...waiting(), at: 1, why: "x" }] }).waiting).toEqual([
      waiting({ at: "" }),
    ]);
  });

  it("is another member's no longer once someone else claims it", () => {
    store().claim("emma");
    store().setList([milestone()]);
    store().setDraft(NEW_MILESTONE, words);
    store().wait(waiting());
    store().claim("emma");
    expect(store()).toMatchObject({ items: [{}], drafts: { new: words }, waiting: [{}] });
    store().claim("marcus");
    const nothing = { items: [], fetched: false, drafts: {}, waiting: [], gone: [] };
    expect(store()).toMatchObject({ owner: "marcus", ...nothing });
  });

  it("what waits is settled once the account is known to have it, in the same words", () => {
    const there = milestone({ tier: "personal", slug: "personal-1", title: "My wedding" });
    expect(stillWaiting([waiting()], [milestone()])).toEqual([waiting()]);
    expect(stillWaiting([waiting()], [there])).toEqual([]);
    // Written anew here since: that is still to go.
    const changed = waiting({ title: "Our wedding" });
    expect(stillWaiting([changed], [there])).toEqual([changed]);
    const preset = waiting({ id: "baptism", tier: "sacrament", title: "Baptism" });
    expect(stillWaiting([preset], [milestone({ title: "Holy Baptism" })])).toEqual([]);
  });

  it("the page has what waits among the others, newest first, and not what was removed", () => {
    const items = [
      milestone(),
      milestone({ id: "m2", tier: "personal", slug: "personal-0", title: "My jubilee" }),
    ];
    expect(listWith(items, [], [])).toBe(items);
    const list = listWith(items, [waiting({ why: "server" })], ["baptism"]);
    expect(list.map((m) => [m.slug, m.waits])).toEqual([
      ["personal-1", only("server")],
      ["personal-0", undefined],
    ]);
    // Recorded again under its slug, what was written last is the one that is shown.
    const again = listWith(items, [waiting({ id: "personal-0", title: "Our jubilee" })], []);
    expect(again.map((m) => m.title)).toEqual(["Baptism", "Our jubilee"]);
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
    await removeMilestone({ id: "m1", slug: "retreat" });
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

  it("offline any number are recorded here, and go by themselves, once, in their order", async () => {
    server().down = OFFLINE;
    expect(await recordPreset(confirmation)).toMatchObject({
      ok: true,
      value: { slug: "confirmation", title: "Confirmation", waits: only() },
    });
    await new Promise((r) => setTimeout(r, 2));
    expect((await recordPreset(baptism)).ok).toBe(true);
    expect((await saving("My wedding", "In May")).ok).toBe(true);
    const own = shown()[2]!;
    expect(shown()).toEqual(["baptism", "confirmation", own]);
    expect(slugs()).toEqual([]);
    expect(await sendWaitingMilestones()).toBe("offline");
    server().down = null;
    server().asked = [];
    expect(await sendWaitingMilestones()).toBe("done");
    expect(server().items.map((m) => m.slug)).toEqual(["confirmation", "baptism", own]);
    expect(server().asked).toHaveLength(3);
    expect(milestonesHere(store())).toEqual(store().items);
    expect(store().items).toHaveLength(3);
    expect(await sendWaitingMilestones()).toBe("done");
    expect(server().asked).toHaveLength(3);
  });

  it("finds it recorded when only the answer was lost", async () => {
    server().loseAnswers = 1;
    expect(await recordPreset(baptism)).toMatchObject({ ok: true, value: { waits: only() } });
    expect(slugs()).toEqual([]);
    expect(await sendMilestoneAgain("baptism")).toMatchObject({
      ok: true,
      value: { slug: "baptism" },
    });
    expect(findMilestone(store(), "baptism")).not.toHaveProperty("waits");
    expect(server().items).toHaveLength(1);
  });

  it("says each refusal for what it is, and keeps it with the reason until it can go", async () => {
    for (const [down, failure] of [
      [TOO_MANY, "rate_limited"],
      [BROKEN, "server"],
    ] as const) {
      server().down = down;
      expect(await recordPreset(baptism)).toEqual({ ok: false, failure, id: "baptism" });
      expect(findMilestone(store(), "baptism")!.waits).toEqual(only(failure));
    }
    server().down = null;
    server().agreed = false;
    const held = { ok: false, failure: "agreement", id: "baptism" };
    expect(await recordPreset(baptism)).toEqual(held);
    expect(useAccount.getState().agreementRequired).toBe(true);
    expect(await sendWaitingMilestones()).toBe("held");
    useAccount.getState().setAgreementRequired(false);
    server().down = OLDER;
    expect(await recordPreset(baptism)).toMatchObject({ ok: false, failure: "unavailable" });
    expect(store()).toMatchObject({ items: [], unavailable: true });
    // A newer server, with the Terms & Conditions accepted: it is recorded, once.
    server().down = null;
    server().agreed = true;
    expect(await sendWaitingMilestones()).toBe("done");
    expect(store()).toMatchObject({ items: [{ slug: "baptism" }], unavailable: false });
  });

  it("removes one, also while the Terms & Conditions wait, and one that is gone already", async () => {
    const there = server().add("sacrament", "baptism", "Baptism");
    await refreshMilestones();
    server().agreed = false;
    server().loseAnswers = 1;
    expect(await removeMilestone(there)).toEqual({ ok: false, failure: "offline" });
    expect(shown()).toEqual(["baptism"]);
    expect(await removeMilestone(there)).toEqual({ ok: true, value: undefined });
    expect(shown()).toEqual([]);
  });

  it("one that only this phone has goes at once; the account is told, should it have it", async () => {
    server().loseAnswers = 1;
    await recordPreset(baptism);
    expect(server().items).toHaveLength(1);
    server().down = OFFLINE;
    const [here] = milestonesHere(store());
    expect(await removeMilestone(here!)).toEqual({ ok: true, value: undefined });
    expect(shown()).toEqual([]);
    // The list brings it, and it stays away: it is removed there next.
    server().down = null;
    await refreshMilestones();
    expect(shown()).toEqual([]);
    expect(await sendWaitingMilestones()).toBe("done");
    expect(server().items).toEqual([]);
    expect(store()).toMatchObject({ items: [], gone: [] });
  });

  it("removed here and recorded again before the account was told: it is there", async () => {
    server().loseAnswers = 1;
    await recordPreset(baptism);
    server().down = OFFLINE;
    await removeMilestone(milestonesHere(store())[0]!);
    await recordPreset(baptism);
    server().down = null;
    expect(await sendWaitingMilestones()).toBe("done");
    expect(server().items.map((m) => m.slug)).toEqual(["baptism"]);
    expect(shown()).toEqual(["baptism"]);
  });
});

describe("a personal milestone", () => {
  it("is recorded in the member's words, and nothing is left to save", async () => {
    store().claim("emma");
    store().setDraft(NEW_MILESTONE, { title: "  My wedding ", description: "" });
    const saved = await saving("  My wedding ", "At Saint Rita\r\nin May ");
    expect(saved).toMatchObject({
      ok: true,
      value: { title: "My wedding", description: "At Saint Rita\nin May", tier: "personal" },
    });
    expect(store()).toMatchObject({ drafts: {}, waiting: [] });
    expect(slugs()).toEqual([expect.stringMatching(/^personal-/)]);
  });

  it("offline it is kept as it was written, and can be changed until it goes", async () => {
    server().down = OFFLINE;
    await saving("My wedding", "In May");
    const { slug } = milestonesHere(store())[0]!;
    expect(await saving("Our wedding", "In May", slug)).toMatchObject({
      ok: true,
      value: { slug, title: "Our wedding", waits: only() },
    });
    expect(shown()).toEqual([slug]);
    server().down = null;
    expect(await sendWaitingMilestones()).toBe("done");
    expect(server().items).toMatchObject([{ slug, title: "Our wedding", description: "In May" }]);
  });

  it("is recorded once when only the answer was lost", async () => {
    server().loseAnswers = 1;
    await saving("My wedding");
    const { slug } = milestonesHere(store())[0]!;
    expect(await saving("My wedding", "", slug)).toMatchObject({ ok: true });
    expect(server().items).toHaveLength(1);
    expect(store().items).toHaveLength(1);
    // Left alone instead, the next list shows it, and it waits no more.
    server().loseAnswers = 1;
    await saving("My jubilee");
    expect(store().waiting).toHaveLength(1);
    await refreshMilestones();
    expect(store().waiting).toEqual([]);
    expect(milestonesHere(store()).map((m) => m.title)).toEqual(["My jubilee", "My wedding"]);
  });

  it("is recorded once, in the latest words, when they were changed after a lost answer", async () => {
    server().loseAnswers = 1;
    await saving("My wedding");
    const { slug } = milestonesHere(store())[0]!;
    const changed = { title: "Our wedding", description: "In May" };
    expect(await saving(changed.title, changed.description, slug)).toMatchObject({
      ok: true,
      value: changed,
    });
    expect(server().items).toMatchObject([{ slug, ...changed }]);
    expect(store().items).toEqual(server().items);
  });

  it("the same when the account has had it since, and the form was still open", async () => {
    await saving("My wedding");
    const { slug } = milestonesHere(store())[0]!;
    expect(store().waiting).toEqual([]);
    expect(await saving("My wedding", "", slug)).toMatchObject({ ok: true });
    expect(posts()).toBe(1);
    expect(await saving("Our wedding", "", slug)).toMatchObject({ ok: true });
    expect(server().items).toMatchObject([{ slug, title: "Our wedding" }]);
  });

  it("ends the same when changing it is cut off at any point", async () => {
    // The first try is recorded and its answer lost; then so many more answers are lost.
    for (const lost of [1, 2, 3]) {
      mockServer = new MilestonesServer();
      forgetMilestones();
      server().loseAnswers = 1;
      await saving("My wedding");
      const { slug } = milestonesHere(store())[0]!;
      server().loseAnswers = lost;
      let tries = 0;
      await saving("Our wedding", "", slug);
      while (store().waiting.length) {
        tries += 1;
        expect(milestonesHere(store())).toMatchObject([{ title: "Our wedding", waits: only() }]);
        await sendMilestoneAgain(slug);
      }
      expect([lost, tries > 0]).toEqual([lost, true]);
      expect(server().items.map((m) => m.title)).toEqual(["Our wedding"]);
      expect(store().items).toEqual(server().items);
    }
  });

  it("keeps what the form had when it closes, for the member who opened it only", () => {
    const words = { title: "My wedding ", description: "" };
    keepDraft("emma", NEW_MILESTONE, words);
    expect(store()).toMatchObject({ owner: "emma", drafts: { new: words } });
    keepDraft("emma", NEW_MILESTONE, null);
    expect(store().drafts).toEqual({});
    useAccount.setState({ user: MARCUS });
    keepDraft("emma", NEW_MILESTONE, words);
    keepDraft(null, NEW_MILESTONE, words);
    expect(store().drafts).toEqual({});
  });

  it("unsaved changes to one stay with it when it goes by itself, and go when it is removed", async () => {
    const ours = { title: "Our wedding", description: "" };
    server().down = OFFLINE;
    await saving("My wedding");
    const slug = store().waiting[0]!.id;
    keepDraft("emma", slug, ours);
    server().down = null;
    await sendWaitingMilestones();
    expect(store()).toMatchObject({ waiting: [], drafts: { [slug]: ours } });
    await refreshMilestones();
    expect(store().drafts).toEqual({ [slug]: ours });
    expect(await removeMilestone(findMilestone(store(), slug)!)).toMatchObject({ ok: true });
    expect(store().drafts).toEqual({});
  });

  it("unsaved changes to one that was removed on the website are a new one's, once it has none", async () => {
    const ours = { title: "Our wedding", description: "" };
    const mass = { title: "First Mass", description: "" };
    server().add("personal", "personal-1", "My wedding");
    await refreshMilestones();
    keepDraft("emma", "personal-1", ours);
    keepDraft("emma", NEW_MILESTONE, mass);
    server().items = [];
    await refreshMilestones();
    // Both stay: neither takes the place of the other.
    expect(store().drafts).toEqual({ "personal-1": ours, [NEW_MILESTONE]: mass });
    keepDraft("emma", NEW_MILESTONE, null);
    await refreshMilestones();
    expect(store().drafts).toEqual({ [NEW_MILESTONE]: ours });
  });

  it("with nobody signed in nothing is recorded", async () => {
    useAccount.setState({ user: null });
    expect(await saving("My wedding")).toEqual({ ok: false, failure: "signed_out" });
    expect(await recordPreset(baptism)).toEqual({ ok: false, failure: "signed_out" });
    expect(server().asked).toEqual([]);
    expect(store()).toMatchObject({ items: [], waiting: [], drafts: {} });
  });
});

describe("what exists only on this phone", () => {
  const fill = async () => {
    server().down = OFFLINE;
    await recordPreset(baptism);
    await saving("My wedding", "In May");
    keepDraft("emma", NEW_MILESTONE, { title: "My jubilee", description: "" });
    store().drop("baptism");
  };

  it("can be taken along when the member leaves, and given back when they are here again", async () => {
    expect(takeUnsentMilestones()).toBeNull();
    server().add("spiritual", "retreat", "Spiritual Retreat");
    await refreshMilestones();
    expect(takeUnsentMilestones()).toBeNull();
    await fill();
    const part = JSON.parse(JSON.stringify(takeUnsentMilestones())) as Record<string, unknown>;
    // Not what the account has: that comes from there.
    expect(Object.keys(part).sort()).toEqual(["drafts", "gone", "owner", "waiting"]);
    const { drafts, waiting: waits, gone } = store();
    forgetMilestones();
    expect(store()).toMatchObject({ owner: null, waiting: [], drafts: {}, gone: [] });
    giveBackMilestones(part);
    expect(store()).toMatchObject({ owner: "emma", drafts, waiting: waits, gone });
    // Twice is once.
    giveBackMilestones(part);
    expect(store()).toMatchObject({ drafts, waiting: waits, gone });
    server().down = null;
    expect(await sendWaitingMilestones()).toBe("done");
    expect(server().items.map((m) => m.title)).toEqual(["Spiritual Retreat", "My wedding"]);
  });

  it("what is here already stands, and nothing is taken for another member, or that is none", async () => {
    await fill();
    const part = takeUnsentMilestones() as { waiting: WaitingMilestone[] };
    const slug = part.waiting[0]!.id;
    await saving("Our wedding", "", slug);
    keepDraft("emma", NEW_MILESTONE, { title: "Our jubilee", description: "" });
    giveBackMilestones(part);
    expect(milestonesHere(store()).map((m) => m.title)).toEqual(["Our wedding"]);
    expect(store().drafts.new!.title).toBe("Our jubilee");
    forgetMilestones();
    useAccount.setState({ user: MARCUS });
    for (const no of [part, null, "x", {}, { waiting: part.waiting }]) giveBackMilestones(no);
    expect(store()).toMatchObject({ owner: null, waiting: [], drafts: {} });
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
    store().setDraft(NEW_MILESTONE, { title: "My wedding", description: "" });
  };
  const nothing = { items: [], fetched: false, drafts: {}, waiting: [], gone: [] };
  const forgotten = { owner: null, ...nothing };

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
      ["remove", () => removeMilestone({ id: "m1", slug: "baptism" })],
      ["save", () => saving("My wedding")],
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
        const owner = how === "another member" ? "marcus" : null;
        expect([how, what, store()]).toMatchObject([how, what, { ...nothing, owner }]);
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
