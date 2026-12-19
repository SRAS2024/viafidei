/**
 * 1.4: the website's own short words about its content, in the reader's language.
 *
 * The API answers in the reader's language where it can, and in English where it cannot: the
 * value of every fact ("January 1", "Since 2025", "About 20 minutes"), the headings of a page's
 * parts ("History", "Days"), a list's filters ("Martyrs"), a card's kind ("Encyclical",
 * "Marian devotion"), and a card's line until its translation is ready ("Virgin, patron of the
 * Americas · Feast January 1"). The 1.3.1 pictures showed them inside French, Korean and
 * Chinese sentences. The words the website can write are known (they come from closed lists in
 * its code), so the app says each in the reader's language and leaves anything else as it
 * came: a saint's patronage, a place, a title, a sentence. Words left in English are marked as
 * English, so a screen reader says them in its English voice.
 *
 * For an English reader no word is changed, only the long dash of the few lines the website
 * writes with one: the app writes none in any language.
 *
 * Pure and tested (__tests__/polish-14-content.test.ts, __tests__/words-14.test.ts).
 */
import type { SectionKey } from "@/api/types";
import { dateOf } from "./civil";
import {
  formatCivil,
  formatDayOfYear,
  ordinalLabel,
  parseEnglishDate,
  romanNumeral,
  weekdayLabel,
} from "./format";
import { counted, matchLocale, type Locale, type MessageKey, type Translate } from "./index";
import { referenceWords } from "./scripture";
import { NO_BREAK } from "./typography";

/** Words to show, and the language they are in when it is not the reader's. */
export type Said = { text: string; lang?: string };

/**
 * The language of an item's own title and description where it is not the reader's. The website
 * writes in English and sends what it has not translated as it was written: the Church's history,
 * a page whose translation is still to come, and everything in Latin, into which it translates
 * nothing. (A title kept on the phone does not say, and is taken for translated but in Latin.) A
 * parish is named in its own language, whatever the reader's.
 */
export function contentLang(
  locale: Locale,
  item: { type?: string; translated?: boolean },
): string | undefined {
  if (locale === "en" || item.type === "parish") return undefined;
  const translated = item.translated ?? locale !== "la";
  return item.type === "history-event" || !translated ? "en" : undefined;
}

/** The same for the words of an item's page, which says what it is shown in. */
export function pageLang(
  locale: Locale,
  page: { language?: { shown: string } } | null | undefined,
): string | undefined {
  const shown = page?.language?.shown;
  return shown && shown !== locale ? shown : undefined;
}

/**
 * 1.5: the language of one part of an item's page (a section, the lede). A page can be half
 * translated: its title in the reader's language while "What the Church teaches" is still the
 * English it was written in, and the page names one language for all of it, the reader's. So the
 * website names each part's own (`own`: a section's `lang`), and the part is read in that
 * language's voice; none where it is the reader's. An older website names none: the part takes
 * `page`, the page's (pageLang).
 */
export function partLang(
  locale: Locale,
  own: string | null | undefined,
  page: string | undefined,
): string | undefined {
  if (!own) return page;
  return matchLocale(own) === locale ? undefined : own;
}

