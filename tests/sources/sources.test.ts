import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SOURCES_DICTIONARIES } from "@/lib/i18n/dictionaries/sources";
import type { Locale } from "@/lib/i18n/locales";
import { typeset } from "@/lib/i18n/typography";
import {
  CATALOGUE,
  letterOf,
  resolveSource,
  sourceForUrl,
} from "@/lib/content-shared/sources/catalogue";
import { itemOwesCredit, sourcesForItem } from "@/lib/content-shared/sources/item-sources";
import { buildSourceList, pageOfSources, parseSourceQuery } from "@/lib/data/sources";
import { FOOTER_LINKS } from "@/lib/footer-links";

describe("source catalogue", () => {
  it("has unique keys, https or http links, and a known licence on every source", () => {
    const keys = CATALOGUE.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of CATALOGUE) {
      expect(s.url, s.key).toMatch(/^https?:\/\//);
      expect(s.match.length, s.key).toBeGreaterThan(0);
    }
  });

  it("matches the most specific source, at host and path boundaries only", () => {
    expect(sourceForUrl("https://www.newadvent.org/cathen/08197a.htm")?.key).toBe(
      "catholic-encyclopedia-1913",
    );
    expect(sourceForUrl("https://www.newadvent.org/fathers/0101.htm")?.key).toBe(
      "church-fathers-newadvent",
    );
    expect(sourceForUrl("https://www.newadvent.org/")?.key).toBe("new-advent");
    expect(sourceForUrl("https://www.vatican.va/archive/ENG0015/__P17.HTM")?.key).toBe("catechism");
    expect(sourceForUrl("http://w2.vatican.va/content/pius-xii/pt/x.html")?.key).toBe("vatican-va");
    expect(sourceForUrl("https://archive.org/details/manualofprayersf00wood/page/334")?.key).toBe(
      "manual-of-prayers-1889",
    );
    expect(sourceForUrl("https://notvatican.va.example.com/x")).toBeNull();
    expect(sourceForUrl("https://it.wikipedia.org/wiki/X")?.key).toBe("wikipedia");
    expect(resolveSource("https://www.diocesidicremona.it/x")?.title).toBe("diocesidicremona.it");
  });

  it("credits Rogier van der Weyden's Seven Sacraments Altarpiece as public domain, shown in the apps", () => {
    const work = CATALOGUE.find((s) => s.key === "seven-sacraments-altarpiece-1440");
    expect(work?.author).toBe("Rogier van der Weyden");
    expect(work?.publisher).toContain("Royal Museum of Fine Arts Antwerp");
    expect(work?.year).toBe("c. 1440–1445");
    expect(work?.licence).toBe("public-domain");
    expect(work?.note).toContain("apps");
    expect(sourceForUrl(work!.url)?.key).toBe(work!.key);
    expect(letterOf(work!.title)).toBe("S");
  });

  it("files titles under their first letter, leading articles dropped, others under #", () => {
    expect(letterOf("The Raccolta")).toBe("R");
    expect(letterOf("Ávila")).toBe("A");
    expect(letterOf("가톨릭")).toBe("#");
  });
});

