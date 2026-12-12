/**
 * What changed in the Terms & Conditions since the version a member last agreed to
 * (src/account/termsChanges.ts), from what the server says of each version (docs/api-v1.md §7.5,
 * `changes`), or of the one in force alone.
 */
import { changeDay, changesSince, changesText } from "@/account/termsChanges";
import type { AgreementDoc } from "@/api/account";
import { SUPPORTED_LOCALES } from "@/i18n/locales";

type Change = NonNullable<AgreementDoc["changes"]>[number];
const change = (version: string, changeSummary: string | null, material = false): Change => ({
  ...{ version, effectiveDate: version, material, changeSummary },
});
const FIRST = change("2026-12-04", "The first text.", true);
const SHORTER = change("2026-12-12", "The text is shorter.", true);
const COMMA = change("2027-01-15", "A comma.");
const ADDRESS = change("2027-03-01", " The support address changed. ");
const ALL = [ADDRESS, COMMA, SHORTER, FIRST];
/** The answer while `ALL[0]` is in force. */
const answer = (changes?: unknown) => ({ ...ADDRESS, changes }) as unknown as AgreementDoc;
const versions = (changes: { version: string }[]) => changes.map((c) => c.version);

describe("what changed since the version agreed to", () => {
  it.each<[string, string | null, string[]]>([
    ["the first one", FIRST.version, [ADDRESS.version, COMMA.version, SHORTER.version]],
    ["one that nobody had to agree to again", COMMA.version, [ADDRESS.version]],
    ["the one in force", ADDRESS.version, []],
    ["one that the server does not name", "2026-12-20", [ADDRESS.version, COMMA.version]],
    [
      "not known: what came with the last one that asked everybody again, and since",
      null,
      [ADDRESS.version, COMMA.version, SHORTER.version],
    ],
  ])("%s", (_name, agreed, told) => {
    expect(versions(changesSince(answer(ALL), agreed))).toEqual(told);
    // However the server has ordered them, the newest is first.
    expect(versions(changesSince(answer([...ALL].reverse()), agreed))).toEqual(told);
  });

  it("each with its own line and the day it took effect", () => {
    const later = { ...COMMA, effectiveDate: "2027-02-01T00:00:00.000Z" };
    expect(changesSince(answer([ADDRESS, later, SHORTER]), SHORTER.version)).toEqual([
      ...[
        {
          version: "2027-03-01",
          effectiveDate: "2027-03-01",
          summary: "The support address changed.",
        },
        { version: "2027-01-15", effectiveDate: "2027-02-01", summary: "A comma." },
      ],
    ]);
  });

  it("a version without a line, one not in force yet and what is no version are left out", () => {
    const changes = [
      change("2027-06-01", "Not yet."),
      ADDRESS,
      change("2027-02-01", null),
      change("2027-01-31", "  "),
      ...[null, "text", {}, { version: 7 }, { version: "2027-01-30", changeSummary: 4 }],
      { version: "2027-01-20", changeSummary: "Without a day." },
      FIRST,
    ];
    expect(changesSince(answer(changes), FIRST.version)).toEqual([
      expect.objectContaining({ version: "2027-03-01" }),
      { version: "2027-01-20", effectiveDate: "2027-01-20", summary: "Without a day." },
    ]);
  });

  it.each([undefined, null, "none", {}])(
    "a server that tells of the version in force alone (%p)",
    (changes) => {
      expect(versions(changesSince(answer(changes), FIRST.version))).toEqual([ADDRESS.version]);
      expect(changesSince(answer(changes), ADDRESS.version)).toEqual([]);
      // Nobody had to agree to it again, and what was agreed to is not known.
      expect(changesSince(answer(changes), null)).toEqual([]);
      const asking = { ...SHORTER, changes } as unknown as AgreementDoc;
      expect(versions(changesSince(asking, null))).toEqual([SHORTER.version]);
    },
  );
});

describe("as the update notice says it", () => {
  const since = (agreed: string) => changesSince(answer(ALL), agreed);

  it("one line for one change, nothing for none, and each with its day when there are more", () => {
    expect(changesText(since(ADDRESS.version), "en")).toBeNull();
    expect(changesText(since(COMMA.version), "en")).toBe("The support address changed.");
    expect(changesText(since(SHORTER.version), "en")).toBe(
      "March 1, 2027\nThe support address changed.\n\nJanuary 15, 2027\nA comma.",
    );
  });

  it("the day is written in the reader's language, and is the same day everywhere", () => {
    const days = SUPPORTED_LOCALES.map((locale) => changeDay(since(COMMA.version)[0]!, locale));
    expect(changeDay(since(COMMA.version)[0]!, "es")).toBe("1 de marzo de 2027");
    expect(changeDay(since(COMMA.version)[0]!, "ko")).toBe("2027년 3월 1일");
    for (const day of days) {
      expect(day).toMatch(/2027/);
      expect(day).toMatch(/(^|\D)1(\D|$)/);
    }
    expect(new Set(days).size).toBeGreaterThan(8);
  });
});