/** Every whole phrase the website can write, and the words for it. */
const PHRASES: Readonly<Record<string, MessageKey>> = {
  // What a page is (a search result's kind, a guide's label).
  Prayer: "site:search.type.prayer",
  Litany: "site:search.type.litany",
  Apparition: "site:search.type.apparition",
  "Our Lady": "site:search.type.ourLady",
  Pope: "site:search.type.pope",
  Parish: "site:search.type.parish",
  Devotion: "site:search.type.devotion",
  Novena: "site:search.type.novena",
  Guide: "site:search.type.guide",
  Sacrament: "site:search.type.sacrament",
  Liturgy: "site:search.type.liturgy",
  "Church Document": "site:search.type.churchDocument",
  Rite: "site:search.type.rite",
  "Spiritual Life": "site:search.type.spiritualLife",
  "Pope, Bishop of Rome": "site:search.type.pope",
  "A Catholic parish": "site:search.type.parish",
  "Spiritual practice": "site:search.type.spiritualLife",
  "A practice of the spiritual life": "site:search.type.spiritualLife",
  "A liturgical rite of the Catholic Church": "site:label.liturgy.rite",
  "A guide to Catholic life and practice": "site:search.type.guide",
  // A guide's kind or category.
  Rosary: "site:label.guide.rosary",
  Chaplet: "site:label.guide.chaplet",
  Confession: "site:label.guide.confession",
  Adoration: "site:label.guide.adoration",
  Consecration: "site:label.guide.consecration",
  Discernment: "site:label.guide.discernment",
  Vocation: "site:label.guide.vocation",
  OCIA: "site:label.guide.ocia",
  Mass: "site:label.guide.mass",
  "Liturgy of the Hours": "site:label.guide.liturgyOfTheHours",
  Sacraments: "site:label.guide.sacraments",
  Funerals: "site:label.guide.funerals",
  Marriage: "site:label.guide.marriage",
  Family: "site:label.guide.family",
  Seasons: "site:label.guide.seasons",
  Pilgrimage: "site:label.guide.pilgrimage",
  Sacramentals: "site:label.guide.sacramentals",
  Scripture: "site:label.guide.scripture",
  "Mass & Liturgy": "site:label.guide.massAndLiturgy",
  "How to pray the Rosary": "site:label.guide.rosary",
  "How to pray a chaplet": "site:label.guide.chaplet",
  "Preparing for Confession": "site:label.guide.confession",
  "Eucharistic Adoration": "site:label.guide.adoration",
  "Marian consecration": "site:label.guide.consecration",
  "Lenten guide": "site:label.guide.lent",
  "Advent guide": "site:label.guide.advent",
  "Becoming Catholic (OCIA)": "site:label.guide.ocia",
  "Attending Mass": "site:label.guide.mass",
  "Catholic funeral": "site:label.guide.funerals",
  "Catholic marriage": "site:label.guide.marriage",
  "Family life": "site:label.guide.family",
  "Liturgical season": "site:label.guide.seasons",
  "Praying with Scripture": "site:label.guide.scripture",
  "Mass and liturgy": "site:label.guide.massAndLiturgy",
  "Preparing for Baptism": "sacrament.baptism",
  "Preparing for Confirmation": "sacrament.confirmation",
  "Preparing for the Eucharist": "sacrament.eucharist",
  "Preparing for the Anointing of the Sick": "sacrament.anointing",
  "Preparing for Holy Orders": "sacrament.holyOrders",
  "Preparing for Matrimony": "sacrament.matrimony",
  // A spiritual practice's kind.
  "Contemplative prayer": "site:label.practice.contemplativePrayer",
  "Lectio divina": "site:label.practice.lectioDivina",
  "Daily examen": "site:label.practice.examen",
  Fasting: "site:label.practice.fasting",
  Almsgiving: "site:label.practice.almsgiving",
  "Way of the Cross": "site:label.practice.wayOfTheCross",
  "Spiritual direction": "site:label.practice.spiritualDirection",
  "Vocational discernment": "site:label.practice.vocationalDiscernment",
  Mortification: "site:label.practice.mortification",
  "Vocal prayer": "site:label.practice.vocalPrayer",
  "Spiritual reading": "site:label.practice.spiritualReading",
  Penance: "site:label.practice.penance",
  "Eucharistic devotion": "site:label.practice.eucharisticDevotion",
  "Work as prayer": "site:label.practice.workAsPrayer",
  "Works of mercy": "site:label.practice.worksOfMercy",
  "Silence and solitude": "site:label.practice.silence",
  "Family prayer": "site:label.practice.familyPrayer",
  // A devotion's kind.
  "Marian devotion": "devotion.marian",
  "Devotion to Christ": "devotion.christ",
  "Devotion to the Passion": "devotion.passion",
  "Devotion of reparation": "devotion.reparation",
  "Devotion to the angels": "devotion.angels",
  "Liturgical prayer of the Church": "devotion.liturgical",
  "Catholic devotion": "devotion.general",
  "A devotion of the Catholic faithful": "devotion.general",
  // A novena ("begins …" is a part of its own).
  "Nine-day novena": "site:search.type.novena",
  "A nine-day Catholic devotion": "site:search.type.novena",
  // The liturgy: a day's rank and season, and what an entry is when it is no day.
  Solemnity: "liturgy.rank.solemnity",
  Feast: "liturgy.rank.feast",
  Memorial: "liturgy.rank.memorial",
  "Optional memorial": "liturgy.rank.optionalMemorial",
  Advent: "liturgy.season.advent",
  "Christmas season": "liturgy.season.christmas",
  "Ordinary Time": "liturgy.season.ordinary",
  Lent: "liturgy.season.lent",
  "Sacred Triduum": "liturgy.season.triduum",
  "Easter season": "liturgy.season.easter",
  Movable: "date.movable",
  movable: "date.movable",
  "Season of the liturgical year": "site:label.liturgy.season",
  "The liturgical year": "site:label.liturgy.year",
  "Order of Mass": "site:label.liturgy.orderOfMass",
  "Part of the Mass": "site:label.liturgy.partOfMass",
  "Liturgical book": "site:label.liturgy.book",
  "Prayer of the Church": "site:label.liturgy.prayerOfTheChurch",
  "Liturgical rite": "site:label.liturgy.rite",
  Council: "site:label.liturgy.council",
  "Liturgical symbolism": "site:label.liturgy.symbolism",
  "Liturgical glossary": "site:label.liturgy.glossary",
  "A day of the liturgical calendar": "site:label.liturgy.day",
  // Our Lady.
  "Title of the Blessed Virgin Mary": "site:label.marian.title",
  "Marian dogma": "site:label.marian.dogma",
  "Church-approved Marian apparition": "apparition.approved",
  "Church-approved apparition of Christ": "apparition.approvedOther",
  "Church-approved apparition of a saint": "apparition.approvedOther",
  "Church-approved apparition of an angel": "apparition.approvedOther",
  "Marian apparition granted nihil obstat": "apparition.nihilObstat",
  "Marian apparition under Church review": "apparition.underReview",
  "Marian apparition not confirmed by the Church": "apparition.notConfirmed",
  "Marian apparition not approved by the Church": "apparition.notApproved",
  "Reported apparition judged not supernatural": "apparition.notSupernatural",
  "Reported apparition not permitted by the Church": "apparition.notPermitted",
  "Private revelation": "apparition.private",
  "Reported Marian apparition": "apparition.reported",
  // A sacrament's group.
  "Sacrament of Christian Initiation": "site:label.sacrament.initiation",
  "Sacrament of Healing": "site:label.sacrament.healing",
  "Sacrament at the Service of Communion": "site:label.sacrament.service",
  "One of the seven sacraments of the Church": "site:label.sacrament.any",
  // A Church document's kind.
  Encyclical: "doc.encyclical",
  "Apostolic Exhortation": "doc.exhortation",
  "Apostolic Constitution": "doc.constitution",
  "Motu Proprio": "doc.motuProprio",
  "Apostolic Letter": "doc.letter",
  Decree: "doc.decree",
  Declaration: "doc.declaration",
  "Council Document": "doc.council",
  Catechism: "filter.church-documents.catechism",
  "Dogmatic Definition": "doc.dogmaticDefinition",
  "Dogmatic Constitution": "doc.dogmaticConstitution",
  Instruction: "doc.instruction",
  "Vatican Document": "doc.vatican",
  "Vatican document": "doc.vatican",
  "USCCB Pastoral Letter": "doc.usccb",
  "Pastoral letter": "doc.pastoral",
  "Papal Bull": "doc.bull",
  "Code of Canon Law": "doc.canonLaw",
  Document: "doc.general",
  "Document of the Catholic Church": "doc.general",
  "Constitution of an Ecumenical Council": "doc.councilConstitution",
  "Decree of an Ecumenical Council": "doc.councilDecree",
  "Declaration of an Ecumenical Council": "doc.councilDeclaration",
  "Catechism of the Catholic Church": "doc.catechismOfTheChurch",
  "Ecumenical Council": "doc.ecumenicalCouncil",
  // A rite's kind and tradition.
  "Latin liturgical use": "riteKind.latinUse",
  "Church sui iuris": "riteKind.suiIuris",
  "Latin liturgical rite": "riteKind.latinRite",
  "Byzantine liturgical rite": "riteKind.byzantineRite",
  Latin: "riteFamily.latin",
  Byzantine: "site:rite.byzantine",
  "West Syriac (Antiochene)": "riteFamily.westSyriac",
  "East Syriac (Chaldean)": "riteFamily.eastSyriac",
  Alexandrian: "riteFamily.alexandrian",
  Armenian: "site:rite.armenian",
  // A prayer's kind.
  "Morning prayer": "prayerKind.morning",
  "Evening prayer": "prayerKind.evening",
  "Grace before/after meals": "prayerKind.meal",
  "Litany — invocations and responses": "site:search.type.litany",
  "Novena prayer": "site:prayers.category.novena",
  "Rosary prayer": "site:label.guide.rosary",
  "Marian prayer": "site:prayers.category.marian",
  "Prayer of intercession": "prayerKind.intercession",
  "Act of consecration": "site:label.guide.consecration",
  "Chaplet prayer": "site:label.guide.chaplet",
  Psalm: "prayerKind.psalm",
  Canticle: "prayerKind.canticle",
  "Hymn of the Church": "prayerKind.hymn",
  "Catholic prayer": "site:search.type.prayer",
  "A prayer of the Catholic Church": "site:search.type.prayer",
  "A Marian prayer of the Catholic Church": "site:prayers.category.marian",
  "A Eucharistic prayer of the Catholic Church": "site:prayers.category.eucharistic",
  "A prayer to a saint of the Church": "site:prayers.category.saintly",
  "A prayer of the sacred liturgy": "site:prayers.category.liturgical",
  "A litany of the Catholic Church": "site:search.type.litany",
  "Latin text": "prayer.latinText",
  // A Doctor's or a saint's state of life. In several languages the word is a man's or a
  // woman's, and the record does not say which: there the website has none, and none is shown.
  // ("Doctor of the Church" itself: doctorWords.)
  Bishop: "site:label.role.bishop",
  Priest: "site:label.role.priest",
  Deacon: "site:label.role.deacon",
  Religious: "site:label.role.religious",
  "Lay faithful": "site:label.role.lay",
  Blessed: "site:label.stage.blessed",
  Venerable: "site:label.stage.venerable",
  "Servant of God": "site:label.stage.servantOfGod",
  // When a novena is prayed.
  "Any time": "novena.anyTime",
  "Any time of need": "novena.anyNeed",
};

