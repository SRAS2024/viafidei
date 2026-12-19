/**
 * What is written without internet, or refused for a while, waits on the phone and goes to the
 * account by itself (src/waiting): the rules shared by the journals, the goals and the
 * milestones. Newer words are never written over, what was sent is never made twice, and a round
 * of sending asks once for each thing and stops politely.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import { onAgreementPrompt } from "@/account/agreementPrompt";
import { ApiError } from "@/api/errors";
import { SUPPORTED_LOCALES, translate, type MessageKey, type Translate } from "@/i18n";
import { useAccount } from "@/store/account";
import { persist } from "@/store/phone";
import { changedIn, onto, sameWords, toSend } from "@/waiting/compare";
import { changedSince, change, sendingIn, withThing } from "@/waiting/kept";
import {
  inOrder,
  isChoice,
  isSettled,
  needsMember,
  WHYS,
  whyNow,
  type Waiting,
  type Why,
} from "@/waiting/model";
import { remembered } from "@/waiting/remembered";
import { refusal, roundsOf, type Refusal } from "@/waiting/rounds";
import {
  ChangedElsewhere,
  changeOf,
  isUnkept,
  leftOf,
  MemberLeft,
  refusedOutright,
  savedIn,
  sendThing,
  standing,
  withSent,
  written,
  type Side,
} from "@/waiting/send";
import { waitingFrom, whyFrom } from "@/waiting/stored";
import { takingTurns } from "@/waiting/turns";
import { commonReason, toldReason, waitsLine, waitsText } from "@/waiting/words";

type Words = { title: string; text: string };
type Thing = Words & { id: string; updatedAt: string; heart: boolean };
type Wait = Waiting<Words, Thing>;

const WORDS = {
  of: ({ title, text }: Words): Words => ({ title, text }),
  on: (thing: Thing, words: Words): Thing => ({ ...thing, ...WORDS.of(words) }),
};
const words = (title: string, text = "body"): Words => ({ title, text });
const thing = (title: string, text = "body", more: Partial<Thing> = {}): Thing => ({
  ...{ id: "t1", updatedAt: "1", heart: false },
  ...words(title, text),
  ...more,
});
const waits = (fields: Words, more: Partial<Wait> = {}): Wait => ({
  ...{ id: "t1", fields, base: null, at: "", sent: [], why: null },
  ...more,
});
const OFFLINE = new ApiError("offline", 0);

describe("words written here beside the words of the account", () => {
  it("finds the fields that were changed", () => {
    expect(changedIn({ mine: words("a"), base: words("a") })).toEqual([]);
    expect(changedIn({ mine: words("b"), base: words("a") })).toEqual(["title"]);
    expect(sameWords(words("a"), { ...words("a"), text: "body" })).toBe(true);
    expect(sameWords(words("a", "x"), words("a"))).toBe(false);
  });

  it("puts a writing onto what is there now: what was not changed here follows it", () => {
    const now = words("a", "their text");
    expect(onto({ mine: words("b"), base: words("a") }, now)).toEqual({
      mine: words("b", "their text"),
      base: words("a", "their text"),
    });
    // What was changed here keeps what it was written over, so that a clash is still seen.
    expect(onto({ mine: words("b"), base: words("a") }, words("c"))).toEqual({
      mine: words("b"),
      base: words("a"),
    });
  });

  describe("what is still to be sent", () => {
    const mine = { mine: words("b"), base: words("a") };
    it.each([
      ["the changed field, where the account has what it was written over", mine, words("a"), []],
      ["that alone, where another field was changed there", mine, words("a", "their text"), []],
      ["that, where the account has what this phone sent before", mine, words("z"), [words("z")]],
    ])("%s", (_name, writing, now, sent) => {
      expect(toSend(writing, now, sent)).toEqual({ title: "b" });
    });
    it("nothing, where the account says it already, whoever wrote it there", () => {
      expect(toSend(mine, words("b", "their text"))).toEqual({});
    });
    it("the member is asked, where the same field says something newer", () => {
      expect(toSend(mine, words("c"))).toBe("clash");
      expect(toSend(mine, words("c"), [{ title: "z" }])).toBe("clash");
    });
  });

  it("a change waits with the words that the form did not touch as they are there now", () => {
    const now = thing("a", "their text");
    expect(changeOf(WORDS, now, words("b"), words("a"))).toEqual({
      fields: words("b", "their text"),
      base: now,
    });
    // It opened with older words than there are now: they are what the writing began with.
    expect(changeOf(WORDS, thing("c"), words("b"), words("a"))).toEqual({
      fields: words("b"),
      base: thing("a"),
    });
    expect(changeOf(WORDS, now, words("a"), words("a"))).toBeNull();
    expect(changeOf(WORDS, thing("b"), words("b"), words("a"))).toBeNull();
  });

  it("what a form changed goes into what waits already", () => {
    expect(written(words("b", "more"), words("c", "body"), words("b", "body"))).toEqual(
      words("c", "more"),
    );
  });
});

describe("what stands once the account has answered", () => {
  it("a new one that an earlier try made: what it says of this phone's is this phone's", () => {
    // The answer says what is written now.
    expect(standing(waits(words("a"), { sent: [words("a")] }), words("a"))).toEqual(words("a"));
    // It says what the first try sent: the words of now are still to go.
    const tried = waits(words("b"), { sent: [words("a"), words("b")] });
    expect(standing(tried, words("a"))).toEqual(words("a"));
    // Somebody else changed the title since: it clashes with this phone's, the text does not.
    expect(standing(tried, words("c", "their text"))).toEqual(words("a"));
    expect(standing(waits(words("a"), { sent: [words("a")] }), words("c"))).toEqual(words("a"));
  });

  it("what was written since waits on, over what was sent", () => {
    const more = waits(words("b", "and more"), { base: thing("a"), sent: [{ title: "b" }] });
    expect(leftOf(WORDS, more, words("b"), thing("b", "body", { updatedAt: "2" }))).toEqual({
      ...more,
      base: thing("b", "body", { updatedAt: "2" }),
      sent: [],
    });
    expect(leftOf(WORDS, waits(words("b")), words("b"), thing("b"))).toBeNull();
  });

  it("the words that went out are remembered once, and forgotten when they were refused", () => {
    expect(withSent([], { title: "a" })).toEqual([{ title: "a" }]);
    expect(withSent([words("a")], { title: "a" })).toEqual([words("a")]);
    let w = waits(words("a"));
    const back = sendingIn<Words, Wait>((_id, next) => (w = { ...w, ...next(w) }), "t1", {
      title: "a",
    });
    expect(w.sent).toEqual([{ title: "a" }]);
    back();
    expect(w.sent).toEqual([]);
  });
});

describe("sending one thing", () => {
  /** An account with one thing, and a phone with what waits of it. */
  function sides(there: Thing | null, waiting: Wait) {
    const phone = { waiting: [waiting], kept: there, log: [] as string[], renamed: 0 };
    let account = there;
    const at = () => String(Number(account?.updatedAt ?? "0") + 1);
    const find = (id: string) => phone.waiting.find((w) => w.id === id);
    const fails: unknown[] = [];
    /** Done on the server, and the answer is lost. */
    let lost = 0;
    const answer = async (work: () => Thing): Promise<Thing> => {
      const fault = fails.shift();
      if (fault) throw fault;
      const made = work();
      if (lost-- > 0) throw OFFLINE;
      return { ...made };
    };
    const side: Side<Words, Thing, Wait> = {
      words: WORDS,
      find,
      kept: () => phone.kept,
      make: ({ id, fields }) => {
        phone.log.push(`make ${fields.title}`);
        return answer(() => (account ??= { ...thing("", "", { id, updatedAt: "1" }), ...fields }));
      },
      change: (now, changes) => {
        phone.log.push(`change ${JSON.stringify(changes)} at ${now.updatedAt}`);
        return answer(() => {
          const open = Object.entries(changes).some(([k, v]) => account![k as keyof Words] !== v);
          if (open && account!.updatedAt > now.updatedAt) {
            throw new ApiError("conflict", 409, { reason: "changed_elsewhere" });
          }
          if (open) account = { ...account!, ...changes, updatedAt: at() };
          return account!;
        });
      },
      read: () => {
        phone.log.push("read");
        return answer(() => {
          if (!account) throw new ApiError("not_found", 404);
          return account;
        });
      },
      keep: (now) => (phone.kept = now),
      sending: (id, sent) =>
        sendingIn<Words, Wait>(
          (one, next) =>
            (phone.waiting = phone.waiting.map((w) => (w.id === one ? { ...w, ...next(w) } : w))),
          id,
          sent,
        ),
      arrived: (id, sent, now) => {
        const own = find(id);
        const left = own && leftOf(WORDS, own, sent, now);
        phone.waiting = [...phone.waiting.filter((w) => w.id !== id), ...(left ? [left] : [])];
        phone.kept = now;
      },
      rename: (id) => {
        const next = `t${(phone.renamed += 1) + 1}`;
        phone.waiting = phone.waiting.map((w) => (w.id === id ? { ...w, id: next, sent: [] } : w));
        return next;
      },
    };
    return {
      phone,
      side,
      fails,
      lose: () => (lost = 1),
      account: () => account,
      website: (changes: Partial<Thing>) =>
        (account = { ...account!, updatedAt: at(), ...changes }),
      send: (mine = () => true) => sendThing(side, "t1", mine),
    };
  }

  it("a new one is made once, also after a lost answer", async () => {
    const s = sides(null, waits(words("a")));
    s.lose();
    expect(await s.send()).toEqual({ id: "t1", error: OFFLINE });
    expect(s.phone.waiting).toMatchObject([{ sent: [words("a")] }]);
    expect(await s.send()).toEqual({ id: "t1" });
    expect(s.account()).toMatchObject(words("a"));
    expect(s.phone.waiting).toEqual([]);
  });

  it("changed here since the lost answer, it gets the words of now; nothing else is touched", async () => {
    const s = sides(null, waits(words("a")));
    s.lose();
    await s.send();
    s.phone.waiting = [{ ...s.phone.waiting[0]!, fields: words("b") }];
    expect(await s.send()).toEqual({ id: "t1" });
    expect(s.phone.log).toEqual(["make a", "make b", 'change {"title":"b"} at 1']);
    expect(s.account()).toMatchObject(words("b"));
  });

  it("changed on the website since the lost answer, the newer words stand until the member says", async () => {
    const s = sides(null, waits(words("a")));
    s.lose();
    await s.send();
    s.website({ title: "c" });
    s.phone.waiting = [{ ...s.phone.waiting[0]!, fields: words("b") }];
    const { error } = await s.send();
    expect(error).toBeInstanceOf(ChangedElsewhere);
    expect(s.account()).toMatchObject(words("c"));
    expect(s.phone.waiting).toMatchObject([{ fields: words("b") }]);
  });

  it("a change sends only what was changed, with the version it was changed on", async () => {
    const s = sides(thing("a"), waits(words("b"), { base: thing("a") }));
    expect(await s.send()).toEqual({ id: "t1" });
    expect(s.phone.log).toEqual(['change {"title":"b"} at 1']);
    expect(s.phone.waiting).toEqual([]);
  });

  it("refused for a newer version in which something else was changed, it goes again by itself", async () => {
    const s = sides(thing("a"), waits(words("b"), { base: thing("a") }));
    s.website({ text: "their text", heart: true });
    expect(await s.send()).toEqual({ id: "t1" });
    expect(s.phone.log).toEqual(['change {"title":"b"} at 1', "read", 'change {"title":"b"} at 2']);
    expect(s.account()).toMatchObject({ title: "b", text: "their text", heart: true });
  });

  it("refused for newer words of the same field, nothing is written over, and both are here", async () => {
    const s = sides(thing("a"), waits(words("b"), { base: thing("a") }));
    s.website({ title: "c" });
    const { error } = await s.send();
    expect(error).toBeInstanceOf(ChangedElsewhere);
    expect(s.account()).toMatchObject({ title: "c" });
    expect(s.phone.kept).toMatchObject({ title: "c" });
    expect(s.phone.waiting).toMatchObject([{ fields: words("b"), base: { title: "a" } }]);
  });

  it("a newer version that this phone has heard of already is never sent over, whatever the server", async () => {
    const s = sides(thing("a"), waits(words("b"), { base: thing("a") }));
    s.phone.kept = s.website({ title: "c" });
    expect((await s.send()).error).toBeInstanceOf(ChangedElsewhere);
    expect(s.phone.log).toEqual([]);
  });

  it("sent again after a lost answer, it is not taken for somebody else's change", async () => {
    const s = sides(thing("a"), waits(words("b"), { base: thing("a") }));
    s.lose();
    expect((await s.send()).error).toBe(OFFLINE);
    s.phone.waiting = [{ ...s.phone.waiting[0]!, fields: words("b, and more") }];
    expect(await s.send()).toEqual({ id: "t1" });
    expect(s.account()).toMatchObject(words("b, and more"));
  });

  it("what the account says already is not sent", async () => {
    const s = sides(thing("b"), waits(words("b"), { base: thing("a") }));
    expect(await s.send()).toEqual({ id: "t1" });
    expect(s.phone.log).toEqual([]);
    expect(s.phone.waiting).toEqual([]);
  });

  it("an id that is somebody else's is changed, and it goes under the new one", async () => {
    const s = sides(null, waits(words("a")));
    s.fails.push(new ApiError("conflict", 409, { reason: "id_taken" }));
    expect(await s.send()).toEqual({ id: "t2" });
    expect(s.phone.log).toEqual(["make a", "make a"]);
    expect(s.account()!.id).toBe("t2");
  });

  it("a server that gives it an id of its own: it goes on under that one, with what was written meanwhile", async () => {
    const s = sides(null, waits(words("a")));
    const { make } = s.side;
    s.side.make = (w) => {
      const made = make({ ...w, id: "t9" });
      s.phone.waiting = [{ ...s.phone.waiting[0]!, fields: words("b") }];
      return made;
    };
    expect(await s.send()).toEqual({ id: "t9" });
    expect(s.phone.log).toEqual(["make a", 'change {"title":"b"} at 1']);
    expect(s.account()).toMatchObject({ id: "t9", title: "b" });
    expect(s.phone.waiting).toEqual([]);
  });

  it("a refusal says that the words did not arrive; no answer says nothing of it", async () => {
    const s = sides(null, waits(words("a")));
    const full = new ApiError("rate_limited", 429);
    s.fails.push(full, OFFLINE);
    expect((await s.send()).error).toBe(full);
    expect(s.phone.waiting[0]!.sent).toEqual([]);
    expect((await s.send()).error).toBe(OFFLINE);
    expect(s.phone.waiting[0]!.sent).toEqual([words("a")]);
    expect(refusedOutright(new ApiError("offline", 0, { notSent: true }))).toBe(true);
    expect(refusedOutright(new ApiError("server_error", 500))).toBe(false);
  });

  it("the answer for a member who has gone is for nobody", async () => {
    const s = sides(null, waits(words("a")));
    let here = true;
    const sending = s.send(() => here);
    here = false;
    expect((await sending).error).toBeInstanceOf(MemberLeft);
    expect(s.phone.kept).toBeNull();
  });

  it("a thing that is changed there each time is given up for now, not asked for ever", async () => {
    const s = sides(thing("a"), waits(words("b"), { base: thing("a") }));
    s.fails.push(
      ...Array.from({ length: 20 }, (_, i) => (i % 2 ? null : new ApiError("conflict", 409))),
    );
    expect((await s.send()).error).toMatchObject({ status: 409 });
    expect(s.phone.log.length).toBeLessThan(15);
  });
});

