/**
 * The /api/v1 presenters, one per type, older payload shapes included: what an app
 * receives must follow the owner's page rules, resolve embedded prayers, flag machine
 * text, and never carry an internal field.
 */
import { describe, expect, it, vi } from "vitest";

import { BY_TYPE, bySlug } from "./fixtures";
import * as F from "./fixtures";

vi.mock("@/lib/data/published", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/published")>();
  return {
    ...actual,
    listPublished: async (type: string) => BY_TYPE[type as keyof typeof BY_TYPE] ?? [],
    listPublishedBySlugs: async (type: string, slugs: readonly string[]) =>
      slugs.map((s) => bySlug(type as never, s)).filter(Boolean),
    getPublishedBySlug: async (type: string, slug: string) => bySlug(type as never, slug),
    hiddenDuplicateSaints: async () => [],
  };
});

import { presentItem } from "@/lib/api-v1/present/item";
import {
  presentParish,
  presentParishSummaries,
  presentParishWebsite,
} from "@/lib/api-v1/present/parish";
import { presentBlocks, presentVariant } from "@/lib/api-v1/present/prayer-text";

const en = { locale: "en" as const, weekday: 0 };

/** The internal fields no answer may carry, anywhere in its JSON. */
function expectNoInternals(value: unknown) {
  const text = JSON.stringify(value);
  expect(text).not.toContain('"_meta"');
  expect(text).not.toContain('"provenance"');
  expect(text).not.toContain('"citations"');
  expect(text).not.toContain("internal");
  expect(text).not.toContain("authorityLevel");
}

describe("prayer text variants", () => {
  it("marks a machine translation of the vernacular as machine, in the reader's language", () => {
    const v = presentVariant({
      code: "en",
      label: "Español",
      text: "Dios te salve, María.",
      preserve: false,
      lang: "es",
    });
    expect(v).toMatchObject({ code: "es", lang: "es", status: "machine", preserve: false });
    expect(v.stanzas.length).toBeGreaterThan(0);
  });

  it("keeps received Latin as received and a machine Greek fill as machine", () => {
    expect(
      presentVariant({ code: "la", label: "Latin", text: "Ave Maria.", preserve: true }).status,
    ).toBe("received");
    expect(
      presentVariant({
        code: "el",
        label: "Greek",
        text: "Χαῖρε.",
        preserve: true,
        unofficial: true,
      }).status,
    ).toBe("machine");
  });

  it("marks named prayers in instructions with exact offsets", () => {
    const blocks = presentBlocks("Pray the Our Father slowly.", [
      { slug: "our-father", title: "Our Father", variants: [] },
    ]);
    const block = blocks[0];
    expect(block?.kind).toBe("text");
    if (block?.kind === "text") {
      const m = block.mentions[0]!;
      expect(block.text.slice(m.start, m.end)).toBe("Our Father");
      expect(m.slug).toBe("our-father");
    }
  });
});

