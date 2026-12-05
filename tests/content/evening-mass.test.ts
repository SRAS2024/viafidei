/**
 * The evening Mass a date offers, for dates across 2026 to 2028. Every expected
 * answer here was reasoned out from the rules and checked against the printed USCCB
 * calendars, not read back from the code:
 *   - a Saturday evening is Sunday's, even when the Saturday is itself a solemnity
 *     or a feast (can. 1248 §1), and a solemnity on the Sunday replaces it;
 *   - any other evening anticipates only a holy day or a solemnity with its own
 *     Vigil readings, and only if that day outranks this one (UNLY 61);
 *   - Holy Saturday has nothing to choose between: the Easter Vigil is its Mass.
 *
 * Easter 2026-04-05, 2027-03-28, 2028-04-16. Advent 2026-11-29 (Year B), 2027-11-28
 * (Year C), 2028-12-03 (Year A).
 */

import { describe, expect, it } from "vitest";

import { resolveDayReadings } from "@/lib/content-shared/lectionary";
import {
  ascensionNote,
  easterSunday,
  eveningMass,
  eveningMassIsDefault,
  liturgicalColorLabel,
  liturgicalObligationLabel,
  liturgicalRankLabel,
  massHref,
  massOptions,
  movedSolemnity,
  parseCivilDate,
  resolveLiturgicalDay,
} from "@/lib/content-shared/liturgical-calendar";

const D = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** The Lectionary number the Vigil reads: its own formulary, or the next day's Mass. */
function vigilNumber(iso: string): string | null {
  const evening = eveningMass(D(iso));
  if (!evening) return null;
  return (
    resolveDayReadings(evening.next, evening.ownReadings ? { variant: "vigil" } : {})?.number ??
    null
  );
}

