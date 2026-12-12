/**
 * The Agreement's key points carry stable ids where they are defined, and the apps' list
 * leaves out the one about gifts by that id (owner, 2026-12-04): never by its words, which
 * differ in every language, or its place, which a new point would move. The website's own
 * forms stopped listing them on 2026-12-11 (one box, "I Agree with Terms & Conditions"); the
 * apps 1.2 to 1.3.1 still take them from the API.
 */
import { describe, expect, it } from "vitest";

import {
  AGREEMENT_KEY_POINTS,
  agreementKeyPoints,
  WEBSITE_ONLY_KEY_POINTS,
  WEBSITE_ONLY_PART_IDS,
} from "@/lib/legal/key-points";
import { agreementDocument } from "@/lib/legal/agreement";
import { PART_IDS } from "@/lib/legal/markdown";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

describe("the Agreement's key points", () => {
  it("each have a stable id, once, and words in every language", () => {
    const ids = AGREEMENT_KEY_POINTS.map((point) => point.id);
    expect(ids).toEqual(["arbitration", "not-official", "gifts", "not-sold", "illegal-use"]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const locale of SUPPORTED_LOCALES) {
      for (const point of AGREEMENT_KEY_POINTS) {
        expect(DICTIONARIES[locale]?.[point.key], `${locale} ${point.key}`).toBeTruthy();
      }
    }
  });

  it("are all in the website's answer, in the order they always had", () => {
    const t = createTranslator("en");
    expect(agreementKeyPoints(t)).toEqual([
      t("agreement.point.arbitration"),
      t("agreement.point.notOfficial"),
      t("agreement.point.gifts"),
      t("agreement.point.notSold"),
      t("agreement.point.illegalUse"),
    ]);
    expect(agreementKeyPoints(t)).toEqual(agreementKeyPoints(t, "web"));
  });

  it("leave out only the point about gifts in the apps, in every language", () => {
    expect([...WEBSITE_ONLY_KEY_POINTS]).toEqual(["gifts"]);
    for (const locale of SUPPORTED_LOCALES) {
      const t = createTranslator(locale);
      const web = agreementKeyPoints(t, "web");
      const app = agreementKeyPoints(t, "app");
      expect(app, locale).toEqual(web.filter((point) => point !== t("agreement.point.gifts")));
      expect(app, locale).toHaveLength(4);
      expect(app, locale).not.toContain(t("agreement.point.gifts"));
    }
  });

  it("chooses by id, so a reworded point about gifts is still left out", () => {
    const reworded = (key: string) => (key === "agreement.point.gifts" ? "Reworded" : key);
    expect(agreementKeyPoints(reworded, "app")).not.toContain("Reworded");
    expect(agreementKeyPoints(reworded, "web")).toContain("Reworded");
  });
});

describe("the parts that apply only on the website", () => {
  it("are Part 3, Giving, by the anchor it has in every language", () => {
    expect([...WEBSITE_ONLY_PART_IDS]).toEqual([PART_IDS[3]]);
    for (const locale of SUPPORTED_LOCALES) {
      const parts = agreementDocument(locale).parts;
      expect(
        parts.map((part) => part.id),
        locale,
      ).toEqual(["terms-of-use", "privacy-policy", "giving"]);
      expect(parts.filter((part) => WEBSITE_ONLY_PART_IDS.has(part.id))[0]?.number).toBe(3);
    }
  });
});
