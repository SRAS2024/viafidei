/**
 * Published rows for the /api/v1 tests, one or more per type, including the older
 * payload shapes the worker once wrote (prayerText for body, howToPractice, day
 * objects keyed `text`, approvalStatus, …) and the internal fields that must never
 * reach an app (_meta, provenance, citations).
 */
import type { ChecklistContentType } from "@prisma/client";

import type { PublishedItem } from "@/lib/data/published";

let n = 0;

export function row(
  contentType: ChecklistContentType,
  slug: string,
  title: string,
  payload: Record<string, unknown>,
  extra: Partial<PublishedItem> = {},
): PublishedItem & { updatedAt: Date } {
  n += 1;
  return {
    id: `c${String(n).padStart(9, "0")}abcdefghij`,
    checklistItemId: `ci${n}`,
    contentType,
    slug,
    title,
    subtitle: "",
    payload: {
      citations: ["https://www.vatican.va/x"],
      _meta: { secret: "internal" },
      provenance: { article: "https://en.wikipedia.org/wiki/X", biography: "rewritten" },
      ...payload,
    },
    authorityLevel: "TRUSTED_PUBLISHER",
    version: 3,
    publishedAt: new Date("2026-01-01T00:00:00Z"),
    feastMonth: null,
    feastDayOfMonth: null,
    updatedAt: new Date("2026-11-20T10:00:00Z"),
    ...extra,
  };
}

export const SIGN_OF_THE_CROSS = row("PRAYER", "sign-of-the-cross", "Sign of the Cross", {
  body: "In the name of the Father, and of the Son, and of the Holy Spirit. Amen.",
  latin: "In nomine Patris, et Filii, et Spiritus Sancti. Amen.",
  prayerType: "general",
  category: "trinitarian",
});

export const OUR_FATHER = row("PRAYER", "our-father", "Our Father", {
  body: "Our Father, who art in heaven, hallowed be thy name; thy kingdom come, thy will be done on earth as it is in heaven. Amen.",
  latin: "Pater noster, qui es in caelis, sanctificetur nomen tuum. Amen.",
  prayerType: "general",
  category: "general",
});

export const HAIL_MARY = row("PRAYER", "hail-mary", "Hail Mary", {
  body: "Hail Mary, full of grace, the Lord is with thee. Blessed art thou among women. Amen.",
  latin: "Ave Maria, gratia plena, Dominus tecum. Amen.",
  greek: "Θεοτόκε Παρθένε, χαῖρε, κεχαριτωμένη Μαρία.",
  machineTranslated: ["greek"],
  prayerType: "marian",
  category: "marian",
});

/** An older worker prayer: its text under `prayerText`, no `body`. */
export const WORKER_PRAYER = row("PRAYER", "prayer-for-the-dead", "Prayer for the Dead", {
  prayerText:
    "Eternal rest grant unto them, O Lord, and let perpetual light shine upon them. Amen.",
  prayerType: "intercession",
});

export const LITANY = row("PRAYER", "litany-of-loreto", "Litany of Loreto", {
  body: "Lord, have mercy.\nR. Lord, have mercy.\nHoly Mary, pray for us.",
  prayerType: "litany",
  category: "litany",
});

export const SAINT = row(
  "SAINT",
  "saint-franciszka-siedliska",
  "Blessed Franciszka Siedliska",
  {
    canonicalName: "Franciszka Siedliska",
    canonizationStatus: "beatified",
    canonizationDate: "1989-04-23",
    patronages: ["the Sisters of the Holy Family of Nazareth"],
    birthDate: "1842",
    deathDate: "1902",
    saintType: "founder",
    biography:
      "Franciszka Siedliska founded the Sisters of the Holy Family of Nazareth and served families in Rome and America. A fuller biography is recorded in the English-language Wikipedia article and on Wikidata.",
  },
  { feastMonth: 11, feastDayOfMonth: 21 },
);

export const POPE = row("POPE", "pope-saint-linus", "Pope Saint Linus", {
  papacyStart: "c. 67",
  papacyEnd: "c. 76",
  background: "Linus succeeded Peter as Bishop of Rome, as Irenaeus records in Against Heresies.",
});

export const DOCTOR = row(
  "DOCTOR",
  "thomas-aquinas",
  "Saint Thomas Aquinas",
  {
    doctorTitle: "Angelic Doctor",
    ecclesialRole: "priest",
    feastDay: "01-28",
    background:
      "Thomas Aquinas (1225-1274) was a Dominican friar and theologian of Paris and Naples.",
    summary: "The Angelic Doctor.",
  },
  { feastMonth: 1, feastDayOfMonth: 28 },
);

export const RITE = row("RITE", "rite-maronite", "Maronite Rite", {
  family: "west_syriac",
  region: "Lebanon",
  history: "The Maronite Church keeps the West Syriac liturgy of Antioch.",
  background: "It has never been out of communion with Rome.",
  summary: "The Maronite Church.",
});