/**
 * What kind of saint someone was, where the word in most languages is a man's or a woman's and
 * the record does not say which: no word is better than a wrong one ("Virgen mártir" of a man).
 * The saint's page tells it in its own text.
 */
const KINDS_OF_SAINT: ReadonlySet<string> = new Set([
  "Apostle",
  "Evangelist",
  "Martyr",
  "Virgin",
  "Religious founder",
  "Missionary",
  "Confessor",
  "Saint",
  "A saint of the Catholic Church",
]);

/**
 * The women among the Doctors of the Church, by the name their saint's and their Doctor's page
 * have in common (saint-…, doctor-…), as the website lists them: every other Doctor is a man.
 */
const WOMEN_DOCTORS: ReadonlySet<string> = new Set([
  "teresa-of-avila",
  "catherine-of-siena",
  "therese-of-lisieux",
  "hildegard-of-bingen",
]);

/**
 * "Doctor of the Church", said of the saint whose page has this slug. Spanish, Portuguese and
 * German have one word for a man and another for a woman ("Doctora de la Iglesia"); where the
 * page is not known they say nothing, as the website does.
 */
export function doctorWords(t: Translate, slug?: string): string {
  const man = t("site:label.saint.doctorOrdained");
  const woman = t("site:label.saint.doctorWoman");
  if (man === woman) return t("site:search.type.doctor");
  if (!slug) return "";
  return WOMEN_DOCTORS.has(slug.replace(/^(?:doctor|saint)-/, "")) ? woman : man;
}