describe("a Saturday evening anticipates Sunday", () => {
  // [Saturday, the Sunday's celebration, title, label, Lectionary number]
  it.each([
    [
      "2026-11-07",
      "32nd Sunday in Ordinary Time",
      "Vigil of the 32nd Sunday in Ordinary Time",
      "Sunday Vigil (Saturday evening)",
      "154",
    ],
    [
      "2026-11-14",
      "33rd Sunday in Ordinary Time",
      "Vigil of the 33rd Sunday in Ordinary Time",
      "Sunday Vigil (Saturday evening)",
      "157",
    ],
    [
      "2026-11-21",
      "Our Lord Jesus Christ, King of the Universe",
      "Vigil of Our Lord Jesus Christ, King of the Universe",
      "Christ the King Vigil (Saturday evening)",
      "160",
    ],
    [
      "2026-11-28",
      "1st Sunday of Advent",
      "Vigil of the 1st Sunday of Advent",
      "Sunday Vigil (Saturday evening)",
      "2",
    ],
    [
      "2026-12-19",
      "4th Sunday of Advent",
      "Vigil of the 4th Sunday of Advent",
      "Sunday Vigil (Saturday evening)",
      "11",
    ],
    [
      "2027-01-02",
      "The Epiphany of the Lord",
      "Vigil of the Epiphany of the Lord",
      "Epiphany Vigil (Saturday evening)",
      "20",
    ],
    [
      "2027-01-09",
      "The Baptism of the Lord",
      "Vigil of the Baptism of the Lord",
      "Baptism of the Lord Vigil (Saturday evening)",
      "21",
    ],
    [
      "2027-02-13",
      "1st Sunday of Lent",
      "Vigil of the 1st Sunday of Lent",
      "Sunday Vigil (Saturday evening)",
      "23",
    ],
    [
      "2027-03-20",
      "Palm Sunday of the Passion of the Lord",
      "Vigil of Palm Sunday of the Passion of the Lord",
      "Palm Sunday Vigil (Saturday evening)",
      "38",
    ],
    [
      "2027-05-08",
      "The Ascension of the Lord",
      "Vigil of the Ascension of the Lord",
      "Ascension Vigil (Saturday evening)",
      "58",
    ],
    [
      "2027-05-22",
      "The Most Holy Trinity",
      "Vigil of the Most Holy Trinity",
      "Trinity Sunday Vigil (Saturday evening)",
      "165",
    ],
    [
      "2027-05-29",
      "The Most Holy Body and Blood of Christ",
      "Vigil of the Most Holy Body and Blood of Christ",
      "Corpus Christi Vigil (Saturday evening)",
      "168",
    ],
    [
      "2028-07-29",
      "17th Sunday in Ordinary Time",
      "Vigil of the 17th Sunday in Ordinary Time",
      "Sunday Vigil (Saturday evening)",
      "111",
    ],
    [
      "2028-12-02",
      "1st Sunday of Advent",
      "Vigil of the 1st Sunday of Advent",
      "Sunday Vigil (Saturday evening)",
      "1",
    ],
    [
      "2028-12-23",
      "4th Sunday of Advent",
      "Vigil of the 4th Sunday of Advent",
      "Sunday Vigil (Saturday evening)",
      "10",
    ],
  ])("%s → %s", (iso, celebration, title, label, number) => {
    const evening = eveningMass(D(iso));
    expect(evening?.next.celebration).toBe(celebration);
    expect(evening?.title).toBe(title);
    expect(evening?.label).toBe(label);
    expect(massOptions(D(iso))[0].label).toBe("Saturday Mass");
    expect(evening?.ownReadings).toBe(false);
    expect(vigilNumber(iso)).toBe(number);
  });

  it("reads the next day's cycle, which a Saturday before Advent does not share", () => {
    const saturday = resolveLiturgicalDay(D("2026-11-28"));
    expect(saturday.sundayCycle).toBe("A");
    expect(saturday.weekdayCycle).toBe("II");
    const vigil = eveningMass(D("2026-11-28"))?.next;
    expect(vigil?.sundayCycle).toBe("B");
    expect(vigil?.weekdayCycle).toBe("I");
  });

  it("carries the next day's colour: rose on the eve of Gaudete and Laetare", () => {
    expect(eveningMass(D("2026-12-12"))?.next.color).toBe("Rose");
    expect(eveningMass(D("2027-03-06"))?.next.color).toBe("Rose");
    expect(eveningMass(D("2027-03-13"))?.next.color).toBe("Violet");
  });
});

describe("a Saturday that is itself a solemnity or feast: the evening is still Sunday's", () => {
  it.each([
    // [Saturday, its own daytime celebration, the Sunday the evening anticipates, number]
    ["2026-08-15", "assumption", "20th Sunday in Ordinary Time", "118"],
    ["2026-12-12", "our-lady-of-guadalupe", "3rd Sunday of Advent", "8"],
    ["2026-12-26", "st-stephen", "The Holy Family of Jesus, Mary and Joseph", "17"],
    ["2027-12-25", "nativity", "The Holy Family of Jesus, Mary and Joseph", "17"],
    ["2028-01-01", "mary-mother-of-god", "The Epiphany of the Lord", "20"],
    ["2028-03-25", "annunciation", "4th Sunday of Lent", "33"],
    ["2028-06-24", "nativity-of-john-the-baptist", "12th Sunday in Ordinary Time", "96"],
  ])("%s (%s) → %s", (iso, ownKey, celebration, number) => {
    expect(resolveLiturgicalDay(D(iso)).lectionaryKey).toBe(ownKey);
    const evening = eveningMass(D(iso));
    expect(evening?.next.celebration).toBe(celebration);
    expect(vigilNumber(iso)).toBe(number);
  });

  it("keeps the day's Mass as the day's on an Easter octave Saturday", () => {
    expect(resolveLiturgicalDay(D("2027-04-03")).temporalKey).toBe("easter-octave-saturday");
    expect(eveningMass(D("2027-04-03"))?.title).toBe(
      "Vigil of the 2nd Sunday of Easter (Divine Mercy)",
    );
    expect(vigilNumber("2027-04-03")).toBe("44");
  });
});