export const SACRAMENT = row("SACRAMENT", "baptism", "Baptism", {
  sacramentKey: "baptism",
  summary: "Baptism is the basis of the whole Christian life (CCC 1213).",
  theologicalOverview: "Baptism is the basis of the whole Christian life (CCC 1213).",
  institution: "Instituted by Christ (Matthew 28:19).",
  matterAndForm: { form: "I baptize you in the name of the Father…", matter: "Water" },
  minister: "Ordinarily a bishop, priest or deacon.",
  recipient: "Every person not yet baptized.",
  effects: ["Forgiveness of sins", "New birth as a child of God"],
  catechismReferences: ["CCC 1213-1284"],
});

export const MARIAN_TITLE = row("MARIAN_TITLE", "our-lady-of-lourdes", "Our Lady of Lourdes", {
  summary: "Mary as she appeared to Bernadette Soubirous at Lourdes in 1858.",
  origin: "The title recalls the apparitions at the grotto of Massabielle in 1858.",
  theologicalSignificance:
    "It honours the Immaculate Conception, the name Mary gave herself there.",
  feastDay: "02-11",
  associatedApparitionSlug: "lourdes",
  associatedPrayers: ["hail-mary"],
});

/** An older apparition: `approvalStatus` where the schema says `approvedStatus`. */
export const APPARITION = row("APPARITION", "lourdes", "Lourdes", {
  approvalStatus: "approved",
  location: "Lourdes",
  country: "France",
  yearOfApparition: 1858,
  summary: "Eighteen apparitions of Mary to Bernadette Soubirous in 1858 at the grotto.",
  background: "The Bishop of Tarbes recognised the apparitions in 1862.",
  visionaries: ["Bernadette Soubirous"],
  messageHighlights: ["Penance", "I am the Immaculate Conception"],
  associatedMarianTitleSlug: "our-lady-of-lourdes",
});

export const NOVENA = row("NOVENA", "novena-to-saint-joseph", "Novena to Saint Joseph", {
  summary: "Nine days of prayer to Saint Joseph before his solemnity.",
  intentionTheme: "a holy death",
  typicalStartDate: "03-10",
  background: "Prayed before March 19.",
  days: Array.from({ length: 9 }, (_, i) => ({
    day: i + 1,
    title: `Joseph, ${["just", "chaste", "prudent", "obedient", "faithful", "patient", "poor", "worker", "patron"][i]}`,
    meditation: `SECRET MEDITATION ${i + 1} — never shown`,
    intentionPrompt: `SECRET PROMPT ${i + 1}`,
    prayerText: "Pray one Our Father and one Hail Mary. O Saint Joseph, pray for us. Amen.",
  })),
  relatedPrayers: ["our-father"],
});

/** An older novena: days keyed `text`, no titles. */
export const OLD_NOVENA = row("NOVENA", "old-novena", "Old Novena", {
  summary: "An older record whose days are stored under text.",
  days: Array.from({ length: 9 }, (_, i) => ({ day: i + 1, text: `Day text ${i + 1}. Amen.` })),
});

/**
 * The Divine Mercy Novena's shape (src/lib/checklist/knowledge/novenas.ts): each day's
 * title is its intention, and each day links to its authorized text. Day 9's link is
 * not https and must not be sent. Kept out of BY_TYPE so list counts stay as they are.
 */
export const DIVINE_MERCY_NOVENA = row("NOVENA", "divine-mercy-novena", "Divine Mercy Novena", {
  summary: "Nine days of prayer before Divine Mercy Sunday.",
  dayTitlesAreIntentions: true,
  days: Array.from({ length: 9 }, (_, i) => ({
    day: i + 1,
    title: i === 0 ? "All mankind, especially sinners" : `Intention ${i + 1}`,
    meditation: `SECRET MEDITATION ${i + 1}`,
    intentionPrompt: `SECRET PROMPT ${i + 1}`,
    prayerText: "Pray the Chaplet of Divine Mercy. Amen.",
    authorizedTextUrl:
      i === 8
        ? "http://thedivinemercy.org/message/devotions/novena/ninthday"
        : `https://thedivinemercy.org/message/devotions/novena/${["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"][i]}day`,
  })),
});

/** An older devotion: instructions under `howToPractice`. */
export const DEVOTION = row("DEVOTION", "the-holy-rosary", "The Holy Rosary", {
  summary: "The Rosary of the Blessed Virgin Mary.",
  devotionType: "marian",
  howToPractice: "Begin with the Sign of the Cross, then pray the Our Father and ten Hail Marys.",
  background: "Commended by the popes for centuries.",
  durationMinutes: 20,
  indulgences: { claimed: true, citation: "Enchiridion Indulgentiarum, grant 17" },
  relatedPrayers: ["hail-mary"],
});