/** The languages whose word for a saint is a man's or a woman's ("Santo", "Santa"). */
const SAINT_BY_PERSON: ReadonlySet<string> = new Set([
  "es",
  "fr",
  "it",
  "de",
  "pt",
  "pl",
  "la",
  "tl",
]);

/**
 * What a saint's card or search result is called. The API does not say whether a saint is a man
 * or a woman, so where the word depends on it the card has the name of the saints' section
 * ("Santos"), which is true of both: "Santo" stood under "Santa Teresa".
 */
export function saintWords(t: Translate): string {
  return t(SAINT_BY_PERSON.has(t.locale) ? "site:nav.saintsTab" : "site:search.type.saint");
}

/** The kinds of Church document, the longest first ("Constitution of an Ecumenical Council"). */
const DOCUMENT_KINDS: readonly string[] = Object.keys(PHRASES)
  .filter((phrase) => PHRASES[phrase]!.startsWith("doc."))
  .sort((a, b) => b.length - a.length);

/**
 * The languages that count the centuries in plain figures ("13. Jahrhundert", "13세기"); the
 * others write "XIII", and French "XIIIe", the first "Ier".
 */
const PLAIN_CENTURIES: ReadonlySet<string> = new Set(["en", "de", "tl", "ko", "zh"]);

function centuryNumber(t: Translate, n: number): string {
  if (PLAIN_CENTURIES.has(t.locale)) return String(n);
  const roman = romanNumeral(n);
  return t.locale === "fr" ? `${roman}${n === 1 ? "er" : "e"}` : roman;
}

/**
 * A year as a record gives it: "1226", "c. 1224", "before 304", "4 BC", "4th century". Null for
 * anything else.
 */
function yearWords(t: Translate, text: string): string | null {
  const century = /^(\d{1,2})(?:st|nd|rd|th) century$/.exec(text);
  if (century) return t("date.century", { n: centuryNumber(t, Number(century[1])) });
  const m = /^(?:(before|after) |(c\.) ?)?(\d{1,4})( BC)?$/.exec(text);
  if (!m) return null;
  const year = m[4] ? t("date.beforeChrist", { year: m[3]! }) : m[3]!;
  if (m[1]) return t(m[1] === "before" ? "date.before" : "date.after", { year });
  return m[2] ? t("date.circa", { year }) : year;
}

/**
 * A date: "January 1" (its parts never parted by a line's end), "4 October 1226", "December
 * 1965". Null for anything else.
 */
function dayWords(t: Translate, text: string): string | null {
  const day = parseEnglishDate(text);
  if (day) {
    const said = formatDayOfYear(day, t.locale);
    return day.year === undefined ? said.replace(/ /g, NO_BREAK) : said;
  }
  const month = /^(\p{L}+) (\d{4})$/u.exec(text);
  const first = month ? parseEnglishDate(`${month[1]} 1`) : null;
  return month && first
    ? formatCivil(dateOf(Number(month[2]), first.month, 1), t.locale, {
        month: "long",
        year: "numeric",
      })
    : null;
}

/** "About 1 hour 30 minutes", "20 min", counted in the reader's plural. */
function durationWords(t: Translate, text: string): string | null {
  const minutes = /^(?:About )?(\d+) (?:minutes?|min)$/.exec(text);
  if (minutes) return counted(t, "about.minutes", Number(minutes[1]));
  const hours = /^About (\d+) hours?(?: (\d+) minutes?)?$/.exec(text);
  if (!hours) return null;
  return hours[2]
    ? t("about.hoursAndMinutes", { hours: hours[1]!, minutes: hours[2] })
    : counted(t, "about.hours", Number(hours[1]));
}

const A_DAY = "(\\d{1,2} \\p{L}+|\\p{L}+ \\d{1,2})";
/** "24 March, the eve of the solemnity": the day comes first. */
const DAY_THEN_ITS_FEAST = new RegExp(`^${A_DAY}, the eve of `, "u");
/** "The eve of his feast, 8 August": the day after the one that is meant. */
const THE_EVE_OF = new RegExp(`^The eve of .+?,? (?:of |on )?${A_DAY}$`, "u");
/** "The feast of Our Lady of Mount Carmel, 16 July", "Her feast on 15 October". */
const THE_DAY_ITSELF = new RegExp(
  `^(?:The (?:feast|memorial|solemnity) of|(?:His|Her|Their) (?:feast|memorial)) ?.*?,? ?(?:on )?${A_DAY}$`,
  "iu",
);

/**
 * The day a novena ends, which its record tells in a sentence ("The eve of his feast, 8
 * August" is 7 August). Null when the sentence names no day.
 */
function lastDayWords(t: Translate, text: string): string | null {
  if (/^Christmas Eve$/.test(text)) return dayWords(t, "24 December");
  if (/^Christmas Day\b/.test(text)) return dayWords(t, "25 December");
  const eve = THE_EVE_OF.exec(text);
  if (eve) {
    const feast = parseEnglishDate(eve[1]!);
    if (!feast) return null;
    // 1 March: the eve is 28 February (a plain year's, as a novena's days are counted).
    const [, m, d] = dateOf(2026, feast.month, feast.day - 1)
      .split("-")
      .map(Number);
    return formatDayOfYear({ month: m!, day: d! }, t.locale).replace(/ /g, NO_BREAK);
  }
  const named = DAY_THEN_ITS_FEAST.exec(text) ?? THE_DAY_ITSELF.exec(text);
  return named ? dayWords(t, named[1]!) : null;
}