describe("a solemnity or feast on the Sunday replaces it, and the evening reads its Mass", () => {
  it.each([
    [
      "2026-10-31",
      "All Saints",
      "Vigil of All Saints",
      "All Saints Vigil (Saturday evening)",
      "667",
    ],
    [
      "2028-08-05",
      "The Transfiguration of the Lord",
      "Vigil of the Transfiguration of the Lord",
      "Sunday Vigil (Saturday evening)",
      "614",
    ],
  ])("%s → %s", (iso, celebration, title, label, number) => {
    const evening = eveningMass(D(iso));
    expect(evening?.next.celebration).toBe(celebration);
    expect(evening?.title).toBe(title);
    expect(evening?.label).toBe(label);
    expect(evening?.ownReadings).toBe(false);
    expect(vigilNumber(iso)).toBe(number);
  });
});

describe("a Vigil with readings of its own in the Lectionary uses them", () => {
  it.each([
    ["2026-12-24", "Thursday Mass", "Christmas Vigil (Thursday evening)", "13", "Is 62:1-5"],
    ["2027-12-24", "Friday Mass", "Christmas Vigil (Friday evening)", "13", "Is 62:1-5"],
    // The 4th Sunday of Advent keeps the day; its evening is still Christmas.
    ["2028-12-24", "Sunday Mass", "Christmas Vigil (Sunday evening)", "13", "Is 62:1-5"],
    ["2026-05-23", "Saturday Mass", "Pentecost Vigil (Saturday evening)", "62", "Gn 11:1-9"],
    ["2027-05-15", "Saturday Mass", "Pentecost Vigil (Saturday evening)", "62", "Gn 11:1-9"],
    ["2028-06-03", "Saturday Mass", "Pentecost Vigil (Saturday evening)", "62", "Gn 11:1-9"],
    ["2026-08-14", "Friday Mass", "Assumption Vigil (Friday evening)", "621", "1 Chr 15:3-4"],
    ["2027-08-14", "Saturday Mass", "Assumption Vigil (Saturday evening)", "621", "1 Chr 15:3-4"],
    ["2028-08-14", "Monday Mass", "Assumption Vigil (Monday evening)", "621", "1 Chr 15:3-4"],
    [
      "2026-06-23",
      "Tuesday Mass",
      "Saint John the Baptist Vigil (Tuesday evening)",
      "586",
      "Jer 1:4-10",
    ],
    [
      "2027-06-23",
      "Wednesday Mass",
      "Saint John the Baptist Vigil (Wednesday evening)",
      "586",
      "Jer 1:4-10",
    ],
    // The 13th Sunday in Ordinary Time gives way: a solemnity outranks it.
    [
      "2026-06-28",
      "Sunday Mass",
      "Saints Peter and Paul Vigil (Sunday evening)",
      "590",
      "Acts 3:1-10",
    ],
    [
      "2027-06-28",
      "Monday Mass",
      "Saints Peter and Paul Vigil (Monday evening)",
      "590",
      "Acts 3:1-10",
    ],
  ])("%s", (iso, dayLabel, label, number, firstReading) => {
    const evening = eveningMass(D(iso));
    expect(massOptions(D(iso))[0].label).toBe(dayLabel);
    expect(evening?.label).toBe(label);
    expect(evening?.ownReadings).toBe(true);
    const readings = resolveDayReadings(evening!.next, { variant: "vigil" });
    expect(readings?.number).toBe(number);
    expect(readings?.sections[0].citation.startsWith(firstReading)).toBe(true);
  });

  it("titles those Vigils after the celebration", () => {
    expect(eveningMass(D("2026-12-24"))?.title).toBe("Vigil of the Nativity of the Lord");
    expect(eveningMass(D("2027-05-15"))?.title).toBe("Vigil of Pentecost Sunday");
    expect(eveningMass(D("2026-08-14"))?.title).toBe(
      "Vigil of the Assumption of the Blessed Virgin Mary",
    );
    expect(eveningMass(D("2026-06-28"))?.title).toBe("Vigil of Saints Peter and Paul, Apostles");
  });
});