describe("a round of sending", () => {
  let prompts: string[];
  /** The things that wait, what each send answers, and which were sent. */
  let left: string[];
  let sent: string[];
  let answers: Record<string, (Refusal | null)[]>;
  const refused = (why: Refusal["why"], status: number, wait?: number): Refusal => ({
    ...{ why, status },
    ...(wait === undefined ? {} : { wait }),
  });
  const rounds = roundsOf({
    next: (seen) => {
      const key = left.find((k) => !seen.has(k));
      return key === undefined
        ? null
        : {
            key,
            send: async () => {
              sent.push(key);
              await Promise.resolve();
              const answer = answers[key]?.shift() ?? null;
              if (!answer) left = left.filter((k) => k !== key);
              return answer;
            },
          };
    },
    rest: () => (left.length ? "later" : "done"),
  });
  const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
  beforeEach(() => {
    jest.useFakeTimers();
    prompts = [];
    onAgreementPrompt((why) => prompts.push(why));
    useAccount.setState({ user: { id: "u1" } as never, agreementRequired: false });
    [left, sent, answers] = [["a", "b", "c"], [], {}];
  });
  afterEach(() => {
    rounds.stop();
    jest.useRealTimers();
    onAgreementPrompt(null);
  });

  it("sends each once, in order, and is done", async () => {
    expect(await rounds.now()).toBe("done");
    expect(sent).toEqual(["a", "b", "c"]);
    expect(await rounds.now()).toBe("done");
    expect(sent).toHaveLength(3);
  });

  it("asked for twice at once it is one round, and takes what has come since", async () => {
    const round = rounds.now();
    left.push("d");
    expect(rounds.now()).toBe(round);
    expect(await round).toBe("done");
    expect(sent).toEqual(["a", "b", "c", "d"]);
  });

  it.each([
    ["no internet", refused("offline", 0), "offline"],
    ["too many (429)", refused("rate_limited", 429), "later"],
    ["the Terms & Conditions (403)", refused("agreement", 403), "held"],
    ["a login that has ended (401)", refused("server", 401), "held"],
    ["a member who has left", refused("signed_out", 0), "held"],
  ] as const)(
    "stops politely at the first answer that says no more: %s",
    async (_name, no, how) => {
      answers = { b: [no] };
      expect(await rounds.now()).toBe(how);
      expect(sent).toEqual(["a", "b"]);
      expect(left).toEqual(["b", "c"]);
    },
  );

  it("held for the Terms & Conditions: that is known, nothing more is asked, and no page is opened", async () => {
    answers = { a: [refused("agreement", 403)] };
    await rounds.now();
    expect(useAccount.getState().agreementRequired).toBe(true);
    expect(prompts).toEqual([]);
    expect(await rounds.now()).toBe("held");
    expect(sent).toEqual(["a"]);
    await pass(600_000);
    expect(sent).toEqual(["a"]);
    useAccount.setState({ agreementRequired: false });
    expect(await rounds.now()).toBe("done");
  });

  it("one that is refused for a reason of its own does not stop the others", async () => {
    answers = { a: [refused("changed", 409)], b: [refused("invalid", 400)] };
    expect(await rounds.now()).toBe("later");
    expect(sent).toEqual(["a", "b", "c"]);
    expect(left).toEqual(["a", "b"]);
  });

  it("a fault of the server at one of them does not stop the others; two in a row do", async () => {
    answers = { a: [refused("server", 500)] };
    expect(await rounds.now()).toBe("later");
    expect(sent).toEqual(["a", "b", "c"]);
    [left, sent] = [["a", "b", "c"], []];
    answers = { a: [refused("server", 500)], b: [refused("server", 503)] };
    expect(await rounds.now()).toBe("later");
    expect(sent).toEqual(["a", "b"]);
  });

  it("without internet it goes again by itself: after half a minute, a minute, two, then every five", async () => {
    answers = { a: Array.from({ length: 6 }, () => refused("offline", 0)) };
    await rounds.now();
    let tries = 1;
    for (const ms of [30_000, 60_000, 120_000, 300_000, 300_000]) {
      await pass(ms - 1);
      expect(sent).toHaveLength(tries);
      await pass(1);
      expect(sent).toHaveLength((tries += 1));
    }
    await pass(300_000);
    expect(left).toEqual([]);
  });

  it.each([
    ["when the server says", refused("rate_limited", 429, 20), 20_000],
    ["after a minute when it does not say", refused("rate_limited", 429), 60_000],
  ] as const)("after too many it goes again %s", async (_name, no, ms) => {
    answers = { a: [no] };
    await rounds.now();
    await pass(ms - 1);
    expect(sent).toEqual(["a"]);
    await pass(1);
    expect(sent).toEqual(["a", "a", "b", "c"]);
  });

  it("the internet that comes back while a round finds none is not missed", async () => {
    answers = { a: [refused("offline", 0)] };
    const round = rounds.now();
    // The phone says that it is online again, before that round has heard of its failure.
    expect(rounds.now()).toBe(round);
    expect(await round).toBe("done");
    expect(sent).toEqual(["a", "a", "b", "c"]);
  });

  it("what the member has just saved goes first; once it went, so does what waits", async () => {
    expect(await rounds.one(async () => null)).toBeNull();
    await pass(0);
    expect(sent).toEqual(["a", "b", "c"]);
  });

  it("when it did not go, the page hears why, and the rest waits for its time", async () => {
    const no = refused("offline", 0);
    expect(await rounds.one(async () => no)).toBe(no);
    await pass(29_999);
    expect(sent).toEqual([]);
    await pass(1);
    expect(sent).toEqual(["a", "b", "c"]);
    left = ["d"];
    expect(await rounds.one(async () => refused("changed", 409))).toMatchObject({ why: "changed" });
    await pass(600_000);
    expect(sent).not.toContain("d");
    await rounds.one(async () => refused("agreement", 403));
    expect(useAccount.getState().agreementRequired).toBe(true);
  });

  it("nothing goes by itself once it is stopped", async () => {
    answers = { a: [refused("offline", 0)] };
    await rounds.now();
    rounds.stop();
    await pass(600_000);
    expect(sent).toEqual(["a"]);
  });

  it("a refusal keeps what the answer said of itself", () => {
    const e = new ApiError("rate_limited", 429, { retryAfter: 7 });
    expect(refusal(e, "rate_limited")).toEqual({ why: "rate_limited", status: 429, wait: 7 });
    expect(refusal(new TypeError("x"), "server")).toEqual({ why: "server" });
  });
});