/** Who a saint is the patron of, as the reader's language says it under a name. */
export function patronWords(t: Translate, patronages: string): string {
  // These four put the patronages inside a sentence of their own ("{patronages}의 수호성인"),
  // and the API sends them in English: they stand after the word, as a fact does.
  const label: Partial<Record<string, MessageKey>> = {
    tl: "site:saints.facts.patron",
    vi: "site:saints.facts.patron",
    ko: "site:saints.facts.patronOf",
    zh: "site:saints.facts.patron",
  };
  const key = label[t.locale];
  return key
    ? t("explore.fact", { label: t(key), value: patronages })
    : t("site:saints.card.patronOf", { patronages });
}

/** A saint's feast day, named: "Feast day: January 1", "Fête : 1 janvier", "축일: 1월 1일". */
export function feastWords(t: Translate, day: string): string {
  // English keeps the API's own date, its two parts held together as the others' are.
  const said =
    t.locale === "en"
      ? day.replace(/^(\p{L}+) (\d{1,2})$/u, `$1${NO_BREAK}$2`)
      : (dayWords(t, day) ?? day);
  return t("explore.fact", { label: t("site:saints.feastDay"), value: said });
}

/** A Church document by its kind, who issued it and when ("Encíclica · Leo XIII · 1891"). */
function documentWords(t: Translate, text: string): string | null {
  const m = /^(.+?)(?: \((\d{3,4})\))?$/.exec(text);
  if (!m) return null;
  const kind = DOCUMENT_KINDS.find((k) => m[1] === k || m[1]!.startsWith(`${k} of `));
  if (!kind) return null;
  const issuer = m[1]!.slice(kind.length + 4).replace(/^(?:the|Pope) /, "");
  return [t(PHRASES[kind]!), issuer, m[2]].filter(Boolean).join(" · ");
}

/** The phrases that hold a number, a date or a name of their own. */
function patternWords(t: Translate, text: string, slug?: string): string | null {
  const said = yearWords(t, text) ?? dayWords(t, text) ?? durationWords(t, text);
  if (said !== null) return said;

  // "1978 – 2005", "c. 99 – c. 107", "2025–present".
  const range = /^(.+?)( ?– ?)(.+)$/.exec(text);
  if (range) {
    const from = yearWords(t, range[1]!);
    if (from !== null && range[3] === "present") return t("date.since", { year: from });
    const to = yearWords(t, range[3]!);
    return from !== null && to !== null ? `${from}${range[2]}${to}` : null;
  }
  const since = /^Since (\d{3,4})$/.exec(text);
  if (since) return t("date.since", { year: since[1]! });

  const feast = /^Feast (.+)$/.exec(text);
  if (feast) return feastWords(t, feast[1]!);
  const patron = /^(?:.+?, )?(?:co-)?patron(?:ess)? of (.+)$/i.exec(text);
  if (patron) return patronWords(t, patron[1]!);

  const steps = /^(\d+) steps?$/.exec(text);
  if (steps) return counted(t, "guide.steps", Number(steps[1]));
  const translations = /^(\d+) translations$/.exec(text);
  if (translations) return t("prayer.translations", { count: translations[1]! });
  const defined = /^defined (\d+)$/.exec(text);
  if (defined) return t("dogma.defined", { year: defined[1]! });
  const promulgated = /^promulgated (\d+)$/.exec(text);
  if (promulgated) return promulgated[1]!;

  // A Doctor with a title of their own ("Doctor of the Church — Universal Doctor").
  const doctor = /^Doctor of the Church — (.+)$/.exec(text);
  if (doctor) {
    const label = doctorWords(t, slug);
    return label ? t("explore.fact", { label, value: doctor[1]! }) : doctor[1]!;
  }
  // When the Church declared one: "1931, by Pope Pius XI".
  const declared = /^(.+), by (?:Pope )?(?:Saint |Blessed )?(.+)$/.exec(text);
  const declaredOn = declared ? (yearWords(t, declared[1]!) ?? dayWords(t, declared[1]!)) : null;
  if (declared && declaredOn) return `${declaredOn} · ${declared[2]!}`;

  const ordinal = /^(\d+)(?:st|nd|rd|th) Pope$/.exec(text);
  if (ordinal) {
    const n = ordinal[1]!;
    return t("pope.ordinal", { n: t.locale === "fr" ? ordinalLabel(Number(n), "fr") : n });
  }
  const popeSince = /^Pope since (\d+)$/.exec(text);
  if (popeSince) {
    return `${t("site:search.type.pope")} · ${t("date.since", { year: popeSince[1]! })}`;
  }
  const reign = /^Pope from (\S+) to (\S+)$/.exec(text);
  if (reign) return t("site:label.saint.popeFromTo", { start: reign[1]!, end: reign[2]! });
  // Who issued a document: the label before it says what he did.
  const pope = /^Pope ((?:[A-Z][a-z]+ )+[IVXL]+)$/.exec(text);
  if (pope) return pope[1]!;

  const tradition = /^(.+) tradition$/.exec(text);
  const family = tradition ? PHRASES[tradition[1]!] : undefined;
  if (family) return t("explore.fact", { label: t("site:facts.tradition"), value: t(family) });

  return documentWords(t, text);
}

/**
 * One phrase of the website's in the reader's language: null when it is not one the website
 * writes by rule (a place, a patronage, a title, words already translated), and empty when the
 * reader's language has no word for it that is true of everyone (see PHRASES). `slug` is the
 * page the phrase is about, when it is known (doctorWords).
 */
