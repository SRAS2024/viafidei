/**
 * The notices an item's page must carry now that items no longer link to their own sources
 * (1.3, X1): what a licence or a permission asks to stand where the words are shown, and
 * nothing the page already credits.
 */
import { describe, expect, it } from "vitest";

import { sourceByKey } from "@/lib/content-shared/sources/catalogue";
import { itemNotices, noticeLine } from "@/lib/content-shared/sources/item-notices";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const ICEL = sourceByKey("roman-missal-icel-2010")!.credit!;
const URBAN = "https://en.wikipedia.org/wiki/Pope_Urban_III";

/** A pope's life reworded from Wikipedia (migration 0086's provenance). */
const reworded = {
  contentType: "POPE",
  slug: "pope-urban-iii",
  payload: {
    background: "Urban III was pope from 1185 to 1187.",
    provenance: { article: URBAN, background: "rewritten" },
    citations: [URBAN, "https://www.wikidata.org/wiki/Q159597"],
  },
};

describe("an item's notices", () => {
  it("credits a text reworded from Wikipedia: the article, the adaptation and the licence", () => {
    expect(itemNotices(reworded)).toEqual([
      {
        kind: "adapted",
        work: "Wikipedia",
        title: "Pope Urban III",
        titleLang: "en",
        url: URBAN,
        licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
      },
    ]);
    const [notice] = itemNotices(reworded);
    expect(noticeLine(notice!, createTranslator("en"))).toEqual({
      text: "Adapted from Wikipedia (Pope Urban III), CC BY-SA 4.0",
      url: URBAN,
      // The licence, linked as the page links it (CC BY-SA 4.0 section 3(a)(1)(C)).
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      lang: "en",
    });
  });

  it("names another edition of Wikipedia as such", () => {
    const [notice] = itemNotices({
      contentType: "SAINT",
      slug: "x",
      payload: {
        biography: "…",
        provenance: { article: "https://it.wikipedia.org/wiki/Beato_X", biography: "rewritten" },
      },
    });
    expect(notice).toMatchObject({ work: "Italian Wikipedia", title: "Beato X", titleLang: "it" });
  });

  it("says it in each of the site's 12 languages, the source and the licence kept as written", () => {
    const [notice] = itemNotices(reworded);
    const lines = new Map<string, string>();
    for (const locale of SUPPORTED_LOCALES) {
      const line = noticeLine(notice!, createTranslator(locale));
      expect(line.lang).toBe(locale);
      expect(line.url).toBe(URBAN);
      expect(line.licenseUrl).toBe("https://creativecommons.org/licenses/by-sa/4.0/");
      expect(line.text, locale).toContain("Wikipedia (Pope Urban III)");
      expect(line.text.endsWith(", CC BY-SA 4.0"), locale).toBe(true);
      expect(line.text).not.toContain("{source}");
      lines.set(locale, line.text);
    }
    expect(lines.get("es")).toBe("Adaptado de Wikipedia (Pope Urban III), CC BY-SA 4.0");
    expect(lines.get("ko")).toBe(
      "Wikipedia (Pope Urban III)의 글을 바탕으로 다시 씀, CC BY-SA 4.0",
    );
    expect(lines.get("zh")).toBe("依据Wikipedia (Pope Urban III)改写, CC BY-SA 4.0");
    for (const locale of SUPPORTED_LOCALES.filter((l) => l !== "en")) {
      expect(lines.get(locale), locale).not.toBe(lines.get("en"));
    }
  });

  it("leaves Wikipedia text quoted word for word to the page's own credit", () => {
    expect(
      itemNotices({
        contentType: "SAINT",
        slug: "saint-x",
        payload: {
          biography: "Quoted.",
          provenance: { article: "https://en.wikipedia.org/wiki/X", biography: "wikipedia" },
        },
      }),
    ).toEqual([]);
  });

  it("owes nothing for facts, references or a composed text", () => {
    expect(
      itemNotices({
        contentType: "SAINT",
        slug: "saint-godeberta",
        payload: {
          biography: "Composed from facts.",
          provenance: { biography: "structured-facts" },
          citations: [
            "https://en.wikipedia.org/wiki/Godeberta",
            "https://www.wikidata.org/wiki/Q2123866",
            "https://www.vatican.va/content/x.html",
          ],
        },
      }),
    ).toEqual([]);
  });

  it("carries ICEL's notice on the Creeds and the Confiteor, once, as ICEL words it", () => {
    for (const slug of ["nicene-creed", "apostles-creed", "confiteor"]) {
      expect(
        itemNotices({
          contentType: "PRAYER",
          slug,
          payload: { citations: ["https://www.icel.org/"] },
        }),
      ).toEqual([{ kind: "credit", source: "roman-missal-icel-2010", text: ICEL, url: null }]);
    }
    expect(ICEL).toBe(
      "Excerpts from the English translation of The Roman Missal © 2010, International Commission on English in the Liturgy Corporation. All rights reserved.",
    );
    const [notice] = itemNotices({ contentType: "PRAYER", slug: "confiteor", payload: {} });
    expect(noticeLine(notice!, createTranslator("es"))).toEqual({
      text: ICEL,
      url: null,
      licenseUrl: null,
      lang: "en",
    });
  });

  it("carries it on any page that shows one of them in full", () => {
    const guide = { contentType: "GUIDE", slug: "how-to-pray-the-rosary", payload: {} };
    expect(itemNotices(guide, ["sign-of-the-cross", "our-father"])).toEqual([]);
    expect(itemNotices(guide, ["sign-of-the-cross", "apostles-creed", "nicene-creed"])).toEqual([
      { kind: "credit", source: "roman-missal-icel-2010", text: ICEL, url: null },
    ]);
  });

  it("puts adaptations first, then credits", () => {
    const notices = itemNotices(
      { ...reworded, payload: { ...reworded.payload, citations: [URBAN] } },
      ["confiteor"],
    );
    expect(notices.map((n) => n.kind)).toEqual(["adapted", "credit"]);
  });

  it("leaves OpenStreetMap to the parish card that shows it, and credits it elsewhere", () => {
    const osm = "https://www.openstreetmap.org/node/1";
    expect(
      itemNotices({
        contentType: "PARISH",
        slug: "p",
        payload: { sourceRef: "osm:node/1", citations: [osm] },
      }),
    ).toEqual([]);
    // Cited only as the page's address, not as where the record came from: the card shows
    // no credit, so the notice does, with the link its licence asks for.
    expect(
      itemNotices({ contentType: "PARISH", slug: "p", payload: { canonicalUrl: osm } }),
    ).toEqual([
      {
        kind: "credit",
        source: "openstreetmap",
        text: "© OpenStreetMap contributors",
        url: "https://www.openstreetmap.org/copyright",
      },
    ]);
  });

  it("gives any other credit a source asks for, in its own words", () => {
    expect(
      itemNotices({
        contentType: "LITURGICAL",
        slug: "x",
        payload: { citations: ["https://catholic-resources.org/Lectionary/Index.htm"] },
      }),
    ).toEqual([
      {
        kind: "credit",
        source: "lectionary-felix-just",
        text: "Material provided by Rev. Felix Just, S.J., at https://catholic-resources.org",
        url: null,
      },
    ]);
  });
});