describe("the evening before a holy day", () => {
  it.each([
    ["2026-12-07", "Immaculate Conception Vigil (Monday evening)", "689"],
    ["2027-12-07", "Immaculate Conception Vigil (Tuesday evening)", "689"],
    ["2028-12-07", "Immaculate Conception Vigil (Thursday evening)", "689"],
    ["2026-12-31", "Mary, Mother of God Vigil (Thursday evening)", "18"],
    ["2028-10-31", "All Saints Vigil (Tuesday evening)", "667"],
  ])("%s → %s", (iso, label, number) => {
    const evening = eveningMass(D(iso));
    expect(evening?.label).toBe(label);
    expect(evening?.ownReadings).toBe(false);
    expect(vigilNumber(iso)).toBe(number);
  });

  it("keeps a holy day's evening when the obligation is lifted, since it has not moved", () => {
    // Monday 1 Nov 2027 and Saturday 1 Jan 2028: no obligation, still the solemnity.
    expect(resolveLiturgicalDay(D("2027-11-01")).isHolyDayOfObligation).toBe(false);
    expect(eveningMass(D("2027-10-31"))?.label).toBe("All Saints Vigil (Sunday evening)");
    expect(resolveLiturgicalDay(D("2028-01-01")).isHolyDayOfObligation).toBe(false);
    expect(eveningMass(D("2027-12-31"))?.label).toBe("Mary, Mother of God Vigil (Friday evening)");
  });

  it("the Ascension on Thursday, where a province keeps it there", () => {
    const thursday = { calendar: "roman-us", ascensionOnThursday: true } as const;
    expect(eveningMass(D("2026-05-13"), thursday)?.label).toBe(
      "Ascension Vigil (Wednesday evening)",
    );
    expect(eveningMass(D("2026-05-13"))).toBeNull();
  });

  it("the general calendar's Epiphany on 6 January", () => {
    expect(eveningMass(D("2026-01-05"), { calendar: "roman-general" })?.label).toBe(
      "Epiphany Vigil (Monday evening)",
    );
  });
});

describe("no evening Mass to offer", () => {
  it.each([
    // Holy Saturday: the Easter Vigil is its one Mass.
    ["2026-04-04"],
    ["2027-03-27"],
    ["2028-04-15"],
    // The Triduum's other days lead to no anticipated Mass.
    ["2027-03-25"],
    ["2027-03-26"],
    // Ordinary weekdays.
    ["2026-11-06"],
    ["2026-11-09"],
    // Solemnities with neither an obligation nor Vigil readings: Saint Joseph, the
    // Annunciation, the Sacred Heart.
    ["2026-03-18"],
    ["2026-03-24"],
    ["2026-06-11"],
    // All Saints on a Sunday: the Monday after, All Souls, is no anticipated day.
    ["2026-11-01"],
    // Ash Wednesday's eve.
    ["2027-02-09"],
  ])("%s", (iso) => {
    expect(eveningMass(D(iso))).toBeNull();
  });

  it("a higher or equal rank keeps its own evening", () => {
    // Sunday 7 Dec 2025 and 2031: the 2nd Sunday of Advent outranks the Immaculate
    // Conception on the Monday, and in 2024 outranks its transfer to the Monday.
    expect(eveningMass(D("2025-12-07"))).toBeNull();
    expect(eveningMass(D("2031-12-07"))).toBeNull();
    expect(eveningMass(D("2024-12-08"))).toBeNull();
    // Friday 23 June 2028 is the Sacred Heart and the 24th John the Baptist. Equal
    // rank: the current day's Vespers prevail, so its evening stays the Sacred Heart.
    expect(resolveLiturgicalDay(D("2028-06-23")).lectionaryKey).toBe("sacred-heart");
    expect(eveningMass(D("2028-06-23"))).toBeNull();
  });
});