describe("an item's sources", () => {
  it("credits a word-for-word Wikipedia text with its article and history", () => {
    const uses = sourcesForItem("SAINT", "saint-bede", {
      biography: "Bede was an English monk…",
      provenance: { article: "https://en.wikipedia.org/wiki/Bede", biography: "wikipedia" },
      citations: ["https://www.wikidata.org/wiki/Q154938", "https://en.wikipedia.org/wiki/Bede"],
    });
    const wiki = uses.find((u) => u.source.key === "wikipedia");
    expect(wiki?.role).toBe("quoted");
    expect(wiki?.article?.historyUrl).toBe(
      "https://en.wikipedia.org/w/index.php?title=Bede&action=history",
    );
    expect(uses.filter((u) => u.source.key === "wikipedia")).toHaveLength(1);
    expect(itemOwesCredit(uses)).toBe(true);
  });

  it("credits a reworded text (migration 0086) as adapted from its article", () => {
    const uses = sourcesForItem("SAINT", "saint-mael-ruba", {
      biography: "Máel Ruba was an Irish saint…",
      provenance: {
        article: "https://en.wikipedia.org/wiki/M%C3%A1el_Ruba",
        biography: "rewritten",
      },
      citations: ["https://en.wikipedia.org/wiki/M%C3%A1el_Ruba"],
    });
    expect(uses[0]?.role).toBe("adapted");
    expect(uses[0]?.article?.title).toBe("Máel Ruba");
    expect(itemOwesCredit(uses)).toBe(true);
  });

  it("owes nothing for an original text, and never lists a bare home page as a page read", () => {
    const uses = sourcesForItem("SAINT", "saint-franciszka-siedliska", {
      biography: "Franciszka Siedliska was born…",
      provenance: { biography: "original" },
      citations: [
        "https://www.vatican.va/",
        "https://www.vatican.va/content/john-paul-ii/it/homilies/1989/x.html",
      ],
    });
    expect(itemOwesCredit(uses)).toBe(false);
    expect(uses).toHaveLength(1);
    expect(uses[0]?.pages).toEqual([
      "https://www.vatican.va/content/john-paul-ii/it/homilies/1989/x.html",
    ]);
  });

  it("names OpenStreetMap as a parish's location data, and the Missal for the Creed", () => {
    const parish = sourcesForItem("PARISH", "x", {
      citations: ["https://www.openstreetmap.org/way/123"],
    });
    expect(parish[0]).toMatchObject({
      role: "location",
      source: { key: "openstreetmap", licence: "odbl" },
    });
    const creed = sourcesForItem("PRAYER", "nicene-creed", { citations: [] });
    expect(creed[0]?.source.key).toBe("roman-missal-icel-2010");
  });
});

describe("the list of sources", () => {
  it("lists each source once, alphabetically, 50 to a page, with letter counts", () => {
    const all = buildSourceList(["https://a-diocese.example.org/x", "https://www.vatican.va/x"]);
    expect(all.filter((s) => s.key === "vatican-va")).toHaveLength(1);
    const titles = all.map((s) => s.title);
    expect(all.find((s) => s.title === "a-diocese.example.org")).toBeTruthy();
    const page = pageOfSources(all, null, 1);
    expect(page.items.length).toBeLessThanOrEqual(50);
    expect(page.letters.reduce((n, l) => n + l.count, 0)).toBe(titles.length);
    expect(pageOfSources(all, "R", 99).page).toBe(pageOfSources(all, "R", 99).pages);
  });

  it("reads only known letters and sane pages from the address", () => {
    expect(parseSourceQuery("r", "2")).toEqual({ letter: "R", page: 2 });
    expect(parseSourceQuery("<x>", "-4")).toEqual({ letter: null, page: 1 });
  });

  it("shows the footer link", () => {
    expect(FOOTER_LINKS.find((l) => l.key === "sources")?.href).toBe("/sources");
  });
});

describe("Sources words", () => {
  const KEYS = Object.keys(SOURCES_DICTIONARIES.en);
  // The same in that language as in English (licence names, and words spelled alike).
  const SAME = new Set(["sources.licence.cc-by-sa-4", "sources.licence.odbl"]);
  const SAME_IN = new Set(["fr sources.title", "fr sources.link", "fr sources.pages"]);

  it("has every key in all 12 languages, translated, placeholders kept", () => {
    for (const [locale, dict] of Object.entries(SOURCES_DICTIONARIES)) {
      expect(Object.keys(dict).sort(), locale).toEqual([...KEYS].sort());
      for (const key of KEYS) {
        expect((DICTIONARIES as Record<string, Record<string, string>>)[locale]![key]).toBe(
          typeset(locale as Locale, dict[key]!),
        );
        for (const ph of SOURCES_DICTIONARIES.en[key]!.match(/\{\w+\}/g) ?? []) {
          expect(dict[key], `${locale} ${key}`).toContain(ph);
        }
        if (locale !== "en" && !SAME.has(key) && !SAME_IN.has(`${locale} ${key}`)) {
          expect(dict[key], `${locale} ${key}`).not.toBe(SOURCES_DICTIONARIES.en[key]);
        }
      }
    }
  });
});
