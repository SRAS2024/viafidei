/**
 * A field's keyboard (src/components/TextField.tsx): an address, a password and a code are taken
 * letter for letter, also a password that is shown; Next goes on with the keyboard up. And no
 * form for getting in, nor the name's and the password's, cuts what is typed or pasted.
 */
import { render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { TextField, typingDefaults, type TextFieldProps } from "@/components/TextField";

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