describe("the holy-day note the USCCB prints beside a rank", () => {
  const note = (iso: string) => liturgicalObligationLabel(resolveLiturgicalDay(D(iso)));

  it("names a holy day, and says so when a Saturday or Monday lifts the obligation", () => {
    expect(note("2026-12-08")).toBe("Holy day of obligation");
    expect(note("2026-12-25")).toBe("Holy day of obligation");
    // The three the Diocese of Honolulu does not keep as obligations say so.
    expect(note("2027-01-01")).toBe("Holy day of obligation (except in the Diocese of Honolulu)");
    expect(note("2028-11-01")).toBe("Holy day of obligation (except in the Diocese of Honolulu)");
    expect(note("2026-08-15")).toBe("Not a holy day of obligation this year");
    expect(note("2027-11-01")).toBe("Not a holy day of obligation this year");
    expect(note("2028-01-01")).toBe("Not a holy day of obligation this year");
    // A Sunday needs no note, and an ordinary solemnity has no obligation to lift.
    expect(note("2026-11-01")).toBeNull();
    expect(note("2027-03-19")).toBeNull();
    expect(note("2026-11-07")).toBeNull();
  });
});

describe("colours and ranks as the calendar prints them", () => {
  const color = (iso: string) => liturgicalColorLabel(resolveLiturgicalDay(D(iso)));
  const rank = (iso: string) => liturgicalRankLabel(resolveLiturgicalDay(D(iso)));

  it("offers rose on Gaudete and Laetare, with violet beside it", () => {
    expect(color("2026-12-13")).toBe("Rose or violet");
    expect(color("2027-12-12")).toBe("Rose or violet");
    expect(color("2028-12-17")).toBe("Rose or violet");
    expect(color("2026-03-15")).toBe("Rose or violet");
    expect(color("2027-03-07")).toBe("Rose or violet");
    expect(color("2028-03-26")).toBe("Rose or violet");
    // The Sundays beside them are violet alone.
    expect(color("2026-12-06")).toBe("Violet");
    expect(color("2027-03-14")).toBe("Violet");
  });

  it("offers All Souls' three colours and the Day of Prayer's two", () => {
    expect(color("2026-11-02")).toBe("Violet, white or black");
    expect(color("2027-01-22")).toBe("White or violet");
  });

  it("does not print a rank the calendar does not give", () => {
    expect(rank("2027-03-25")).toBe("Paschal Triduum");
    expect(rank("2027-03-26")).toBe("Paschal Triduum");
    expect(rank("2027-03-27")).toBe("Paschal Triduum");
    expect(rank("2027-01-22")).toBe("Day of prayer");
    expect(rank("2027-03-28")).toBe("Solemnity");
    expect(rank("2026-11-02")).toBe("Commemoration");
    expect(rank("2026-11-07")).toBe("Weekday");
    expect(rank("2026-11-08")).toBe("Sunday");
    expect(rank("2026-07-22")).toBe("Feast");
    expect(rank("2026-12-07")).toBe("Memorial");
  });
});