describe("presentItem, per type", () => {
  it("prayer: title then the prayer, with Latin and a flagged machine Greek", async () => {
    const d = await presentItem(F.HAIL_MARY, en);
    expect(d).toMatchObject({ type: "prayer", slug: "hail-mary", title: "Hail Mary", version: 3 });
    expect(d.url).toBe("https://etviafidei.com/prayers/hail-mary");
    const prayer = d.body.prayer as {
      variants: Array<{ code: string; status: string }>;
      shown: string;
    };
    expect(prayer.shown).toBe("en");
    expect(prayer.variants.map((v) => [v.code, v.status])).toEqual([
      ["en", "received"],
      ["la", "received"],
      ["el", "machine"],
    ]);
    expect(d.prayAlong).toEqual({ kind: "prayer", slug: "hail-mary" });
    expect(d.updatedAt).toBe("2026-11-20T10:00:00.000Z");
    expectNoInternals(d);
  });

  it("prayer (older worker shape): reads prayerText when there is no body", async () => {
    const d = await presentItem(F.WORKER_PRAYER, en);
    const prayer = d.body.prayer as { variants: Array<{ text: string }> };
    expect(prayer.variants[0]?.text).toContain("Eternal rest");
  });

  it("litany: flagged as a litany, its responses typed", async () => {
    const d = await presentItem(F.LITANY, en);
    expect(d.body.isLitany).toBe(true);
    const kinds = JSON.stringify((d.body.prayer as { variants: unknown[] }).variants[0]);
    expect(kinds).toContain('"response"');
  });

  it("saint: name, patronage, feast, dates lived, biography; no canonization row, no source pointer", async () => {
    const d = await presentItem(F.SAINT, en);
    const body = d.body as {
      status: string;
      facts: Array<{ label: string; value: string }>;
      sections: Array<{ id: string; heading: string | null }>;
      feastDay: unknown;
    };
    expect(body.status).toBe("blessed");
    expect(body.feastDay).toEqual({ month: 11, day: 21 });
    const labels = body.facts.map((f) => f.label);
    expect(labels.some((l) => /patron/i.test(l))).toBe(true);
    expect(labels.some((l) => /feast/i.test(l))).toBe(true);
    expect(labels.join(" ")).not.toMatch(/canoniz|beatif/i);
    expect(body.sections[0]).toMatchObject({ id: "biography", heading: null });
    expect(JSON.stringify(d)).not.toContain("A fuller biography");
    expectNoInternals(d);
  });

  it("saint: patronages are the cleaned list the page's Patronage fact shows", async () => {
    const saint = {
      ...F.SAINT,
      payload: {
        ...F.SAINT.payload,
        patronages: [
          "Patron Saint of the Diocese of Cloyne",
          "His specific patronages are not recorded",
          "Cebu",
          "Cebu",
        ],
      },
    };
    const body = (await presentItem(saint, en)).body as { patronages: string[] };
    expect(body.patronages).toEqual(["the Diocese of Cloyne", "Cebu"]);
    // The legacy single `patronage` string, when there is no list.
    const legacy = {
      ...F.SAINT,
      payload: { ...F.SAINT.payload, patronages: undefined, patronage: "Sailors" },
    };
    expect(((await presentItem(legacy, en)).body as { patronages: string[] }).patronages).toEqual([
      "Sailors",
    ]);
  });

  it("pope, doctor, rite: facts and background, no lede that repeats them", async () => {
    const pope = await presentItem(F.POPE, en);
    expect((pope.body.sections as Array<{ id: string }>).map((s) => s.id)).toEqual(["background"]);
    const doctor = await presentItem(F.DOCTOR, en);
    expect(doctor.body.lede).toBeNull();
    const rite = await presentItem(F.RITE, en);
    expect((rite.body.sections as Array<{ id: string }>).map((s) => s.id)).toEqual([
      "history",
      "background",
    ]);
  });

  it("says the small line over a name in the reader's language, a woman Doctor in the feminine", async () => {
    const doctor = (slug: string, title: string) =>
      F.row("DOCTOR", slug, title, { ecclesialRole: "religious", background: "A Doctor." });
    const saint = (slug: string, title: string, payload: Record<string, unknown>) =>
      F.row("SAINT", slug, title, { biography: "A life.", ...payload });
    const over = async (item: Parameters<typeof presentItem>[0], locale: "en" | "es" | "de") =>
      (await presentItem(item, { locale, weekday: 0 })).body.eyebrow;

    const teresa = doctor("doctor-teresa-of-avila", "Saint Teresa of Ávila");
    expect(await over(teresa, "en")).toBe("Religious · Doctor of the Church");
    expect(await over(teresa, "es")).toBe("Doctora de la Iglesia");
    expect(await over(teresa, "de")).toBe("Kirchenlehrerin");
    const john = doctor("doctor-john-of-the-cross", "Saint John of the Cross");
    expect(await over(john, "es")).toBe("Doctor de la Iglesia");
    expect(await over(john, "de")).toBe("Kirchenlehrer");

    // The saint's own page says the same title, and was in English in every language.
    const doctorOfTheChurch = { saintType: "doctor_of_the_church" };
    const asSaint = saint("saint-teresa-of-avila", "Saint Teresa of Ávila", doctorOfTheChurch);
    expect(await over(asSaint, "en")).toBe("Doctor of the Church");
    expect(await over(asSaint, "es")).toBe("Doctora de la Iglesia");
    const augustine = saint("saint-augustine", "Saint Augustine", doctorOfTheChurch);
    expect(await over(augustine, "es")).toBe("Doctor de la Iglesia");
    const venerable = saint("augustus-tolton", "Augustus Tolton", {
      canonizationStatus: "venerable",
    });
    expect(await over(venerable, "es")).toBe("Venerable");
    // Spanish cannot say "Blessed" of a person without knowing who it is: no word at all.
    const blessed = saint("a-name", "A Name", { canonizationStatus: "beatified" });
    expect(await over(blessed, "en")).toBe("Blessed");
    expect(await over(blessed, "es")).toBeNull();
  });

  it("sacrament: the Catechism's order, matter before form, no catechism references or key", async () => {
    const d = await presentItem(F.SACRAMENT, en);
    const sections = d.body.sections as Array<{
      id: string;
      content: { kind: string; pairs?: Array<{ label: string }> };
    }>;
    expect(sections.map((s) => s.id)).toEqual([
      "theologicalOverview",
      "institution",
      "matterAndForm",
      "minister",
      "recipient",
      "effects",
    ]);
    const pairs = sections.find((s) => s.id === "matterAndForm")!.content.pairs!;
    expect(pairs.map((p) => p.label)).toEqual(["Matter", "Form"]);
    expect(JSON.stringify(d)).not.toContain("CCC 1213-1284");
    // The summary is the overview: no lede repeats it.
    expect(d.body.lede).toBeNull();
  });

  it("marian title: facts with the apparition linked, and its prayers resolved", async () => {
    const d = await presentItem(F.MARIAN_TITLE, en);
    const prayers = d.body.prayers as Array<{ slug: string }>;
    expect(prayers.map((p) => p.slug)).toEqual(["hail-mary"]);
    expect(d.related).toEqual([
      expect.objectContaining({ type: "apparition", slug: "lourdes", relation: "apparition" }),
    ]);
  });

  it("apparition (older approvalStatus): status read, visionaries listed, title linked", async () => {
    const d = await presentItem(F.APPARITION, en);
    expect(d.body.approvedStatus).toBe("approved");
    expect(d.body.visionaries).toEqual(["Bernadette Soubirous"]);
    expect(d.related[0]).toMatchObject({ type: "marian-title", slug: "our-lady-of-lourdes" });
  });

  it("novena: nine day accordions with pray-along each, meditations and prompts never sent", async () => {
    const d = await presentItem(F.NOVENA, en);
    const days = (
      d.body.sections as Array<{
        id: string;
        content: { kind: string; items: Array<{ prayAlong: unknown; title: string }> };
      }>
    ).find((s) => s.id === "days")!;
    expect(days.content.kind).toBe("disclosures");
    expect(days.content.items).toHaveLength(9);
    expect(days.content.items[2]!.prayAlong).toEqual({
      kind: "novena",
      slug: "novena-to-saint-joseph",
      day: 3,
    });
    const text = JSON.stringify(d);
    expect(text).not.toContain("SECRET MEDITATION");
    expect(text).not.toContain("SECRET PROMPT");
    // The prayers the days name, resolved: the Our Father (listed) and the Hail Mary (named).
    expect((d.body.prayers as Array<{ slug: string }>).map((p) => p.slug)).toEqual([
      "our-father",
      "hail-mary",
    ]);
  });

  it("novena (Divine Mercy): days say their titles are intentions and link their authorized text", async () => {
    const d = await presentItem(F.DIVINE_MERCY_NOVENA, en);
    const days = (
      d.body.sections as Array<{
        id: string;
        content: {
          kind: string;
          dayTitlesAreIntentions?: boolean;
          items: Array<{ title: string; authorizedTextUrl?: string | null }>;
        };
      }>
    ).find((s) => s.id === "days")!;
    expect(days.content.dayTitlesAreIntentions).toBe(true);
    expect(days.content.items[0]).toMatchObject({
      title: "All mankind, especially sinners",
      authorizedTextUrl: "https://thedivinemercy.org/message/devotions/novena/firstday",
    });
    expect(days.content.items[7]!.authorizedTextUrl).toBe(
      "https://thedivinemercy.org/message/devotions/novena/eighthday",
    );
    // Only https leaves the app.
    expect(days.content.items[8]!.authorizedTextUrl).toBeNull();
    const text = JSON.stringify(d);
    expect(text).not.toContain("SECRET MEDITATION");
    expect(text).not.toContain("SECRET PROMPT");
    // The flag lives on the days, not as a section of its own.
    expect((d.body.sections as Array<{ id: string }>).map((s) => s.id)).not.toContain(
      "dayTitlesAreIntentions",
    );
    expectNoInternals(d);
  });

  it("novena (no intentions, no links): the flag is false and every day's link is null", async () => {
    const d = await presentItem(F.NOVENA, en);
    const days = (
      d.body.sections as Array<{
        id: string;
        content: {
          dayTitlesAreIntentions?: boolean;
          items: Array<{ authorizedTextUrl?: string | null }>;
        };
      }>
    ).find((s) => s.id === "days")!;
    expect(days.content.dayTitlesAreIntentions).toBe(false);
    expect(days.content.items.every((i) => i.authorizedTextUrl === null)).toBe(true);
  });

  it("novena (older day shape keyed text): days still read", async () => {
    const d = await presentItem(F.OLD_NOVENA, en);
    const days = (d.body.sections as Array<{ id: string; content: { items: unknown[] } }>).find(
      (s) => s.id === "days",
    )!;
    expect(days.content.items).toHaveLength(9);
  });

  it("devotion (older howToPractice): instructions with prayers named, indulgence source hidden", async () => {
    const d = await presentItem(F.DEVOTION, en);
    const sections = d.body.sections as Array<{ id: string; heading: string | null }>;
    expect(sections[0]).toMatchObject({ id: "howToPractice", heading: "How to practice" });
    expect((d.body.prayers as Array<{ slug: string }>).map((p) => p.slug)).toEqual([
      "sign-of-the-cross",
      "our-father",
      "hail-mary",
    ]);
    expect(JSON.stringify(d)).not.toContain("Enchiridion");
  });

  it("guide (Rosary): steps open, the four sets with pray-along each, prayers of the guide", async () => {
    const d = await presentItem(F.GUIDE, en);
    const body = d.body as Record<string, unknown>;
    expect(body.stepCount).toBe(3);
    const steps = (body.sections as Array<{ id: string; content: { kind: string } }>).find(
      (s) => s.id === "guide-steps",
    )!;
    expect(steps.content.kind).toBe("steps");
    const rosary = body.rosary as {
      todaySet: string;
      sets: Array<{ key: string; prayAlong: unknown }>;
    };
    expect(rosary.sets.map((s) => s.key)).toEqual(["joyful", "sorrowful", "glorious", "luminous"]);
    expect(rosary.todaySet).toBe("glorious"); // Sunday
    expect((body.outline as Array<{ id: string }>).map((o) => o.id)).toContain("guide-prayers");
    expect((body.prayers as Array<{ slug: string }>).map((p) => p.slug)).toEqual([
      "sign-of-the-cross",
      "our-father",
      "hail-mary",
    ]);
    expect(d.prayAlong).toEqual({ kind: "guide", slug: "how-to-pray-the-rosary", set: "glorious" });
  });

  it("spiritual practice: tradition, duration and when as facts; how to practise", async () => {
    const d = await presentItem(F.PRACTICE, en);
    const facts = (d.body.facts as Array<{ value: string }>).map((f) => f.value);
    expect(facts).toContain("Ignatian");
    expect(facts).toContain("Daily");
  });

  it("church document: facts, key themes and the full text link", async () => {
    const d = await presentItem(F.DOCUMENT, en);
    expect(d.body.fullTextUrl).toMatch(/^https:\/\/www\.vatican\.va\//);
    expect((d.body.sections as Array<{ id: string }>).map((s) => s.id)).toEqual(["keyThemes"]);
  });

  it("liturgical entry: rank, date and season facts; readings listed", async () => {
    const d = await presentItem(F.LITURGICAL, en);
    expect((d.body.sections as Array<{ id: string }>).map((s) => s.id)).toEqual([
      "body",
      "associatedReadings",
    ]);
  });

  it("parish: name, designation, address and directions; unconfirmed details withheld; OSM credit", async () => {
    const d = await presentItem(F.PARISH, en);
    const body = d.body as Record<string, unknown>;
    expect(body.addressLines).toEqual([
      "10472 Beach Boulevard",
      "Jacksonville, Florida 32246",
      "United States",
    ]);
    expect(body.attribution).toMatchObject({ url: "https://www.openstreetmap.org/copyright" });
    const text = JSON.stringify(d);
    expect(text).not.toContain("641-1414");
    expect(text).not.toContain("example.org");
    expect(text).not.toContain("Sunday 9:00");
    expectNoInternals(d);
  });
});

describe("presentParish is the one parish presenter", () => {
  it("transliterates a name in another script and keeps the original beside it", async () => {
    const [summary] = await presentParishSummaries([F.KOREAN_PARISH], "en");
    expect(summary!.titleOriginal).toBe("명동대성당");
    expect(summary!.title).not.toBe("명동대성당");
    const body = await presentParish(F.KOREAN_PARISH, "en");
    expect(body.nameOriginal).toBe("명동대성당");
    // Nothing confirmed yet: no coordinates or directions, a Maps search for name and town.
    expect(body.directions).toBeNull();
    expect(body.location).toBeNull();
    expect(body.mapsSearch?.query).toMatch(/^Myeongdong .*, Seoul, South Korea$/);
    expect(body.mapsSearch?.googleMapsUrl).toContain("google.com/maps/search/");
    expect(JSON.stringify(body)).not.toContain("37.5633");
  });

  it("shows directions to a confirmed address and keeps the Maps search out", async () => {
    const body = await presentParish(F.PARISH, "en");
    expect(body.directions?.query).toBe("30.2869,-81.5389");
    expect(body.mapsSearch).toBeNull();
  });
});

describe("a parish card in the reader's language", () => {
  it("gives the designation and the country in the requested language", async () => {
    const [es] = await presentParishSummaries([F.PARISH], "es");
    expect(es).toMatchObject({ designationLabel: "Parroquia", country: "Estados Unidos" });
    const [pl] = await presentParishSummaries([F.PARISH], "pl");
    expect(pl).toMatchObject({ designationLabel: "Parafia", country: "Stany Zjednoczone" });
    const [zh] = await presentParishSummaries([F.PARISH], "zh");
    expect(zh).toMatchObject({ designationLabel: "堂区", country: "美国" });
    const body = await presentParish(F.PARISH, "fr");
    expect(body.designationLabel).toBe("Paroisse");
    expect((await presentParish(F.PARISH, "en")).designationLabel).toBe("Parish");
  });

  it("builds the detail's subtitle in that language and says so", async () => {
    const d = await presentItem(F.PARISH, { ...en, locale: "es" });
    expect(d.subtitle).toBe("Parroquia · Jacksonville, Florida, Estados Unidos");
    expect(d.language.shown).toBe("es");
    // The name is a proper name and stays as written.
    expect(d.title).toBe("Blessed Trinity Catholic Church");
  });
});

describe("a parish's website (the apps' Parish tab)", () => {
  const withWebsite = (website: unknown, verified: string[]) => ({
    ...F.PARISH,
    payload: { ...F.PARISH.payload, website, verifiedFields: verified },
  });

  it("an unconfirmed website never appears, in the body or anywhere in the answer", async () => {
    const body = await presentParish(F.PARISH, "en");
    expect(body.website).toBeNull();
    const d = await presentItem(F.PARISH, en);
    expect((d.body as Record<string, unknown>).website).toBeNull();
    expect(JSON.stringify(d)).not.toContain("example.org");
  });

  it("a confirmed one is sent with its host and whether it is https", async () => {
    const body = await presentParish(
      withWebsite("https://www.BlessedTrinity.org/welcome", ["address", "location", "website"]),
      "en",
    );
    expect(body.website).toEqual({
      url: "https://www.blessedtrinity.org/welcome",
      host: "www.blessedtrinity.org",
      secure: true,
    });
    const d = await presentItem(
      withWebsite("http://blessedtrinity.org", ["website"]) as typeof F.PARISH,
      en,
    );
    expect((d.body as Record<string, unknown>).website).toEqual({
      url: "http://blessedtrinity.org/",
      host: "blessedtrinity.org",
      secure: false,
    });
  });

  it("the summary rows never carry it", async () => {
    const [summary] = await presentParishSummaries(
      [withWebsite("https://blessedtrinity.org", ["website"])],
      "en",
    );
    expect(JSON.stringify(summary)).not.toContain("blessedtrinity");
  });

  it.each([
    ["www.blessedtrinity.org", "https://www.blessedtrinity.org/", true],
    ["  https://blessedtrinity.org/mass  ", "https://blessedtrinity.org/mass", true],
    ["https://münchen.de/pfarrei", "https://xn--mnchen-3ya.de/pfarrei", true],
  ])("%s reads as %s", (stored, url, secure) => {
    expect(presentParishWebsite(stored)).toMatchObject({ url, secure });
  });

  it.each([
    [null],
    [""],
    ["mailto:office@blessedtrinity.org"],
    ["javascript:alert(1)"],
    ["ftp://blessedtrinity.org/"],
    ["https://user:pass@blessedtrinity.org/"],
    ["https://localhost/"],
    ["blessed trinity parish"],
  ])("%s is not a website", (stored) => {
    expect(presentParishWebsite(stored)).toBeNull();
  });
});

describe("an item's notices (§3.2, 1.3)", () => {
  const ICEL =
    "Excerpts from the English translation of The Roman Missal © 2010, International Commission on English in the Liturgy Corporation. All rights reserved.";
  /** The fixtures' text reworded from Wikipedia's "X" (their default provenance). */
  const ADAPTED_X = {
    text: "Adapted from Wikipedia (X), CC BY-SA 4.0",
    url: "https://en.wikipedia.org/wiki/X",
    // The licence, linked on the page beside the article (CC BY-SA 4.0 section 3(a)(1)(C)).
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    lang: "en",
  };
  const APOSTLES_CREED = F.row("PRAYER", "apostles-creed", "Apostles' Creed", {
    body: "I believe in God, the Father almighty, Creator of heaven and earth. Amen.",
  });

  /** Present with the Apostles' Creed among the published prayers. */
  async function withCreed<T>(run: () => Promise<T>): Promise<T> {
    F.BY_TYPE.PRAYER!.push(APOSTLES_CREED);
    try {
      return await run();
    } finally {
      F.BY_TYPE.PRAYER!.splice(F.BY_TYPE.PRAYER!.indexOf(APOSTLES_CREED), 1);
    }
  }

  it("is always present, and empty when the page owes none", async () => {
    const plain = F.row("PRAYER", "anima-christi", "Anima Christi", {
      body: "Soul of Christ, sanctify me.",
      provenance: null,
    });
    const d = await presentItem(plain, en);
    expect(d.notices).toEqual([]);
    expect(d.credit).toBeNull();
  });

  it("credits a text reworded from Wikipedia as the website does, the licence named", async () => {
    const d = await presentItem(F.SAINT, en);
    expect(d.notices).toEqual([ADAPTED_X]);
    // `credit` is for text quoted word for word; a reworded text is credited once, here.
    expect(d.credit).toBeNull();
    expectNoInternals(d);
  });

  it("says it in the reader's language, the source as written", async () => {
    const d = await presentItem(F.SAINT, { ...en, locale: "es" });
    expect(d.notices).toEqual([
      {
        text: "Adaptado de Wikipedia (X), CC BY-SA 4.0",
        url: ADAPTED_X.url,
        licenseUrl: ADAPTED_X.licenseUrl,
        lang: "es",
      },
    ]);
  });

  it("leaves Wikipedia text quoted word for word to `credit`", async () => {
    const quoted = F.row("SAINT", "saint-quoted", "Saint Quoted", {
      biography: "Quoted from the article.",
      provenance: { article: "https://en.wikipedia.org/wiki/Quoted", biography: "wikipedia" },
    });
    const d = await presentItem(quoted, en);
    expect(d.credit).toMatchObject({ source: "wikipedia", title: "Quoted" });
    expect(d.notices).toEqual([]);
  });

  it("carries ICEL's notice on a Creed, as ICEL words it", async () => {
    const creed = F.row("PRAYER", "nicene-creed", "Nicene Creed", {
      body: "I believe in one God, the Father almighty, maker of heaven and earth. Amen.",
      provenance: null,
      citations: ["https://www.icel.org/"],
    });
    for (const locale of ["en", "ko"] as const) {
      const d = await presentItem(creed, { ...en, locale });
      expect(d.notices).toEqual([{ text: ICEL, url: null, licenseUrl: null, lang: "en" }]);
    }
  });

  it("carries it on a page that shows a Creed in full, and not on one that does not", async () => {
    const guide = F.row("GUIDE", "how-to-pray-the-chaplet", "How to Pray the Chaplet", {
      summary: "Step by step.",
      steps: [{ order: 1, title: "Begin", body: "Pray the Apostles' Creed." }],
      relatedPrayers: ["sign-of-the-cross", "apostles-creed"],
      provenance: null,
    });
    const shown = await withCreed(() => presentItem(guide, en));
    expect((shown.body.prayers as Array<{ slug: string }>).map((p) => p.slug)).toContain(
      "apostles-creed",
    );
    expect(shown.notices).toEqual([{ text: ICEL, url: null, licenseUrl: null, lang: "en" }]);
    // The same guide when the Creed is not published: its words are not shown, nothing owed.
    expect((await presentItem(guide, en)).notices).toEqual([]);
    // The Rosary guide lists no Creed among its prayers.
    expect((await presentItem(F.GUIDE, en)).notices).toEqual([ADAPTED_X]);
  });

  it("carries it on a prayer that opens a Creed in place from its name", async () => {
    const prayer = F.row("PRAYER", "rosary-opening", "Opening of the Rosary", {
      body: "Make the Sign of the Cross, then pray the Apostles' Creed.",
      provenance: null,
    });
    const d = await withCreed(() => presentItem(prayer, en));
    expect(d.notices).toEqual([{ text: ICEL, url: null, licenseUrl: null, lang: "en" }]);
  });

  it("leaves OpenStreetMap to the parish's own attribution", async () => {
    const d = await presentItem(F.PARISH, en);
    expect(d.body.attribution).toMatchObject({
      text: expect.stringContaining("© OpenStreetMap contributors"),
    });
    expect(JSON.stringify(d.notices)).not.toContain("OpenStreetMap");
  });
});
