/**
 * The name a saint is known by (src/lib/content-shared/search-match.ts `givenNameWords`),
 * which decides the saint a name typed means: "benedict" is Saint Benedict of Nursia,
 * "mark" Saint Mark the Evangelist, "francis" Saint Francis of Assisi, as they were
 * before the exact-title rule let a bare "Benedict", Pope Mark and Pope Francis lead.
 */
import { describe, expect, it } from "vitest";

import {
  givenNameWords,
  holdsWords,
  isExactTitle,
  titleOpensWith,
} from "@/lib/content-shared/search-match";
import { FOLD_PAIRS, exactTitlePattern } from "@/lib/data/search-patterns";

describe("givenNameWords", () => {
  it("is the name before the words that say which one", () => {
    expect(givenNameWords("Saint Benedict of Nursia")).toEqual(["benedict"]);
    expect(givenNameWords("Saint Mark the Evangelist")).toEqual(["mark"]);
    expect(givenNameWords("Saint Francis of Assisi")).toEqual(["francis"]);
    expect(givenNameWords("John the Evangelist")).toEqual(["john"]);
    expect(givenNameWords("Saint Vincent de Paul")).toEqual(["vincent"]);
    expect(givenNameWords("Saints Philip and James the Less")).toEqual(["philip"]);
  });

  it("sets aside the article and the honorifics a name opens with", () => {
    expect(givenNameWords("Saint Joseph")).toEqual(["joseph"]);
    expect(givenNameWords("St. Thérèse of Lisieux")).toEqual(["therese"]);
    expect(givenNameWords("Saint Pope John Paul II")).toEqual(["john", "paul", "ii"]);
    expect(givenNameWords("The Blessed Virgin Mary")).toEqual(["virgin", "mary"]);
    // "Mother" is part of the name she is known by.
    expect(givenNameWords("Saint Mother Teresa of Calcutta")).toEqual(["mother", "teresa"]);
  });

  it("stops at a comma or a bracket", () => {
    expect(givenNameWords("Saint Elizabeth, Mother of John the Baptist")).toEqual(["elizabeth"]);
    expect(givenNameWords("Saint Teresa Benedicta of the Cross (Edith Stein)")).toEqual([
      "teresa",
      "benedicta",
    ]);
  });
});

describe("holdsWords", () => {
  it("finds whole words standing together, a plural or possessive too", () => {
    expect(holdsWords(["mother", "teresa"], ["teresa"])).toBe(true);
    expect(holdsWords(["john", "paul", "ii"], ["john", "paul"])).toBe(true);
    expect(holdsWords(["josephs"], ["joseph"])).toBe(true);
  });

  it("never a word still being typed, nor words apart", () => {
    expect(holdsWords(["mark"], ["mar"])).toBe(false);
    expect(holdsWords(["teresa", "benedicta"], ["benedict"])).toBe(false);
    expect(holdsWords(["john", "paul", "ii"], ["john", "ii"])).toBe(false);
    expect(holdsWords(["mark"], [])).toBe(false);
  });
});

describe("Blessed", () => {
  // "sacrament" was exactly "The Blessed Sacrament" (and five churches of that name),
  // "trinity" "Blessed Trinity", "mother" "Blessed Mother".
  it("is part of the name of a thing, and an honorific before a person", () => {
    expect(isExactTitle("The Blessed Sacrament", "sacrament")).toBe(false);
    expect(isExactTitle("The Blessed Sacrament", "blessed sacrament")).toBe(true);
    expect(isExactTitle("Blessed Trinity", "trinity")).toBe(false);
    expect(isExactTitle("Blessed Mother", "mother")).toBe(false);
    expect(titleOpensWith("Blessed Sacrament Church", "sacrament")).toBe(false);
    expect(isExactTitle("Blessed Franciszka Siedliska", "franciszka siedliska")).toBe(true);
    expect(isExactTitle("The Blessed Virgin Mary", "virgin mary")).toBe(true);
  });

  it("is read the same way in SQL", () => {
    expect(exactTitlePattern(["sacrament"])).not.toContain("blessed");
    expect(exactTitlePattern(["franciszka"])).toContain("blessed");
  });
});

describe("a letter written for two", () => {
  // Thirteen of the site's titles open with Æ ("Ælfheah", "Æthelburh"): exact in the
  // lists in memory, a weaker match in SQL.
  it("is the two letters in memory and in SQL", () => {
    expect(isExactTitle("Ælfheah of Canterbury", "aelfheah of canterbury")).toBe(true);
    expect(exactTitlePattern(["aelfheah"])).toContain("Æ");
    expect(exactTitlePattern(["strasse"])).toContain("ß");
    expect(FOLD_PAIRS).toContainEqual(["æ", "ae"]);
  });
});