describe("the Ascension's two observances", () => {
  const THURSDAY = { ascensionOnThursday: true } as const;

  // Each year's dates and readings from the printed USCCB calendar's two columns.
  it.each([
    [
      "2026-05-14",
      "2026-05-17",
      "59",
      "Saint Matthias, Apostle",
      ["Acts 1:1-11", "Eph 1:17-23", "Mt 28:16-20"],
      ["Acts 1:12-14", "1 Pt 4:13-16", "Jn 17:1-11a"],
    ],
    [
      "2027-05-06",
      "2027-05-09",
      "60",
      "Thursday of the 6th Week of Easter",
      ["Acts 1:1-11", "Eph 1:17-23 or Eph 4:1-13 or Eph 4:1-7, 11-13", "Mk 16:15-20"],
      ["Acts 1:15-17, 20a, 20c-26", "1 Jn 4:11-16", "Jn 17:11b-19"],
    ],
    [
      "2028-05-25",
      "2028-05-28",
      "61",
      "Thursday of the 6th Week of Easter",
      ["Acts 1:1-11", "Eph 1:17-23 or Heb 9:24-28; 10:19-23", "Lk 24:46-53"],
      ["Acts 7:55-60", "Rv 22:12-14, 16-17, 20", "Jn 17:20-26"],
    ],
  ])(
    "%s and %s",
    (thursday, sunday, seventhNumber, thursdayElsewhere, ascension, seventhSunday) => {
      const printed = (day: ReturnType<typeof resolveLiturgicalDay>) =>
        resolveDayReadings(day)
          ?.sections.filter((s) => ["FIRST_READING", "SECOND_READING", "GOSPEL"].includes(s.kind))
          .map((s) => s.citation);

      expect(resolveLiturgicalDay(D(thursday)).celebration).toBe(thursdayElsewhere);
      const kept = resolveLiturgicalDay(D(thursday), THURSDAY);
      expect(kept.celebration).toBe("The Ascension of the Lord");
      expect(kept.isHolyDayOfObligation).toBe(true);
      expect(resolveDayReadings(kept)?.number).toBe("58");
      expect(printed(kept)).toEqual(ascension);

      const elsewhere = resolveLiturgicalDay(D(sunday));
      expect(elsewhere.celebration).toBe("The Ascension of the Lord");
      expect(printed(elsewhere)).toEqual(ascension);
      const seventh = resolveLiturgicalDay(D(sunday), THURSDAY);
      expect(seventh.celebration).toBe("7th Sunday of Easter");
      expect(resolveDayReadings(seventh)?.number).toBe(seventhNumber);
      expect(printed(seventh)).toEqual(seventhSunday);
    },
  );

  it("names the provinces the USCCB prints, and not Newark", () => {
    for (const iso of ["2027-05-05", "2027-05-06", "2027-05-08", "2027-05-09"]) {
      expect(ascensionNote(D(iso)), iso).toBe(
        "In the ecclesiastical provinces of Boston, Hartford, New York, Omaha and Philadelphia, the Ascension of the Lord is kept on Thursday, May 6, as a holy day of obligation. All other provinces of the United States keep it on Sunday, May 9.",
      );
    }
    expect(ascensionNote(D("2027-05-07"))).toBeNull();
    expect(ascensionNote(D("2027-05-10"))).toBeNull();
  });

  it("offers each Mass by its own address", () => {
    const addresses = (iso: string) => massOptions(D(iso)).map((o) => massHref(iso, o));
    expect(addresses("2027-05-05")).toEqual([
      "/liturgy/readings?date=2027-05-05",
      "/liturgy/readings?date=2027-05-05&mass=vigil&ascension=thursday",
    ]);
    expect(addresses("2027-05-06")).toEqual([
      "/liturgy/readings?date=2027-05-06",
      "/liturgy/readings?date=2027-05-06&ascension=thursday",
    ]);
    expect(addresses("2027-05-08")).toEqual([
      "/liturgy/readings?date=2027-05-08",
      "/liturgy/readings?date=2027-05-08&mass=vigil",
      "/liturgy/readings?date=2027-05-08&mass=vigil&ascension=thursday",
    ]);
    expect(addresses("2027-05-09")).toEqual([
      "/liturgy/readings?date=2027-05-09",
      "/liturgy/readings?date=2027-05-09&ascension=thursday",
    ]);
    expect(addresses("2027-05-07")).toEqual(["/liturgy/readings?date=2027-05-07"]);
  });

  it("changes nothing else in any year: only those two days differ", () => {
    for (let year = 2020; year <= 2050; year++) {
      const { month, day } = easterSunday(year);
      const easter = Date.UTC(year, month - 1, day);
      const differ: number[] = [];
      for (let t = Date.UTC(year, 0, 1); t <= Date.UTC(year, 11, 31); t += 86_400_000) {
        const date = new Date(t);
        const a = resolveLiturgicalDay(date);
        const b = resolveLiturgicalDay(date, THURSDAY);
        if (a.celebration !== b.celebration || a.lectionaryKey !== b.lectionaryKey) {
          differ.push((t - easter) / 86_400_000);
        }
        // Whichever the evening anticipates, it is offered among the date's Masses.
        const offered = massOptions(date).filter((o) => o.evening);
        for (const calendar of [undefined, THURSDAY]) {
          if (eveningMass(date, calendar)) {
            expect(offered.length, date.toISOString()).toBeGreaterThan(0);
          }
        }
      }
      expect(differ, String(year)).toEqual([39, 42]);
    }
  });
});

