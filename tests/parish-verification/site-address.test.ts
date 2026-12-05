/**
 * The address-match rules (site-address.ts): which addresses can be matched, and when a
 * page shows the parish's address. Page snippets are from the live trial of 2026-12-05.
 */
import { describe, expect, it } from "vitest";

import {
  contactLinks,
  distinctiveNameWords,
  findAddressOnPage,
  foldWords,
  isDirectoryPage,
  needsBrowser,
  pageNamesParishLoosely,
  pageText,
  stripHeavyHtml,
  streetOnFile,
  townWords,
} from "@/lib/parish-verification/site-address";

describe("streetOnFile", () => {
  it("splits the house number from the street, number first or last", () => {
    expect(streetOnFile("59 Main Street")).toEqual({ number: ["59"], street: ["main"] });
    expect(streetOnFile("Stanisława Moniuszki 14")).toEqual({
      number: ["14"],
      street: ["stanislawa", "moniuszki"],
    });
    expect(streetOnFile("1 Ichostraße")).toEqual({ number: ["1"], street: ["icho"] });
    expect(streetOnFile("Marcinki 28a")).toEqual({ number: ["28a"], street: ["marcinki"] });
    expect(streetOnFile("13005 North 50th Street")).toEqual({
      number: ["13005"],
      street: ["50th"],
    });
    expect(streetOnFile("45-14 245th Street")?.number).toEqual(["45", "14"]);
    expect(streetOnFile("Dlhá 83/2")?.number).toEqual(["83", "2"]);
  });

  it("names no building without a house number, or for a box or a corner", () => {
    for (const none of [
      null,
      "",
      "Main Street",
      "829",
      "1922",
      "Calle 30",
      "PO Box 12",
      "P.O. Box 77, Smithville",
      "Main Street and 5th Avenue",
      "1st Street",
      "Пушкинская улица 25",
    ]) {
      expect(streetOnFile(none)).toBeNull();
    }
  });
});

describe("folding", () => {
  it("treats spellings, cases and compounds alike", () => {
    expect(foldWords("Sommerfelder Straße 20")).toEqual(["sommerfelder", "str", "20"]);
    expect(foldWords("Hauptstr. 12")).toEqual(["haupt", "str", "12"]);
    expect(foldWords("St. Mary's Road")).toEqual(["st", "marys", "road"]);
    expect(foldWords("First Street")).toEqual(["1st", "street"]);
    expect(foldWords("Łowicz")).toEqual(["lowicz"]);
    expect(townWords("gmina Morawica")).toEqual(["morawica"]);
  });
});

const place = (address: string, city: string | null, postalCode: string | null) => ({
  address,
  city,
  postalCode,
});