export function phraseWords(t: Translate, english: string, slug?: string): string | null {
  const text = english.trim();
  if (t.locale === "en" || !text) return null;
  if (KINDS_OF_SAINT.has(text)) return "";
  if (text === "Doctor of the Church") return doctorWords(t, slug);
  const key = Object.prototype.hasOwnProperty.call(PHRASES, text) ? PHRASES[text] : undefined;
  return key ? t(key) : patternWords(t, text, slug);
}

/** "Nine-day novena", "30-day novena for healing". */
const NOVENA_HEAD = /^(?:Nine|\d+)-day novena(?: for .+)?$/;
/**
 * What the website's rules add in free English after a novena's or a practice's kind ("the nine
 * days before any feast of Our Lady", "The common practice of the whole Church tradition").
 * The page itself tells it, marked as English; a line in another language leaves it out.
 */
const FREE_ENGLISH =
  /^(?:begins|before|the|any|on|from|nine) | tradition$|^(?:.+, )?patron against /i;

/**
 * A part the website wrote with a long dash, in English or already translated ("Doctor of the
 * Church — Angelic Doctor", "Litany — invocations and responses"): a colon instead, as the
 * reader's language writes it.
 */
function withoutDash(t: Translate, part: string): string {
  const [label, value, ...more] = part.split(" — ");
  return label && value && !more.length ? t("explore.fact", { label, value }) : part;
}

/**
 * A line of the website's, part by part ("Marian dogma · defined 1854", "Dogma mariano ·
 * Definido en 1854"). A part that is no phrase of the website's (a place, words already in
 * the reader's language) stays as it came. `slug` is the page the line stands under.
 */
export function lineWords(t: Translate, line: string, slug?: string): string {
  if (!line.trim()) return line;
  if (t.locale === "en") {
    const parts = line.split(" · ");
    return parts.map((part) => withoutDash(t, part)).join(" · ");
  }
  return line
    .split(" · ")
    .map((raw) => {
      const part = raw.trim();
      if (NOVENA_HEAD.test(part)) return t("site:search.type.novena");
      // "begins 16 December, ending on Christmas Eve": the day it begins.
      const begins = new RegExp(`^begins ${A_DAY}(?:,.*)?$`, "u").exec(part);
      const first = begins ? dayWords(t, begins[1]!) : null;
      if (first) return t("novena.begins", { date: first });
      return phraseWords(t, part, slug) ?? (FREE_ENGLISH.test(part) ? "" : withoutDash(t, part));
    })
    .filter((part) => part.trim())
    .join(" · ");
}

/** A search result's kind ("Saint", "Church Document"); `slug` is the result's page. */
export function typeWords(t: Translate, label: string, slug?: string): string {
  if (t.locale === "en") return label;
  if (label === "Saint") return saintWords(t);
  return phraseWords(t, label, slug) || label;
}

const plain = (text: string) => text.replace(/\s+/gu, " ").trim().toLowerCase();

/**
 * Whether a line says itself what kind of page it stands under: one of its parts begins with the
 * kind, as whole words ("Saint, patron of converts", "Sacrament of Healing", "Bishop · Doctor of
 * the Church"). The kind is then not put before it as well. Both as the reader sees them.
 */