describe("the dates a visitor can ask for", () => {
  it("are real dates within the calendar's years", () => {
    expect(parseCivilDate("2026-11-07")?.toISOString()).toBe("2026-11-07T00:00:00.000Z");
    expect(parseCivilDate("1970-01-01")?.toISOString()).toBe("1970-01-01T00:00:00.000Z");
    expect(parseCivilDate("2099-12-31")?.toISOString()).toBe("2099-12-31T00:00:00.000Z");
    expect(parseCivilDate("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
  });

  it.each([
    ["no date", undefined],
    ["an empty field", ""],
    ["a year on its way", "0002-03-21"],
    ["another on its way", "0202-03-21"],
    ["before the calendar", "1969-12-31"],
    ["after it", "2100-01-01"],
    ["the very last day a Date can hold a Vigil past", "9999-12-31"],
    ["a day that does not exist", "2026-02-30"],
    ["a non-leap February", "2027-02-29"],
    ["a month that does not exist", "2026-13-40"],
    ["words", "garbage"],
    ["a repeated parameter", ["2026-11-07", "2026-11-08"]],
    ["a five-digit year", "20270-03-21"],
  ])("refuses %s", (_what, raw) => {
    expect(parseCivilDate(raw)).toBeNull();
  });
});

describe("the General Roman Calendar's weekday solemnities many countries keep on Sunday", () => {
  const G = { calendar: "roman-general" as const };

  it("never opens on their evening Mass by itself from noon, but still offers it", () => {
    // Epiphany 2027 (Wednesday), Ascension and Corpus Christi 2027, Saint Joseph 2026.
    for (const iso of ["2027-01-05", "2027-05-05", "2027-05-26", "2026-03-18"]) {
      expect(eveningMass(D(iso), G), iso).not.toBeNull();
      expect(eveningMassIsDefault(D(iso), G), iso).toBe(false);
    }
    // A Saturday's Sunday Mass, and the United States' own holy days, still open from noon.
    expect(eveningMassIsDefault(D("2027-01-09"), G)).toBe(true);
    expect(eveningMassIsDefault(D("2026-12-07"))).toBe(true);
    // The Epiphany on a Sunday (2030) is kept that day everywhere: its eve is Saturday's.
    expect(eveningMassIsDefault(D("2030-01-05"), G)).toBe(true);
  });

  it("names the Sunday they are kept on instead, and the day itself on that Sunday", () => {
    expect(movedSolemnity(D("2027-01-06"))).toEqual({
      feast: "epiphany",
      today: false,
      other: D("2027-01-03"),
    });
    expect(movedSolemnity(D("2027-01-03"))).toMatchObject({ feast: "epiphany", today: true });
    expect(movedSolemnity(D("2027-05-06"))).toEqual({
      feast: "ascension",
      today: false,
      other: D("2027-05-09"),
    });
    expect(movedSolemnity(D("2027-05-30"))).toMatchObject({ feast: "corpus-christi", today: true });
    expect(movedSolemnity(D("2026-06-04"))).toMatchObject({ other: D("2026-06-07") });
    expect(movedSolemnity(D("2030-01-06"))).toBeNull();
    expect(movedSolemnity(D("2027-05-07"))).toBeNull();
  });
});