describe("findAddressOnPage", () => {
  it("finds a US address with its town or ZIP", () => {
    const page = "Saint Brigid Parish , 59 Main St. , Millbury, MA 01527 , Office hours";
    expect(findAddressOnPage(page, place("59 Main Street", "Millbury", "01527"))).toMatchObject({
      locality: "town",
      exactNumber: true,
    });
    expect(
      findAddressOnPage(
        "Location, 2559 S Federal Blvd Denver, CO 80219",
        place("2559 South Federal Boulevard", "Denver", "80219"),
      ),
    ).not.toBeNull();
  });

  it("finds a European address written street first, with or without its patron's first name", () => {
    const page = "Kontakt , ul. Moniuszki 14 , 58-506 Jelenia Góra , tel. 75 123";
    expect(
      findAddressOnPage(page, place("Stanisława Moniuszki 14", "Jelenia Góra", "58-506")),
    ).toMatchObject({ exactNumber: true });
    expect(
      findAddressOnPage(
        "Pfarrbüro Sommerfelder Str. 20 , 04425 Taucha",
        place("Sommerfelder Straße 20", "Taucha", "04425"),
      ),
    ).not.toBeNull();
    // OpenStreetMap's inverted line is still the same address.
    expect(
      findAddressOnPage("Ichostraße 1 , 81541 München", place("1 Ichostraße", "München", "81541")),
    ).not.toBeNull();
  });

  it("needs the postal code for a village whose street is its own name", () => {
    const ours = place("Marcinki 28a", "Marcinki", "63-507");
    expect(findAddressOnPage("Kaplica, Marcinki 28a , Kępno", ours)).toBeNull();
    expect(findAddressOnPage("Kaplica, Marcinki 28 a , 63-507 Kępno", ours)).toMatchObject({
      locality: "postal",
      exactNumber: true,
    });
  });

  it("accepts a lettered entrance on one side only, and says so", () => {
    expect(
      findAddressOnPage(
        "Bogenstraße 4A , 99089 Erfurt, Thüringen",
        place("Bogenstraße 4", "Erfurt", "99089"),
      ),
    ).toMatchObject({ exactNumber: false, number: "4a" });
    // A direction after the number is not a letter: "59 E 10th" is not "59" lettered.
    expect(
      findAddressOnPage(
        "5 E 10th St , New York, NY 10003",
        place("5 East 10th Street", "New York", "10003"),
      ),
    ).toMatchObject({ exactNumber: true });
  });

  it("finds our number inside a range written around it", () => {
    expect(
      findAddressOnPage(
        "Pfarrei Heilige Familie , Grüne Strasse 23-25 , 18273 Güstrow",
        place("Grüne Straße 25", "Güstrow", "18273"),
      ),
    ).not.toBeNull();
    expect(
      findAddressOnPage(
        "25-27 Main St, Millbury, MA 01527",
        place("25 Main Street", "Millbury", "01527"),
      ),
    ).not.toBeNull();
  });

  it("never reads a year as another house number", () => {
    expect(
      findAddressOnPage(
        "© Abbazia Nonantola 2026 , Piazza Abbazia , 41015 Nonantola",
        place("Piazza Abbazia 1", "Nonantola", "41015"),
        {
          anyNumber: true,
        },
      ),
    ).toBeNull();
  });

  it("refuses another house number, another street or another place", () => {
    const ours = place("8725 Preston Highway", "Louisville", "40219-4413");
    expect(
      findAddressOnPage("Saint Rita Parish , 8709 Preston Highway Louisville, KY 40219", ours),
    ).toBeNull();
    expect(
      findAddressOnPage(
        "1171 Livingston St. , Carlyle, IL 62231",
        place("1171 Jefferson Street", "Carlyle", "62231"),
      ),
    ).toBeNull();
    expect(
      findAddressOnPage(
        "59 Main St. , Worcester, MA 01608",
        place("59 Main Street", "Millbury", "01527"),
      ),
    ).toBeNull();
    expect(findAddressOnPage("Call 1590 Main", place("59 Main Street", "Main", null))).toBeNull();
  });

  it("reports the same street with another number only when asked (never to confirm)", () => {
    const ours = place("8725 Preston Highway", "Louisville", "40219");
    const page = "8709 Preston Highway Louisville, KY 40219";
    expect(findAddressOnPage(page, ours)).toBeNull();
    expect(findAddressOnPage(page, ours, { anyNumber: true })).toMatchObject({ number: "8709" });
  });

  it("reads superscript ordinals and structured data", () => {
    const html =
      '<p>1515 12<sup>th</sup> Ave S, Birmingham, AL 35205</p><script type="application/ld+json">{"streetAddress":"Bogenstra\\u00dfe 4","postalCode":"99089"}</script>';
    const text = pageText(html);
    expect(
      findAddressOnPage(text, place("1515 12th Avenue South", "Birmingham", "35205")),
    ).not.toBeNull();
    expect(text).toContain("Bogenstraße 4");
  });

  it("gives an excerpt of the page around the address", () => {
    const page =
      "Header , , , Menu , , , Our church , 713 Crawford Street, Vicksburg, MS 39180 , Mass";
    const found = findAddressOnPage(page, place("713 Crawford Street", "Vicksburg", "39180-3223"));
    expect(found?.excerpt).toContain("713 Crawford Street");
    expect(found?.excerpt).not.toMatch(/, ,/);
  });
});

