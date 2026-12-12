/**
 * A field's keyboard (src/components/TextField.tsx): an address, a password and a code are taken
 * letter for letter, also a password that is shown; Next goes on with the keyboard up. And no
 * form for getting in, nor the name's and the password's, cuts what is typed or pasted.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { Platform } from "react-native";

import { asTyped, TextField, typingDefaults, type TextFieldProps } from "@/components/TextField";

const LETTER_FOR_LETTER = {
  autoCapitalize: "none",
  autoCorrect: false,
  spellCheck: false,
  smartInsertDelete: false,
};

describe("what the keyboard does with a field", () => {
  it.each([
    ["an address", { autoComplete: "email" }],
    ["a user name", { textContentType: "username" }],
    ["a password", { autoComplete: "current-password", textContentType: "password" }],
    ["a new password", { autoComplete: "new-password", textContentType: "newPassword" }],
    ["a code, iPhone", { autoComplete: "one-time-code", textContentType: "oneTimeCode" }],
    ["a code, Android", { autoComplete: "sms-otp" }],
  ] as const)("%s is taken letter for letter", (_name, props) => {
    expect(typingDefaults(props)).toEqual(LETTER_FOR_LETTER);
  });

  it("a name, or a text without a kind, keeps the keyboard's own help", () => {
    expect(typingDefaults({ autoComplete: "given-name", textContentType: "givenName" })).toEqual(
      {},
    );
    expect(typingDefaults({})).toEqual({});
  });

  it("Next moves on with the keyboard up; every other key closes it as the system does", () => {
    expect(typingDefaults({ returnKeyType: "next" })).toEqual({ submitBehavior: "submit" });
    for (const returnKeyType of ["done", "go", "send", "search"] as const) {
      expect(typingDefaults({ returnKeyType })).toEqual({});
    }
  });

  const field = async (props: Partial<TextFieldProps>) => {
    await render(<TextField label="Password" testID="field" value="" {...props} />);
    return screen.getByTestId("field").props;
  };
  it("the field has them, and what a page says itself wins", async () => {
    expect(await field({ autoComplete: "current-password", returnKeyType: "next" })).toMatchObject({
      ...LETTER_FOR_LETTER,
      submitBehavior: "submit",
    });
    expect(
      await field({ autoComplete: "email", autoCorrect: true, submitBehavior: "blurAndSubmit" }),
    ).toMatchObject({ autoCapitalize: "none", autoCorrect: true, submitBehavior: "blurAndSubmit" });
  });
});

describe("the iPhone's Smart Punctuation, in a field taken letter for letter", () => {
  it.each([
    ["an apostrophe", "it", "it\u2019", "it'"],
    ["one that opens", "", "\u2018", "'"],
    ["a quotation mark", "a", "a\u201D", 'a"'],
    ["a German one", "a", "a\u201E", 'a"'],
    ["a French one", "a", "a\u00AB", 'a"'],
    ["one between others", "its", "it\u2019s", "it's"],
    ["one after another", "it'", "it'\u2019", "it''"],
    ["one in place of what was selected", "it was", "it\u2019", "it'"],
    ["one the keyboard wrote straight first", "it'", "it\u2019", "it'"],
    ["two hyphens", "a-", "a\u2014", "a--"],
    ["two hyphens, a shorter dash", "a-b", "a\u2013b", "a--b"],
    ["two hyphens, joined after the next key", "a--b", "a\u2014b", "a--b"],
    ["a third hyphen", "a--", "a-\u2014", "a---"],
    ["three periods", "a..", "a\u2026", "a..."],
  ])("%s is what was typed", (_name, before, after, typed) => {
    expect(asTyped(before, after)).toBe(typed);
  });

  it.each([
    ["a letter follows a quote", "it'", "it\u2019s", "it's"],
    ["two letters follow", "it's", "it\u2019s ", "it's "],
    ["a letter follows a dash", "a--", "a\u2014b", "a--b"],
    ["a quote follows a quote", "a'", "a\u2019\u2019", "a''"],
  ])("%s before the field has been given its text", (_name, before, after, typed) => {
    expect(asTyped(before, after)).toBe(typed);
  });

  it.each([
    ["pasted into an empty field", "", "it\u2019s\u2014me"],
    ["pasted behind what is there", "a", "ait\u2019s"],
    ["filled in over what was there", "abc", "it\u2019s"],
    ["filled in after a first letter", "i", "it\u2019s\u2026"],
    ["a dash chosen by itself", "a", "a\u2014"],
    ["a letter typed behind it", "it\u2019", "it\u2019s"],
    ["a letter taken away", "it\u2019s", "it\u2019"],
    ["all of it taken away", "it\u2019s", ""],
    ["the same again", "it\u2019s", "it\u2019s"],
    ["an ordinary letter", "passwor", "password"],
  ])("%s: as it is", (_name, before, after) => {
    expect(asTyped(before, after)).toBe(after);
  });

  /** A field on a page, and what the page has after each change of the text in it. */
  const typedInto = async (os: "ios" | "android", props: Partial<TextFieldProps>) => {
    const has: string[] = [];
    function Page() {
      const [text, setText] = useState("");
      const change = (v: string) => {
        has.push(v);
        setText(v);
      };
      return (
        <TextField label="Password" testID="field" {...props} value={text} onChangeText={change} />
      );
    }
    const system = jest.replaceProperty(Platform, "OS", os);
    await render(<Page />);
    for (const text of ["i", "it", "it\u2019", "it's", "it's-", "it's\u2014"]) {
      await act(async () => fireEvent.changeText(screen.getByTestId("field"), text));
    }
    expect(screen.getByTestId("field").props.value).toBe(has.at(-1));
    await screen.unmount();
    system.restore();
    return has.at(-1);
  };
  const SHOWN = { autoComplete: "current-password", secureTextEntry: false } as const;

  it("a password that is shown, an address: the page and the field have what was typed", async () => {
    expect(await typedInto("ios", SHOWN)).toBe("it's--");
    expect(await typedInto("ios", { autoComplete: "email" })).toBe("it's--");
  });

  it("a hidden password, a name, and Android, whose keyboards do not do it: as the keyboard gives it", async () => {
    expect(await typedInto("ios", { ...SHOWN, secureTextEntry: true })).toBe("it's\u2014");
    expect(await typedInto("ios", { autoComplete: "family-name" })).toBe("it's\u2014");
    expect(await typedInto("android", SHOWN)).toBe("it's\u2014");
  });
});

it("no form for getting in, nor the code's, the name's, the password's and the deletion's, cuts what is typed", () => {
  const app = join(__dirname, "..");
  const pages = [
    ...readdirSync(join(app, "app/account")).map((file) => `app/account/${file}`),
    "src/screens/ChangeName.tsx",
    "src/screens/ChangePassword.tsx",
    "src/screens/DeleteAccount.tsx",
    "src/screens/VerifyEmail.tsx",
  ].filter((file) => file.endsWith(".tsx"));
  expect(pages.length).toBeGreaterThan(8);
  expect(
    pages.filter((file) => /\bmaxLength\b/.test(readFileSync(join(app, file), "utf8"))),
  ).toEqual([]);
});