describe("the reasons", () => {
  it("which the member has to look at, and which pass by themselves", () => {
    expect(WHYS.filter((w) => needsMember(w))).toEqual([
      ...["agreement", "invalid", "changed", "unsure", "missing", "completed"],
    ]);
    // Accepting the Terms & Conditions sends what waited for them, without another choice.
    expect(WHYS.filter((w) => isSettled(w))).toEqual([
      "invalid",
      "changed",
      "unsure",
      "missing",
      "completed",
    ]);
    expect(needsMember(null)).toBe(false);
  });

  it("which ask the member to say whose words stand: changed elsewhere, or not known not to be (polish lane data, round 3)", () => {
    expect([null, ...WHYS].filter((w) => isChoice(w))).toEqual(["changed", "unsure"]);
  });

  it("while the Terms & Conditions wait, they are why nothing goes", () => {
    expect(whyNow(null, true)).toBe("agreement");
    expect(whyNow(null, false)).toBeNull();
    expect(whyNow("changed", true)).toBe("changed");
  });

  it("while the phone does not keep it, no words promise that it does", () => {
    expect(toldReason(null, false)).toBeNull();
    expect(toldReason("server", false)).toBe("server");
    expect([null, ...WHYS].filter((why) => toldReason(why, true) === "notKept")).toEqual([
      ...[null, "rate_limited", "server"],
    ]);
    // What the member has to settle is said as it is.
    expect(toldReason("changed", true)).toBe("changed");
  });

  const translator = (locale: (typeof SUPPORTED_LOCALES)[number]): Translate =>
    Object.assign(
      (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
      { locale, speechLanguage: locale },
    ) as Translate;

  it.each(SUPPORTED_LOCALES)(
    "%s: each has words, and a row says whether to look at it",
    (locale) => {
      const t = translator(locale);
      const en = translator("en");
      const line = (is: "new" | "change", why: Why | null) => waitsLine(t, { is, why })!;
      expect(waitsLine(t, undefined)).toBeNull();
      for (const is of ["new", "change"] as const) {
        expect(line(is, null)).toBe(line(is, "server"));
        expect(line(is, "changed")).not.toBe(line(is, null));
        for (const why of [null, ...WHYS]) expect(line(is, why)).not.toMatch(/[{}]|waits\./);
        expect(t(waitsText({ is, why: null }))).not.toBe(t(waitsText({ is, why: null }, true)));
      }
      expect(line("new", null)).not.toBe(line("change", null));
      for (const why of [...WHYS, "notKept"] as const) {
        const said = t(commonReason(why));
        expect(said).not.toMatch(/[{}]|waits\./);
        if (locale !== "en") expect(said).not.toBe(en(commonReason(why)));
      }
    },
  );
});

describe("how a save ended that left something here", () => {
  type Saying = { id: string; waits?: { is: "new"; why: null } };
  const store = create<{ said: string }>()(
    persist(() => ({ said: "" }), { name: "viafidei-waiting-test" }),
  );
  const here: Saying = { id: "t1", waits: { is: "new", why: null } };
  const { setItem } = AsyncStorage;
  beforeAll(async () => store.persist.rehydrate());
  beforeEach(() => void jest.useFakeTimers());
  afterEach(async () => {
    Object.assign(AsyncStorage, { setItem });
    await jest.advanceTimersByTimeAsync(120_000);
    jest.useRealTimers();
  });

  it("it is told as saved once the phone has it, and not before", async () => {
    let take!: () => void;
    Object.assign(AsyncStorage, {
      setItem: () => new Promise<void>((resolve) => (take = resolve)),
    });
    store.setState({ said: "a" });
    const told = jest.fn();
    void savedIn(store, () => here).then(told);
    await jest.advanceTimersByTimeAsync(1000);
    expect(told).not.toHaveBeenCalled();
    take();
    await jest.advanceTimersByTimeAsync(0);
    expect(told).toHaveBeenCalledWith({ ok: true, value: here });
  });

  it("a phone that does not take it is told of, until it does", async () => {
    Object.assign(AsyncStorage, { setItem: () => Promise.reject(new Error("full")) });
    store.setState({ said: "b" });
    const told = jest.fn();
    void savedIn(store, () => here).then(told);
    await jest.advanceTimersByTimeAsync(3000);
    expect(told).toHaveBeenCalledWith({ ok: false, failure: "notKept", id: "t1" });
    expect(isUnkept(store)).toBe(true);
    // Known by now: the next one is answered at once.
    expect(await savedIn(store, () => here)).toEqual({ ok: false, failure: "notKept", id: "t1" });
    Object.assign(AsyncStorage, { setItem });
    await jest.advanceTimersByTimeAsync(120_000);
    expect(isUnkept(store)).toBe(false);
    expect(await savedIn(store, () => here)).toEqual({ ok: true, value: here });
  });

  it("what the account has is saved, whatever the phone does; without its member it is nobody's", async () => {
    Object.assign(AsyncStorage, { setItem: () => new Promise<void>(() => undefined) });
    store.setState({ said: "c" });
    const there: Saying = { id: "t1" };
    expect(await savedIn(store, () => there)).toEqual({ ok: true, value: there });
    expect(await savedIn(store, () => null)).toEqual({ ok: false, failure: "signed_out" });
  });
});

describe("what the phone kept", () => {
  const fieldsFrom = (v: unknown): Words | null => {
    const w = v as Partial<Words> | null | undefined;
    return w && typeof w.title === "string" && typeof w.text === "string"
      ? { title: w.title, text: w.text }
      : null;
  };
  const thingFrom = (v: unknown): Thing | null =>
    typeof (v as Partial<Thing> | null)?.id === "string" ? (v as Thing) : null;
  const read = (v: unknown) => waitingFrom(v, fieldsFrom, thingFrom, (w) => ({ own: w.own === 1 }));

  it("is read as far as it is whole", () => {
    const whole = { ...waits(words("a"), { at: "1", sent: [words("a")], why: "server" }), own: 1 };
    expect(read([whole])).toEqual([{ ...whole, own: true }]);
    expect(read("nothing")).toEqual([]);
    expect(
      read([
        null,
        "x",
        { id: "t1" },
        { fields: words("a") },
        { id: "t1", fields: { title: "a" } },
        // A change that does not say what it changes could only write over the account's words.
        { id: "t1", fields: words("b"), base: { title: "a" } },
      ]),
    ).toEqual([]);
    expect(
      read([{ id: "t1", fields: words("a"), sent: [null, { title: 4 }, { title: "a", x: 1 }] }]),
    ).toEqual([{ ...waits(words("a"), { sent: [{ title: "a" }] }), own: false }]);
  });

  it("a reason that is not known is none", () => {
    expect(whyFrom("missing")).toBe("missing");
    expect(whyFrom("tomorrow")).toBeNull();
  });
});

describe("the small things", () => {
  it("one thing keeps its place in a list, and they are sent as they were saved", () => {
    const list = [waits(words("a"), { id: "a", at: "2" }), waits(words("b"), { id: "b", at: "1" })];
    const titles = (next: Wait) => withThing(list, next).map((w) => w.fields.title);
    expect(titles(waits(words("c"), { id: "a", at: "2" }))).toEqual(["c", "b"]);
    expect(titles(waits(words("d"), { id: "d", at: "3" }))).toEqual(["a", "b", "d"]);
    expect(inOrder(list).map((w) => w.id)).toEqual(["b", "a"]);
    // Saved within one moment: as they stand.
    const same = list.map((w) => ({ ...w, at: "1" }));
    expect(inOrder(same).map((w) => w.id)).toEqual(["a", "b"]);
  });

  it("knows what was changed here after something was asked", () => {
    let s = { changes: 0, changed: {} as Record<string, number> };
    const before = s.changes;
    s = change(s, "a");
    const after = s.changes;
    expect(changedSince(s, before)("a")).toBe(true);
    expect(changedSince(s, before)("b")).toBe(false);
    expect(changedSince(s, after)("a")).toBe(false);
  });

  it("a list made of the same parts is the same list", () => {
    const made = jest.fn((a: number[], b: number[]) => [...a, ...b]);
    const list = remembered(made);
    const [a, b] = [[1], [2]];
    expect(list(a, b)).toBe(list(a, b));
    expect(made).toHaveBeenCalledTimes(1);
    expect(list(a, [3])).toEqual([1, 3]);
  });

  it("requests about one kind of thing take turns, also after one that failed", async () => {
    const inTurn = takingTurns();
    const order: string[] = [];
    let fail!: (e: Error) => void;
    const first = inTurn(
      () => true,
      () => new Promise((_, reject) => (fail = reject)),
    ).catch(() => order.push("first failed"));
    const second = inTurn(
      () => true,
      async () => order.push("second"),
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual([]);
    fail(new Error("x"));
    await Promise.all([first, second]);
    expect(order).toEqual(["first failed", "second"]);
    const never = jest.fn(async () => undefined);
    await expect(inTurn(() => false, never)).rejects.toMatchObject({ status: 401 });
    expect(never).not.toHaveBeenCalled();
  });
});
