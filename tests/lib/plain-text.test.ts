/**
 * The plain text members write, as it is kept: what the database can hold, and no name,
 * title or step that shows nothing.
 */
import { describe, expect, it } from "vitest";

import { storableName, storableText, visibleText } from "@/lib/content-shared/plain-text";

describe("a name, a title or a step", () => {
  it.each([
    ["spaces", "  \t "],
    ["line breaks", "\r\n\n"],
    ["a no-break space", " "],
    ["an ideographic space", "　"],
    ["a zero-width space", "​"],
    ["a word joiner and a byte order mark", "⁠﻿"],
    ["direction marks", "‎‏‪‬"],
    ["a soft hyphen", "­"],
    ["Hangul fillers", "ᅟᅠㅤﾠ"],
    ["an empty Braille cell", "⠀"],
    ["variation selectors", "️\u{e0100}"],
    ["control characters", "\u0001\u007f"],
  ])("made of nothing but %s is empty", (_what, text) => {
    expect(visibleText(text)).toBe("");
    expect(storableName(text)).toBe("");
  });

  it.each([
    ["Rosary", "Rosary"],
    ["  Rosary \n", "Rosary"],
    ["로사리오", "로사리오"],
    ["玫瑰經", "玫瑰經"],
    ["🕊️", "🕊️"],
    ["👨‍👩‍👧", "👨‍👩‍👧"],
    ["é", "é"],
    ["⠠⠧⠋", "⠠⠧⠋"],
    ["…", "…"],
  ])("%j keeps every character that shows, and those that join them", (text, kept) => {
    expect(visibleText(text)).toBe(kept);
    expect(storableName(text)).toBe(kept);
  });

  it("is left as it is when it is not text, for the field's own rule to refuse", () => {
    for (const value of [undefined, null, 7, {}]) expect(storableName(value)).toBe(value);
  });
});

describe("text as the database can keep it", () => {
  it("has plain line breaks, no NUL character and no half of an emoji", () => {
    expect(storableText("one\r\ntwo\rthree\n")).toBe("one\ntwo\nthree\n");
    expect(storableText("a\0b")).toBe("ab");
    expect(storableText("a\ud83db \ude00")).toBe("a�b �");
    expect(storableText("😀")).toBe("😀");
  });
});