export function saysItsKind(line: string | null | undefined, kind: string): boolean {
  const named = plain(kind);
  if (!line || !named) return false;
  return line.split("·").some((part) => {
    const said = plain(part);
    return said.startsWith(named) && !/^[\p{L}\p{M}\p{N}'’-]/u.test(said.slice(named.length));
  });
}

/** A fact's value: "1 janvier", "Depuis 2025"; what stays in English is marked as English. */
export function factWords(t: Translate, fact: { value: string; valueLang?: string }): Said {
  const asSent: Said = fact.valueLang
    ? { text: fact.value, lang: fact.valueLang }
    : { text: fact.value };
  if (t.locale === "en" || (fact.valueLang && fact.valueLang !== "en")) return asSent;
  const said = lastDayWords(t, fact.value.trim()) ?? phraseWords(t, fact.value);
  return said ? { text: said } : asSent;
}

/** Each heading the website writes in English only, by the key the API gives its part. */
const HEADINGS: Readonly<Record<string, MessageKey>> = {
  history: "heading.history",
  background: "heading.background",
  theologicalOverview: "heading.teaching",
  institution: "heading.institution",
  matterAndForm: "heading.matterAndForm",
  minister: "heading.minister",
  recipient: "heading.recipient",
  effects: "heading.effects",
  preparation: "heading.preparation",
  origin: "heading.origin",
  theologicalSignificance: "heading.whyItMatters",
  iconographyNotes: "heading.iconography",
  messageHighlights: "heading.message",
  purpose: "heading.purpose",
  intentions: "heading.intentions",
  days: "heading.days",
  howToPractice: "heading.howTo",
  practiceInstructions: "heading.howTo",
  instructions: "heading.howTo",
  practiceText: "site:search.type.prayer",
  bodyExcerpt: "heading.excerpt",
  keyThemes: "heading.themes",
  associatedReadings: "heading.readings",
  "guide-what-you-need": "heading.need",
  "guide-when": "heading.when",
  "guide-steps": "heading.steps",
  "guide-tips": "heading.tips",
  "guide-mysteries": "rosary.mysteries",
  "guide-prayers": "heading.prayersOfGuide",
  related: "item.related",
  "pray-along": "prayAlong.heading",
};

/** The headings over a page's prayers, by their English. */
const PRAYER_HEADINGS: Readonly<Record<string, MessageKey>> = {
  Prayers: "item.prayers",
  "Prayers of this guide": "heading.prayersOfGuide",
  "Prayers of this novena": "heading.prayersOfNovena",
  "Prayers of this devotion": "heading.prayersOfDevotion",
};

/**
 * The heading of a page's part. `lang` is the language the API says it is in; a part the app
 * has no word for keeps the website's, marked as English.
 */
export function headingWords(
  t: Translate,
  part: { id: string; heading: string; lang?: string },
): Said {
  if (t.locale === "en" || (part.lang && part.lang !== "en")) {
    return part.lang ? { text: part.heading, lang: part.lang } : { text: part.heading };
  }
  const key = Object.prototype.hasOwnProperty.call(HEADINGS, part.id)
    ? HEADINGS[part.id]
    : undefined;
  return key ? { text: t(key) } : { text: part.heading, lang: "en" };
}

/** The heading over a page's prayers ("Prières de cette neuvaine"). */
export function prayersHeadingWords(t: Translate, heading: string | null | undefined): string {
  if (!heading?.trim()) return t("item.prayers");
  if (t.locale === "en") return heading;
  const key = PRAYER_HEADINGS[heading.trim()];
  return key ? t(key) : heading;
}

/** The name of a pair's part ("Matter", "Form"). */
export function pairLabelWords(t: Translate, label: string): string {
  if (t.locale === "en") return label;
  if (label === "Matter") return t("heading.matter");
  if (label === "Form") return t("heading.form");
  return label;
}

/** "Day 3" of a novena, as the website's own pages count it ("Tag 3", "3일째"). */
export function dayNumberWords(t: Translate, eyebrow: string | null | undefined): string | null {
  const day = /^Day (\d+)$/.exec(eyebrow?.trim() ?? "");
  return day && t.locale !== "en" ? t("site:novena.day.number", { n: day[1]! }) : (eyebrow ?? null);
}

/** Filters whose word the app already had from the website's dictionaries. */
const FILTERS: Readonly<Record<string, MessageKey>> = {
  "liturgy.seasons": "site:label.guide.seasons",
  "spiritual-life.pilgrimage": "site:label.guide.pilgrimage",
  "guides.confession": "site:label.guide.confession",
  "guides.liturgy": "site:label.guide.massAndLiturgy",
  "guides.sacraments": "site:label.guide.sacraments",
  "guides.seasons": "site:label.guide.seasons",
  "parishes.parish": "site:nav.parishes",
};

/** The API's own words for the filters of a section, as its catalog sends them in English. */
export function filterWords(t: Translate, section: SectionKey, key: string, label: string): string {
  if (t.locale === "en") return label;
  const id = `${section}.${key}`;
  const site = Object.prototype.hasOwnProperty.call(FILTERS, id) ? FILTERS[id] : undefined;
  if (site) return t(site);
  const own = `filter.${id}` as MessageKey;
  const said = t(own);
  return said === own ? label : said;
}

/** The days of the week by their English names, as the website sends them, Sunday first. */
export const ENGLISH_DAYS: readonly string[] = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Pure and tested: "Tuesday & Friday" → [2, 5]; null when anything else is in it. */
export function englishWeekdays(days: string): number[] | null {
  const names = days.split(/\s*(?:,|&|\band\b)\s*/).filter(Boolean);
  const found = names.map((name) => ENGLISH_DAYS.indexOf(name));
  return found.length && !found.includes(-1) ? [...new Set(found)].sort((a, b) => a - b) : null;
}

/** The Rosary's four sets and their days (John Paul II, Rosarium Virginis Mariae 38). */
const ROSARY_DAYS = {
  joyful: [1, 6],
  luminous: [4],
  sorrowful: [2, 5],
  glorious: [0, 3],
} as const;
type RosarySetKey = keyof typeof ROSARY_DAYS;
const isRosarySet = (key: string): key is RosarySetKey =>
  Object.prototype.hasOwnProperty.call(ROSARY_DAYS, key);

type RosarySetWords = { key: string; name: string; days: string };

/**
 * Pure and tested: the key of the set prayed on a day of the week (Sunday 0), by the days each
 * set carries (or the Church's own, where those are not said by name).
 */
export function rosarySetOn(
  weekday: number,
  sets: readonly Pick<RosarySetWords, "key" | "days">[],
): string | undefined {
  const daysOf = (set: Pick<RosarySetWords, "key" | "days">): readonly number[] =>
    englishWeekdays(set.days) ?? (isRosarySet(set.key) ? ROSARY_DAYS[set.key] : []);
  return sets.find((set) => daysOf(set).includes(weekday))?.key;
}

/** "Misterios dolorosos": a set by its key; a set the app does not know keeps its own name. */
export function rosarySetName(t: Translate, set: Pick<RosarySetWords, "key" | "name">): string {
  return isRosarySet(set.key) && t.locale !== "en" ? t(`rosary.set.${set.key}`) : set.name;
}

/**
 * When a set is prayed, as one whole sentence of the reader's language ("Los misterios
 * dolorosos se rezan los martes y los viernes."). Should the website ever name other days for
 * a set, they are said by name after it ("Misterios dolorosos: lunes, martes").
 */
export function rosaryDaysSentence(t: Translate, set: RosarySetWords): string {
  const days = englishWeekdays(set.days);
  if (isRosarySet(set.key) && days?.join() === ROSARY_DAYS[set.key].join()) {
    return t(`rosary.when.${set.key}`);
  }
  const named = days
    ?.map((day) => weekdayLabel(day, t.locale))
    .join(t.locale === "zh" ? "、" : ", ");
  return t("rosary.prayedOn", { name: rosarySetName(t, set), days: named ?? set.days });
}

/** The fruit of each mystery, by the website's words for it. */
const MYSTERY_FRUITS: Readonly<Record<string, MessageKey>> = {
  Humility: "mystery.fruit.humility",
  "Love of Neighbor": "mystery.fruit.neighbor",
  "Poverty of Spirit": "mystery.fruit.poverty",
  Obedience: "mystery.fruit.obedience",
  "Joy in Finding Jesus": "mystery.fruit.finding",
  "Sorrow for Sin": "mystery.fruit.sorrow",
  Purity: "mystery.fruit.purity",
  "Moral Courage": "mystery.fruit.courage",
  Patience: "mystery.fruit.patience",
  Perseverance: "mystery.fruit.perseverance",
  Faith: "mystery.fruit.faith",
  Hope: "mystery.fruit.hope",
  "Love of God": "mystery.fruit.god",
  "Devotion to Mary": "mystery.fruit.mary",
  "Eternal Happiness": "mystery.fruit.happiness",
  "Openness to the Holy Spirit": "mystery.fruit.spirit",
  "To Jesus through Mary": "mystery.fruit.through",
  "Repentance and Trust in God": "mystery.fruit.trust",
  "Desire for Holiness": "mystery.fruit.holiness",
  Adoration: "mystery.fruit.adoration",
};

type MysteryNumber = 1 | 2 | 3 | 4 | 5;
const isMystery = (n: number): n is MysteryNumber => Number.isInteger(n) && n >= 1 && n <= 5;

/**
 * A mystery of the Rosary: its name, where Scripture tells it, and its fruit. The website's
 * pray-along announces all twenty in the words of each language's own Church, but its guide
 * sends their English names only; these are the pray-along's, by the set and the mystery's
 * place in it. `lang` is the language the guide says its Rosary is in.
 */
export function mysteryWords(
  t: Translate,
  set: Pick<RosarySetWords, "key">,
  m: { number: number; name: string; scripture?: string; fruit?: string },
  lang = "en",
): { name: Said; scripture: Said | null; fruit: string | null } {
  const fruitLine = (fruit: string) => t("rosary.fruit", { fruit });
  if (lang !== "en" || t.locale === "en") {
    // English for an English reader, or a guide the server has translated.
    const sent = (text: string): Said => (lang === t.locale ? { text } : { text, lang });
    return {
      name: sent(m.name),
      scripture: m.scripture ? sent(m.scripture) : null,
      fruit: m.fruit ? fruitLine(m.fruit) : null,
    };
  }
  const key =
    isRosarySet(set.key) && isMystery(m.number)
      ? (`mystery.${set.key}.${m.number}` as const)
      : null;
  const fruitKey = m.fruit ? MYSTERY_FRUITS[m.fruit] : undefined;
  return {
    name: key ? { text: t(key) } : { text: m.name, lang },
    scripture: m.scripture ? referenceWords(t, m.scripture) : null,
    fruit: m.fruit ? fruitLine(fruitKey ? t(fruitKey) : m.fruit) : null,
  };
}

/** What an event of the Church's history is; a document's own kind comes with it. */
const HISTORY_KINDS: Readonly<Record<string, MessageKey>> = {
  event: "history.kind.event",
  council: "site:label.liturgy.council",
  martyrdom: "history.kind.martyrdom",
  saint: "site:nav.saints",
  pope: "history.kind.papacy",
  order: "history.kind.order",
  apparition: "site:search.type.apparition",
  mission: "history.kind.mission",
  schism: "history.kind.schism",
};

/** "20 mai 325", "Concile", "Pères et premiers conciles": an event's date, kind and era. */
export function historyWords(
  t: Translate,
  e: { dateLabel: string; kind?: string; kindLabel?: string; era?: string; eraLabel?: string },
): { date: string; kind: string | null; era: string | null } {
  if (t.locale === "en") {
    return { date: e.dateLabel, kind: e.kindLabel ?? null, era: e.eraLabel ?? null };
  }
  const kind = e.kind ? HISTORY_KINDS[e.kind] : undefined;
  const eraKey: MessageKey = `site:history.era.${e.era ?? ""}`;
  const era = t(eraKey);
  return {
    date: phraseWords(t, e.dateLabel) || e.dateLabel,
    kind: kind ? t(kind) : e.kindLabel ? phraseWords(t, e.kindLabel) || e.kindLabel : null,
    era: era === eraKey.slice(5) ? (e.eraLabel ?? null) : era,
  };
}

/** A link under an event: the website's own two are said, the others are names of pages. */
export function historyLinkWords(
  t: Translate,
  link: { label: string; url?: string; asDoctor?: boolean },
): Said {
  if (link.label === "Official text") return { text: t("history.officialText") };
  // A saint who is a Doctor too has two pages under one name: the second says which it is.
  if (link.asDoctor) {
    const said = t("site:history.doctorOfTheChurch", { name: link.label });
    const slug = /\/doctors\/([\w-]+)/.exec(link.url ?? "")?.[1];
    // The website's sentence has the word for a man; a woman's page has hers.
    const inThePagesWord = (man: string) => doctorWords(t, slug) || man;
    return { text: said.replace(t("site:label.saint.doctorOrdained"), inThePagesWord) };
  }
  return { text: link.label, lang: "en" };
}
