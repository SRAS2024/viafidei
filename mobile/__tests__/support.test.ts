/** The support desk's request (docs/api-v1.md §7.13): what may be sent, under which id, and what an answer means. */
import { forgetSupport, giveBackSupport, takeUnsentSupport, useSupport } from "@/store/support";
import {
  MEMBERS_FIELDS,
  SUPPORT_FIELDS,
  storableSupportText,
  supportOutcome,
  supportProblems,
  type SupportWords,
} from "@/support/model";

describe("support answers", () => {
  it.each([
    [201, { ok: true, outcome: "filed", number: 12 }, { kind: "filed", number: 12 }],
    [202, { ok: true, outcome: "queued" }, { kind: "queued" }],
    [
      400,
      { ok: false, outcome: "invalid", field: "email" },
      { kind: "error", key: "site:support.error.email", field: "email" },
    ],
    [429, { ok: false, outcome: "busy" }, { kind: "error", key: "site:support.error.busy" }],
    [429, { ok: false, outcome: "rate" }, { kind: "error", key: "site:support.error.rate" }],
    [503, null, { kind: "error", key: "site:support.error.server" }],
    // A request that is too large is refused before its fields are read.
    [413, { error: { code: "too_large" } }, { kind: "error", key: "site:support.error.server" }],
    [400, { ok: false, field: "channel" }, { kind: "error", key: "site:support.error.server" }],
  ])("%i", (status, body, out) => expect(supportOutcome(status, body as never)).toEqual(out));
});

const words = (change: Partial<SupportWords> = {}): SupportWords => ({
  name: "Emma Dawson",
  email: "emma.dawson@example.com",
  subject: "The bells",
  message: "They ring at night.",
  ...change,
});

describe("what may be sent", () => {
  it.each<[string, Partial<SupportWords>, object]>([
    ["all of it", {}, {}],
    ["nothing but spaces", { name: " ", subject: "\n" }, { name: "wrong", subject: "wrong" }],
    ["a message of one letter", { message: " a " }, { message: "wrong" }],
    ["a message of two", { message: "Hi" }, {}],
    ["no address", { email: "emma.dawson" }, { email: "wrong" }],
    // The website's own rule: refused there after a round to it, so it is said before.
    ["an address with the sentence's full stop", { email: "emma@gmail.com." }, { email: "wrong" }],
    ["an address with an accent", { email: "josé@example.com" }, { email: "wrong" }],
    ["an address with two stops", { email: "emma..dawson@example.com" }, { email: "wrong" }],
    ["an address in capitals, with spaces around", { email: " Emma.Dawson@Example.COM " }, {}],
    ["an address that is too long", { email: `${"e".repeat(200)}@a.zz` }, { email: "tooLong" }],
    ["exactly as long as it may be", { subject: "s".repeat(200), message: "m".repeat(5000) }, {}],
    [
      "one letter longer",
      { name: "n".repeat(121), subject: "s".repeat(201), message: "m".repeat(5001) },
      { name: "tooLong", subject: "tooLong", message: "tooLong" },
    ],
    ["spaces around it are not counted", { subject: `  ${"s".repeat(200)}  ` }, {}],
  ])("%s", (_what, change, problems) =>
    expect(supportProblems(words(change), SUPPORT_FIELDS)).toEqual(problems),
  );

  it("of a member only the subject and the message are looked at: the account has the rest", () => {
    expect(supportProblems(words({ name: "", email: "" }), MEMBERS_FIELDS)).toEqual({});
  });

  it("a half of an emoji, which the desk refuses, is not sent", () => {
    expect(storableSupportText(" a\ud83d ")).toBe("a�");
  });
});

describe("the id a request goes under", () => {
  beforeEach(() => forgetSupport());
  const { write, send, arrived } = useSupport.getState();

  it("stays while the words are the same, and is a new one when any of them changes", () => {
    const id = send("u1", words());
    expect(id).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(send("u1", words())).toBe(id);
    for (const field of SUPPORT_FIELDS) {
      const before = send("u1", words());
      expect(send("u1", words({ [field]: "x@y.zz" }))).not.toBe(before);
    }
  });

  it("is never another member's", () => {
    const id = send("u1", words());
    expect(send("u2", words())).not.toBe(id);
  });

  it("once it has arrived the words are gone, and the next request has its own", () => {
    write("u1", words({ name: "", email: "" }));
    const id = send("u1", words());
    arrived(id);
    expect(useSupport.getState()).toMatchObject({
      typed: { name: "", email: "", subject: "", message: "" },
      sent: null,
    });
    expect(send("u1", words())).not.toBe(id);
  });

  it("what was written while it was on its way stays", () => {
    write("u1", { subject: "The bells", message: "They ring at night." });
    const id = send("u1", words());
    write("u1", { message: "They ring at noon too." });
    arrived(id);
    expect(useSupport.getState().typed.message).toBe("They ring at noon too.");
    expect(send("u1", words({ message: "They ring at noon too." }))).not.toBe(id);
  });

  it("an answer to an earlier request takes nothing away", () => {
    write("u1", { subject: "The bells", message: "They ring at night." });
    const first = send("u1", words());
    write("u1", { message: "They ring at noon." });
    const second = send("u1", words({ message: "They ring at noon." }));
    arrived(first);
    expect(useSupport.getState().typed.message).toBe("They ring at noon.");
    expect(send("u1", words({ message: "They ring at noon." }))).toBe(second);
  });
});

describe("a request that was not sent, when the login ends", () => {
  beforeEach(() => forgetSupport());
  const { write, send } = useSupport.getState();
  const kept = () => {
    const { owner, typed, sent } = useSupport.getState();
    return { owner, typed, sent };
  };

  it("is taken as it was and given back, and goes under the id it was sent with", () => {
    write("u1", { subject: "The bells", message: "They ring at night." });
    const id = send("u1", words());
    const before = kept();
    // As the phone keeps it.
    const part: unknown = JSON.parse(JSON.stringify(takeUnsentSupport()));
    forgetSupport();
    expect(kept().typed.message).toBe("");
    giveBackSupport("u1", part);
    giveBackSupport("u1", part);
    expect(kept()).toEqual(before);
    expect(send("u1", words())).toBe(id);
  });

  it("there is nothing to take where nothing is written", () => {
    expect(takeUnsentSupport()).toBeNull();
    write("u1", { subject: "The bells" });
    write("u1", { subject: "" });
    expect(takeUnsentSupport()).toBeNull();
  });

  it("what they have begun here meanwhile stands; what is somebody else's does not", () => {
    write("u1", { subject: "The bells", message: "They ring at night." });
    const part = takeUnsentSupport();
    write("u1", { subject: "The organ", message: "It is out of tune." });
    giveBackSupport("u1", part);
    expect(kept().typed.subject).toBe("The organ");
    write("u2", { subject: "The choir" });
    giveBackSupport("u1", part);
    expect(kept()).toMatchObject({ owner: "u1", typed: { subject: "The bells" } });
  });
});