describe("names and directories", () => {
  it("finds the parish by its distinctive words, not by Saint or Church", () => {
    expect(distinctiveNameWords("Kościół pw. Świętego Wojciecha")).toEqual(["wojciecha"]);
    expect(
      pageNamesParishLoosely(
        "Parafia św. Wojciecha w Jeleniej Górze",
        "Kościół pw. Świętego Wojciecha",
      ),
    ).toBe(true);
    expect(pageNamesParishLoosely("Saint Mary Church", "Saint Brigid Church")).toBe(false);
    expect(pageNamesParishLoosely("Welcome to our Catholic Church", "Catholic Church")).toBe(false);
  });

  it("tells a list of many places from a parish's own page", () => {
    const list = Array.from(
      { length: 12 },
      (_, i) => `ul. Kościelna ${i + 1} , 20-7${10 + i} Lublin`,
    ).join(" , ");
    expect(isDirectoryPage(list, "20-722")).toBe(true);
    // Years and other four-digit numbers are not postal codes.
    const parishPage =
      "Pfarre St. Paul , 1100 Wien , gegründet 1907 , renoviert 1958, 1964, 1987, 2001, 2010 Pfarrfest 2024 Advent 2025 Ostern 2026 , Telefon 01 6043 1234";
    expect(isDirectoryPage(parishPage, "1100")).toBe(false);
    const states = Array.from({ length: 10 }, (_, i) => `Main St, Town, AL 3520${i}`).join(" ; ");
    expect(isDirectoryPage(states, "35205")).toBe(true);
  });
});

describe("contactLinks", () => {
  const html = `
    <a href="/contact-us/">Contact Us</a>
    <a href="https://www.example-parish.org/about">About</a>
    <a href="/give">Give</a>
    <a href="/online-giving">Online Giving</a>
    <a href="https://pushpay.com/g/parish">Donate</a>
    <a href="https://other.org/contact">Contact</a>
    <a href="/bulletin.pdf">Contact (PDF)</a>
    <a href="/mass-times">Mass Times</a>
    <a href="mailto:office@example-parish.org">Email</a>`;

  it("follows the same site's contact and about pages, never giving flows or files", () => {
    const links = contactLinks(html, "https://example-parish.org/");
    expect(links).toEqual([
      "https://example-parish.org/contact-us/",
      "https://www.example-parish.org/about",
      "https://example-parish.org/mass-times",
    ]);
  });
});

describe("needsBrowser", () => {
  it("spots a page built in the browser", () => {
    const shell = '<html><body><div id="root"></div><script src="/app.js"></script></body></html>';
    expect(needsBrowser(shell, pageText(shell))).toBe(true);
    const plain = `<html><body><p>${"Welcome to Saint Anne parish. ".repeat(30)}</p><script></script></body></html>`;
    expect(needsBrowser(plain, pageText(plain))).toBe(false);
  });
});

describe("review fixes (2026-12-05)", () => {
  it("reads a range on file and matches any number inside it", () => {
    expect(streetOnFile("731-735 North State Street")).toMatchObject({ range: [731, 735] });
    expect(streetOnFile("45-14 245th Street", "Queens")?.range).toBeUndefined();
    const ours = place("731-735 North State Street", "Chicago", "60611");
    expect(
      findAddressOnPage("Holy Name Cathedral, 735 N. State Street, Chicago, IL 60611", ours),
    ).toMatchObject({
      exactNumber: false,
    });
    expect(findAddressOnPage("731-735 N State St, Chicago, IL 60611", ours)).toMatchObject({
      exactNumber: true,
    });
    // Inside the range is no "other number".
    expect(
      findAddressOnPage("735 N. State Street, Chicago, IL 60611", ours, { anyNumber: true }),
    ).toBeNull();
  });

  it("never reads a suite or a post-office box number as the house number", () => {
    expect(
      findAddressOnPage(
        "100 Main St Suite 5, Springfield IL 62701",
        place("5 Main Street", "Springfield", "62701"),
      ),
    ).toBeNull();
    expect(
      findAddressOnPage(
        "PO Box 59, Main Street, Springfield IL 62701",
        place("59 Main Street", "Springfield", "62701"),
      ),
    ).toBeNull();
  });

  it("takes the evidence from the spot that matched, not the first like number", () => {
    const page =
      "4. O Sacred Heart, whatever may be Your decision , , Visit us: 4 Sacred Heart St., San Antonio Village, 1203 Makati";
    const found = findAddressOnPage(page, place("4 Sacred Heart Street", "Makati", "1203"));
    expect(found?.excerpt).toContain("4 Sacred Heart St.");
    expect(found?.excerpt.startsWith("4. O Sacred Heart")).toBe(false);
  });

  it("strips styles, comments and scripts but keeps structured data, in one pass", () => {
    const html =
      '<style>a{}</style><!-- c --><script>var x;</script><script type="application/ld+json">{"a":1}</script><p>Text</p>';
    expect(stripHeavyHtml(html)).toBe(
      '<script type="application/ld+json">{"a":1}</script><p>Text</p>',
    );
    expect(stripHeavyHtml("<script>never closed")).toBe("");
  });
});