export const GUIDE = row("GUIDE", "how-to-pray-the-rosary", "How to Pray the Holy Rosary", {
  summary: "Pray the Rosary step by step.",
  kind: "rosary",
  intro: "The Rosary is a meditation on the life of Christ with Mary.",
  whatYouNeed: ["A rosary"],
  whenToPray: "Any time; daily if you can.",
  tips: ["Go slowly."],
  durationMinutes: 20,
  steps: [
    {
      order: 1,
      title: "Begin",
      body: "Make the Sign of the Cross and pray the Apostles' Creed on the crucifix.",
    },
    {
      order: 2,
      title: "Our Father",
      body: "On the first large bead, pray the Our Father for the Holy Father.",
    },
    {
      order: 3,
      title: "Three Hail Marys",
      body: "On the three small beads, pray a Hail Mary on each bead for faith, hope and charity.",
    },
  ],
  relatedPrayers: ["sign-of-the-cross", "our-father", "hail-mary"],
});

export const PRACTICE = row("SPIRITUAL_PRACTICE", "the-examen", "The Examen", {
  summary: "A daily review of the day in God's presence.",
  practiceKind: "examen",
  instructions: "Pray the Our Father at the end of a short review of your day with gratitude.",
  tradition: "Ignatian",
  frequency: "Daily",
  durationMinutes: 15,
});

export const DOCUMENT = row("CHURCH_DOCUMENT", "lumen-gentium", "Lumen Gentium", {
  documentType: "council_document",
  issuingAuthority: "Second Vatican Council",
  issuedDate: "1964-11-21",
  summary:
    "The Dogmatic Constitution on the Church, promulgated by Pope Paul VI on 21 November 1964 at the Second Vatican Council.",
  keyThemes: ["The Church as mystery", "The People of God"],
  canonicalUrl:
    "https://www.vatican.va/archive/hist_councils/ii_vatican_council/documents/vat-ii_const_19641121_lumen-gentium_en.html",
});

export const LITURGICAL = row(
  "LITURGICAL",
  "memorial-of-our-lady-of-the-rosary",
  "Memorial of Our Lady of the Rosary",
  {
    kind: "memorial",
    rank: "memorial",
    season: "ordinary_time",
    feastDate: "10-07",
    summary: "The memorial of Our Lady of the Rosary, kept on October 7.",
    body: "The memorial recalls the victory at Lepanto in 1571, credited to the praying of the Rosary.",
    associatedSaintSlugs: [],
    associatedReadings: ["Acts 1:12-14", "Luke 1:26-38"],
  },
);

export const PARISH = row(
  "PARISH",
  "blessed-trinity-catholic-church-jacksonville",
  "Blessed Trinity Catholic Church",
  {
    designation: "parish",
    address: "10472 Beach Boulevard",
    city: "Jacksonville",
    state: "Florida",
    postalCode: "32246",
    country: "United States",
    countryCode: "US",
    latitude: 30.2869,
    longitude: -81.5389,
    phone: "(904) 641-1414",
    website: "https://example.org",
    massTimes: "Sunday 9:00",
    sourceRef: "osm:way/123",
    citations: ["https://www.openstreetmap.org/way/123"],
    // Confirmed against an official source; phone, website and times are not.
    verifiedFields: ["address", "postalCode", "location"],
  },
);

/** A parish named in Korean: transliterated, with the original beside it. */
export const KOREAN_PARISH = row("PARISH", "myeongdong-cathedral", "명동대성당", {
  designation: "cathedral",
  city: "Seoul",
  country: "South Korea",
  countryCode: "KR",
  latitude: 37.5633,
  longitude: 126.9873,
});

export const ALL_PRAYERS = [SIGN_OF_THE_CROSS, OUR_FATHER, HAIL_MARY, WORKER_PRAYER, LITANY];

export const BY_TYPE: Partial<
  Record<ChecklistContentType, Array<PublishedItem & { updatedAt: Date }>>
> = {
  PRAYER: ALL_PRAYERS,
  SAINT: [SAINT],
  POPE: [POPE],
  DOCTOR: [DOCTOR],
  RITE: [RITE],
  SACRAMENT: [SACRAMENT],
  MARIAN_TITLE: [MARIAN_TITLE],
  APPARITION: [APPARITION],
  NOVENA: [NOVENA, OLD_NOVENA],
  DEVOTION: [DEVOTION],
  GUIDE: [GUIDE],
  SPIRITUAL_PRACTICE: [PRACTICE],
  CHURCH_DOCUMENT: [DOCUMENT],
  LITURGICAL: [LITURGICAL],
  PARISH: [PARISH, KOREAN_PARISH],
};

export function bySlug(contentType: ChecklistContentType, slug: string) {
  return (BY_TYPE[contentType] ?? []).find((r) => r.slug === slug) ?? null;
}
