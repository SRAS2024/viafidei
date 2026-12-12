/**
 * Words written in a form beside a newer version of them (src/app/profile/writing.ts): which
 * stand, which are sent, and when their writer is asked. The apps go by the same rules.
 */
import { describe, expect, it, vi } from "vitest";

import {
  begin,
  changedIn,
  newerVersion,
  onto,
  saveChanges,
  type Kind,
  type Sent,
} from "@/app/profile/writing";
import { changedElsewhere, jsonError } from "@/lib/http/responses";

type Fields = { title: string; body: string };
type Thing = Fields & { updatedAt: string };
const KIND: Kind<Fields, Thing> = {
  fields: ({ title, body }) => ({ title, body }),
  kept: ({ title, body }) => ({ title: title.trim(), body }),
};
const thing = (title: string, body: string, updatedAt = "1"): Thing => ({ title, body, updatedAt });

describe("a form's writing", () => {
  const opened = { title: "Lent", body: "Ashes" };

  it("counts as changed only what would be kept otherwise", () => {
    expect(changedIn(KIND, begin(KIND, thing("Lent", "Ashes")))).toEqual([]);
    expect(changedIn(KIND, { mine: { title: " Lent ", body: "Ashes" }, opened })).toEqual([]);
    expect(changedIn(KIND, { mine: { title: "Lent", body: "Ashes " }, opened })).toEqual(["body"]);
  });

  it("put onto a newer version keeps what was changed, as it was typed, and follows the rest", () => {
    const writing = { mine: { title: "Holy Week ", body: "Ashes" }, opened };
    expect(onto(KIND, writing, thing("Advent", "Wreath", "2"))).toEqual({
      mine: { title: "Holy Week ", body: "Wreath" },
      opened: { title: "Lent", body: "Wreath" },
    });
  });
});

describe("saving what a form holds", () => {
  type Answer = Sent<Thing, "no_answer" | "rate_limited">;

  function save(
    { mine, opened = { title: "Lent", body: "Ashes" } }: { mine: Fields; opened?: Fields },
    known: Thing,
    answers: Answer[],
    unanswered: Partial<Fields>[] = [],
  ) {
    const send = vi.fn(async (_changes: Partial<Fields>, _base: string) => answers.shift()!);
    const writing = { mine, opened };
    return {
      send,
      unanswered,
      result: saveChanges({ kind: KIND, writing, known, unanswered, send }),
    };
  }

  it("sends what was changed alone, as it is kept, with the time of the version it is put onto", async () => {
    const stored = thing("Holy Week", "Ashes", "2");
    const { send, result } = save(
      { mine: { title: "Holy Week ", body: "Ashes" } },
      thing("Lent", "Ashes"),
      [{ stored }],
    );
    expect(await result).toEqual({ stored });
    expect(send.mock.calls).toEqual([[{ title: "Holy Week" }, "1"]]);
  });

  it("puts it onto a newer version by itself where that changed other words", async () => {
    const newer = thing("Lent", "Wreath", "2");
    const stored = thing("Holy Week", "Wreath", "3");
    const { send, result } = save(
      { mine: { title: "Holy Week", body: "Ashes" } },
      thing("Lent", "Ashes"),
      [{ newer }, { stored }],
    );
    expect(await result).toEqual({ stored });
    expect(send.mock.calls).toEqual([
      [{ title: "Holy Week" }, "1"],
      [{ title: "Holy Week" }, "2"],
    ]);
  });

  it("asks where both changed the same, at once when the page knows it already", async () => {
    const newer = thing("Advent", "Ashes", "2");
    const mine = { title: "Holy Week", body: "Ashes" };
    const found = save({ mine }, thing("Lent", "Ashes"), [{ newer }]);
    expect(await found.result).toEqual({ clash: newer });
    const known = save({ mine }, newer, []);
    expect(await known.result).toEqual({ clash: newer });
    expect(known.send).not.toHaveBeenCalled();
  });

  it("sends nothing where the newer version says the same", async () => {
    const same = thing("Holy Week", "Ashes", "2");
    const { send, result } = save({ mine: { title: "Holy Week", body: "Ashes" } }, same, []);
    expect(await result).toEqual({ stored: same });
    expect(send).not.toHaveBeenCalled();
  });

  it("remembers what was never answered: where that stands, it is the form's own", async () => {
    const known = thing("Lent", "Ashes");
    const lost = save({ mine: { title: "Holy", body: "Ashes" } }, known, [
      { failure: "no_answer" },
    ]);
    expect(await lost.result).toEqual({ failure: "no_answer" });
    expect(lost.unanswered).toEqual([{ title: "Holy" }]);

    const stored = thing("Holy Week", "Ashes", "3");
    const again = save(
      { mine: { title: "Holy Week", body: "Ashes" } },
      known,
      [{ newer: thing("Holy", "Ashes", "2") }, { stored }],
      lost.unanswered,
    );
    expect(await again.result).toEqual({ stored });
    expect(again.send).toHaveBeenLastCalledWith({ title: "Holy Week" }, "2");
  });

  it("remembers nothing the server has certainly not taken", async () => {
    const { result, unanswered } = save(
      { mine: { title: "Holy Week", body: "Ashes" } },
      thing("Lent", "Ashes"),
      [{ failure: "rate_limited" }],
    );
    expect(await result).toEqual({ failure: "rate_limited" });
    expect(unanswered).toEqual([]);
  });

  it("does not go on for ever", async () => {
    const newer = Array.from({ length: 9 }, (_, i) => ({
      newer: thing("Lent", `Wreath ${i}`, String(i + 2)),
    }));
    const { send, result } = save(
      { mine: { title: "Holy Week", body: "Ashes" } },
      thing("Lent", "Ashes"),
      newer,
    );
    expect(await result).toEqual({ failure: "server_error" });
    expect(send.mock.calls.length).toBeLessThan(9);
  });
});

describe("the newer version in a refusal", () => {
  it("is found in the server's own answer, and in no other", async () => {
    const entry = { id: "e1", title: "Lent", body: "Ashes" };
    const refusal = await changedElsewhere({ entry }).json();
    expect(newerVersion(refusal, "entry")).toEqual(entry);
    expect(newerVersion(refusal, "goal")).toBeNull();
    const completed = await jsonError("conflict", { message: "completed" }).json();
    for (const other of [completed, null, undefined, "conflict", {}]) {
      expect(newerVersion(other, "goal")).toBeNull();
    }
  });
});
