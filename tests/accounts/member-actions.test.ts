/**
 * What an admin writes when they hold, sign out or delete an account, and the words the
 * console answers with. The rows themselves are tested on a real database
 * (tests/integration/account-holds.test.ts).
 */
import { describe, expect, it } from "vitest";

import {
  DELETE_REASONS,
  HOLD_REASONS,
  isDeleteReason,
  isHoldReason,
  isMemberActionKind,
  MAX_NOTE_LENGTH,
  MEMBER_ACTION_KINDS,
  MEMBER_ACTION_LABELS,
  readNote,
} from "@/lib/accounts/member-actions";
import { memberSearchWords } from "@/lib/accounts/members";
import { doneSentence, problemSentence, refusalAt } from "@/lib/accounts/outcomes";
import { usesInWords } from "@/lib/accounts/sign-ins";

describe("a note", () => {
  it("is kept as it was written, without the spaces around it", () => {
    expect(readNote("  Wrote threats to a priest.\r\nSee ticket V12.  ")).toEqual({
      ok: true,
      note: "Wrote threats to a priest.\nSee ticket V12.",
    });
  });

  it.each([undefined, null, 7, "", "ok", "         ", "too short", `short${" ".repeat(40)}`])(
    "is asked for again when it says too little: %j",
    (value) => {
      expect(readNote(value)).toEqual({ ok: false, code: "note" });
    },
  );

  it("may not be endless", () => {
    expect(readNote("a".repeat(MAX_NOTE_LENGTH)).ok).toBe(true);
    expect(readNote("a".repeat(MAX_NOTE_LENGTH + 1))).toEqual({ ok: false, code: "long" });
  });
});

describe("the lists to choose from", () => {
  it("take their own codes only", () => {
    for (const code of Object.keys(HOLD_REASONS)) expect(isHoldReason(code)).toBe(true);
    for (const code of Object.keys(DELETE_REASONS)) expect(isDeleteReason(code)).toBe(true);
    for (const kind of MEMBER_ACTION_KINDS) expect(isMemberActionKind(kind)).toBe(true);
    for (const other of ["", "constructor", "__proto__", "HELD", undefined, null, 1]) {
      expect(isHoldReason(other)).toBe(false);
      expect(isDeleteReason(other)).toBe(false);
      expect(isMemberActionKind(other)).toBe(false);
    }
  });

  it("call each kind by a name of its own", () => {
    const names = Object.values(MEMBER_ACTION_LABELS);
    expect(new Set(names).size).toBe(MEMBER_ACTION_KINDS.length);
  });
});

describe("the answers", () => {
  it("are the console's own words: a link cannot bring others", () => {
    expect(doneSentence("held")).toMatch(/^On hold\. They are signed out everywhere/);
    expect(problemSentence("password")).toBe("That password is not correct.");
    for (const other of ["constructor", "toString", "<b>hello</b>", "", undefined, ["held"]]) {
      expect(doneSentence(other)).toBeNull();
      expect(problemSentence(other)).toBeNull();
    }
  });

  it("are said at the form they are about, and nowhere else", () => {
    const query = { problem: "note", at: "lift" };
    expect(refusalAt("lift", query)).toEqual({ code: "note", sentence: problemSentence("note") });
    expect(refusalAt("hold", query)).toBeNull();
    expect(refusalAt("lift", { problem: "nonsense", at: "lift" })).toBeNull();
    expect(refusalAt("lift", {})).toBeNull();
  });
});

describe("the door, in words", () => {
  const none = { website: false, ios: false, android: false, app: false };
  it.each([
    [{ ...none, website: true }, "Website"],
    [{ ...none, ios: true, app: true }, "iPhone or iPad app"],
    [{ ...none, website: true, android: true, app: true }, "Website and Android app"],
    [
      { website: true, ios: true, android: true, app: true },
      "Website, iPhone or iPad app, and Android app",
    ],
    // Its sign-ins are too long ago to be on file: an app, and not known which.
    [{ ...none, website: true, app: true }, "Website and App"],
    [none, "Not known"],
  ])("says %j as %s", (doors, words) => {
    expect(usesInWords(doors)).toBe(words);
  });
});

describe("what is looked for", () => {
  it("is one line, of two letters or more", () => {
    expect(memberSearchWords("  Emma \n Dawson ")).toBe("Emma Dawson");
    expect(memberSearchWords("李雷")).toBe("李雷");
    for (const other of ["", " ", "e", "x".repeat(121), undefined, null, 4]) {
      expect(memberSearchWords(other)).toBeNull();
    }
  });
});
