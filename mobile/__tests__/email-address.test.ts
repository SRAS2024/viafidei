/**
 * The forms' rule for an email address (src/account/email.ts) and the server's
 * (src/lib/api-v1/auth-schemas.ts of the website, zEmail) take and refuse exactly the same: an
 * address that only one of them took would come back as "Something went wrong", or never be sent.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { EMAIL_MAX_LENGTH, emailAddress } from "@/account/email";

const website = (file: string) => readFileSync(join(__dirname, "../..", file), "utf8");

/** What zod 4.6.7's email() asks of an address, as it stands in its source. */
const ZOD_EMAIL =
  /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
/** zEmail: z.string().trim().toLowerCase().email().max(200). */
const serverTakes = (typed: string): string | null => {
  const address = typed.trim().toLowerCase();
  return ZOD_EMAIL.test(address) && address.length <= 200 ? address : null;
};

const long = (length: number) => `${"a".repeat(length - "@example.org".length)}@example.org`;

const GOOD: [typed: string, sent: string][] = [
  ["emma@example.org", "emma@example.org"],
  ["  emma@example.org\n", "emma@example.org"],
  ["Emma.Dawson@Example.ORG", "emma.dawson@example.org"],
  ["emma+parish@example.org", "emma+parish@example.org"],
  ["e_d-1@mail.example.co.uk", "e_d-1@mail.example.co.uk"],
  ["o'brien@example.org", "o'brien@example.org"],
  ["_emma@example.org", "_emma@example.org"],
  ["emma-@example.org", "emma-@example.org"],
  ["1@2.example", "1@2.example"],
  ["emma@a--b.example", "emma@a--b.example"],
  ["emma@example-.org", "emma@example-.org"],
  [long(200), long(200)],
];

const BAD = [
  "",
  "   ",
  "emma",
  "emma@",
  "@example.org",
  "emma@example",
  // What a keyboard puts after a word, or a second press on it.
  "emma@example.org.",
  "emma@example.org,",
  "emma@example.org;",
  "emma@example.org/",
  "emma@example..org",
  "emma..dawson@example.org",
  ".emma@example.org",
  "emma.@example.org",
  "emma@.example.org",
  // Spaces and a second @.
  "emma dawson@example.org",
  "emma@exam ple.org",
  "emma@@example.org",
  "emma@example.org emma@example.org",
  // Letters and marks the server has no place for.
  "josé@example.org",
  "emma@españa.example",
  "o’brien@example.org",
  "o'@example.org",
  "ｅｍｍａ@example.org",
  "emma＠example.org",
  "에마@example.org",
  "emma@example.org​",
  '"emma"@example.org',
  "<emma@example.org>",
  "mailto:emma@example.org",
  "emma%x@example.org",
  // The domain.
  "emma@-example.org",
  "emma@exam_ple.org",
  "emma@example.o",
  "emma@example.123",
  "emma@example.c0m",
  "emma@[192.168.0.1]",
  long(201),
];

it.each(GOOD)("takes %j and sends it as the server keeps it", (typed, sent) => {
  expect(emailAddress(typed)).toBe(sent);
  expect(serverTakes(typed)).toBe(sent);
});

it.each(BAD)("refuses %j, as the server does", (typed) => {
  expect(emailAddress(typed)).toBeNull();
  expect(serverTakes(typed)).toBeNull();
});

it("one letter more, less or other, at every place of an address: the two still agree", () => {
  const marks = [
    ..." .,;:@-_+'’\"<>()/\\%&=!?#*~`|{}[]^$",
    ..."aZ0é한中ａ．＠",
    " ",
    "​",
    "­",
    "\t",
    "\n",
  ];
  const odd: string[] = [];
  for (const address of ["emma.d@mail.example.org", "o'b-1+x_y@a-b.co"]) {
    for (let at = 0; at <= address.length; at++) {
      const [before, after] = [address.slice(0, at), address.slice(at)];
      const tries = [
        before + after.slice(1),
        ...marks.flatMap((m) => [before + m + after, before + m + after.slice(1)]),
      ];
      for (const typed of tries) if (emailAddress(typed) !== serverTakes(typed)) odd.push(typed);
    }
  }
  expect(odd).toEqual([]);
});

/**
 * Should one of these change, the two rules are compared again: the pattern above, the one in
 * src/account/email.ts, and the tables.
 */
it("the server's rule is still the one compared with here", () => {
  expect(website("src/lib/api-v1/auth-schemas.ts")).toContain(
    "export const zEmail = z.string().trim().toLowerCase().email().max(200);",
  );
  expect(EMAIL_MAX_LENGTH).toBe(200);
  const lock = JSON.parse(website("package-lock.json")) as {
    packages: Record<string, { version: string } | undefined>;
  };
  expect(lock.packages["node_modules/zod"]?.version).toBe("4.6.7");
});
