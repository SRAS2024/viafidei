/**
 * Lists of phrases with brackets: nothing is divided inside a bracket, a list that once was is
 * put together again, and no line a reader sees (or hears) holds half of one. The examples are
 * stored patronages: Mary of Egypt's, Wiborada's and John Baptist de La Salle's.
 */
import { describe, expect, it } from "vitest";

import { saintSchemaPayloadFromFields } from "@/lib/admin-worker/extractors";
import {
  splitOutsideBrackets,
  wholePhrases,
  withoutCutBracket,
} from "@/lib/content-shared/brackets";
import { generateContentSubtitle } from "@/lib/content-shared/content-subtitle";
import { saintPatronage, saintPatronageList } from "@/lib/content-shared/saints";

const MARY_OF_EGYPT = [
  "Chastity (warfare against the flesh",
  "deliverance from carnal passions)",
  "demons (deliverance from)",
  "fever",
  "skin diseases",
  "temptations of the flesh",
];

describe("a list divided at its separators", () => {
  it("is not divided inside a bracket", () => {
    expect(splitOutsideBrackets("chastity (flesh, passions), fever, Rome", /,\s*/)).toEqual([
      "chastity (flesh, passions)",
      "fever",
      "Rome",
    ]);
    expect(splitOutsideBrackets("a (b (c; d); e); f", /;/)).toEqual(["a (b (c; d); e)", " f"]);
    // "and" as a separator too, with the flags the pattern has.
    expect(splitOutsideBrackets("lost things (and people) AND Padua", / and /i)).toEqual([
      "lost things (and people)",
      "Padua",
    ]);
  });

  it("is divided after a bracket that nothing closes, so the rest is not lost in it", () => {
    expect(splitOutsideBrackets("a (b, c, d", /,\s*/)).toEqual(["a (b", "c", "d"]);
  });
});

describe("a list that was divided inside its brackets", () => {
  it("has its phrases whole again", () => {
    expect(wholePhrases(MARY_OF_EGYPT)).toEqual([
      "Chastity (warfare against the flesh, deliverance from carnal passions)",
      ...MARY_OF_EGYPT.slice(2),
    ]);
    expect(wholePhrases(["libraries", "librarians (in Switzerland", "Germany)"])).toEqual([
      "libraries",
      "librarians (in Switzerland, Germany)",
    ]);
    expect(wholePhrases(["a (b", "c (d)", "e) f", "g"])).toEqual(["a (b, c (d), e) f", "g"]);
  });

  it("loses the half of a bracket whose other half is gone", () => {
    expect(wholePhrases(["Teachers of Youth", "(15 May 1950"])).toEqual(["Teachers of Youth"]);
    expect(wholePhrases(["fever (in children", "Rome", "Lima"])).toEqual(["fever", "Rome", "Lima"]);
    expect(wholePhrases(["Germany)", "Rome"])).toEqual(["Germany", "Rome"]);
  });

  it("keeps a bracket on its own with the phrase it speaks of", () => {
    expect(wholePhrases(["Teachers of Youth", "(15 May 1950, Pius XII)", "Reims"])).toEqual([
      "Teachers of Youth (15 May 1950, Pius XII)",
      "Reims",
    ]);
    expect(wholePhrases(["(since 1512) Calvisano"])).toEqual(["(since 1512) Calvisano"]);
  });

  it("leaves a list without cut brackets as it is", () => {
    const list = ["Naples (co-patron)", "Guarcino (FR) (co-patron)", "fever", "𝔐ainz (𝔇)"];
    expect(wholePhrases(list)).toEqual(list);
    for (const phrase of list) expect(withoutCutBracket(phrase)).toBe(phrase);
  });
});

describe("a saint's patronages", () => {
  it("are whole phrases on the page, in the app's list and in the one line", () => {
    expect(saintPatronageList(MARY_OF_EGYPT)[0]).toBe(
      "Chastity (warfare against the flesh, deliverance from carnal passions)",
    );
    expect(saintPatronage(MARY_OF_EGYPT)).toBe(
      "Chastity (warfare against the flesh, deliverance from carnal passions); " +
        "demons (deliverance from); fever; skin diseases; temptations of the flesh",
    );
    expect(
      generateContentSubtitle({
        contentType: "SAINT",
        fields: { saintType: "religious", patronages: MARY_OF_EGYPT, feastDay: "04-01" },
      }),
    ).toBe(
      "Religious, patron of Chastity (warfare against the flesh, deliverance from carnal passions) · Feast April 1",
    );
  });

  it("are whole when one stored text holds them all", () => {
    expect(saintPatronageList(["Chastity (the flesh; the passions); fever"])).toEqual([
      "Chastity (the flesh; the passions)",
      "fever",
    ]);
  });

  it("are stored whole from a page that lists them", () => {
    const patronage = "chastity (the flesh, the passions and pride), demons and fever";
    expect(
      saintSchemaPayloadFromFields({ saintName: "Saint Mary of Egypt", patronage }).patronages,
    ).toEqual(["chastity (the flesh, the passions and pride)", "demons", "fever"]);
  });

  it("never end in half a bracket", () => {
    expect(saintPatronage(["Teachers of Youth", "(15 May 1950"])).toBe("Teachers of Youth");
    expect(
      generateContentSubtitle({
        contentType: "SAINT",
        fields: { saintType: "founder", patronages: ["Teachers of Youth (15 May 1950"] },
      }),
    ).toBe("Religious founder, patron of Teachers of Youth");
  });
});
