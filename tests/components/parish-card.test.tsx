/**
 * @vitest-environment jsdom
 */
/**
 * The church card (PARISH-CARD) — parish, cathedral, basilica, shrine, chapel,
 * oratory.
 *
 * The owner asked for three things and nothing else: the name, what the church
 * is (a basilica always minor or major), and its address. The September card
 * carried a "Diocese" line (really the town) and the website; both are gone.
 * It is a RENDERING change, so every published parish changes at once with no
 * worker pass over the rows, and every address part is optional: only about a
 * third of published parishes have a street, and none has a postal code until
 * the address backfill writes one. Every parish has coordinates, so directions
 * are offered from them when there is no street.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { ParishCard } from "@/components/ui/ParishCard";
import {
  accentBlindPattern,
  parishDisplayName,
  parishAddressLines,
  parishDesignationLabel,
  parishStreetAddress,
  parishTextLanguage,
} from "@/lib/content-shared/parish";

/** The address block's lines, in order. */
const addressLines = () =>
  Array.from(document.querySelectorAll("address span")).map((el) => el.textContent);

describe("ParishCard", () => {
  it("shows the name, then what the church is, then its address — in that order", () => {
    render(
      <ParishCard
        variant="detail"
        name="Basilica di Santo Stefano Rotondo"
        designation="minor-basilica"
        address="7 Via Santo Stefano Rotondo"
        postalCode="00184"
        city="Roma"
        state="Lazio"
        country="Italy"
        countryCode="IT"
      />,
    );
    const order = Array.from(document.querySelectorAll("h1, p, address")).map(
      (el) => el.textContent ?? "",
    );
    expect(order).toEqual([
      "Basilica di Santo Stefano Rotondo",
      "Minor Basilica",
      "7 Via Santo Stefano Rotondo00184 Roma, LazioItaly",
    ]);
    expect(addressLines()).toEqual(["7 Via Santo Stefano Rotondo", "00184 Roma, Lazio", "Italy"]);
    expect(screen.getByRole("button", { name: /get directions/i })).toBeInTheDocument();
  });

  it("says minor or major for every basilica, and names chapels and oratories", () => {
    for (const [stored, label] of [
      ["parish", "Parish"],
      ["cathedral", "Cathedral"],
      ["shrine", "Shrine"],
      ["chapel", "Chapel"],
      ["oratory", "Oratory"],
      ["minor-basilica", "Minor Basilica"],
      ["major-basilica", "Major Basilica"],
    ]) {
      const { unmount } = render(<ParishCard name="X" designation={stored} />);
      expect(screen.getByText(label!)).toBeInTheDocument();
      unmount();
    }
  });

  it("says everything but the church's own name in the reader's language", async () => {
    const { createTranslator } = await import("@/lib/i18n/translator");
    const { parishCardLabels } = await import("@/app/parishes/locator-labels");
    for (const [locale, kind, country, credit] of [
      ["de", "Basilica minor", "Italien", "Kartendaten © OpenStreetMap-Mitwirkende"],
      ["ko", "준대성전", "이탈리아", "지도 데이터 © OpenStreetMap 기여자"],
    ] as const) {
      const { container, unmount } = render(
        <ParishCard
          variant="detail"
          name="Santo Stefano Rotondo"
          designation="minor-basilica"
          address="7 Via Santo Stefano Rotondo"
          postalCode="00184"
          city="Roma"
          countryCode="IT"
          country={country}
          openStreetMapCredit
          locale={locale}
          mapsLabels={parishCardLabels(createTranslator(locale))}
        />,
      );
      expect(screen.getByText(kind), locale).toBeInTheDocument();
      expect(screen.getByRole("link", { name: credit })).toHaveAttribute(
        "href",
        "https://www.openstreetmap.org/copyright",
      );
      expect(container.textContent).not.toMatch(
        /Basilica,|Minor|Get directions|Open in|contributors|Italy/,
      );
      const button = screen.getByRole("button");
      expect(button.getAttribute("aria-label") ?? button.textContent, locale).toContain(
        "Santo Stefano Rotondo",
      );
      unmount();
    }
  });

  it("writes a US address the American way", () => {
    render(
      <ParishCard
        name="Saint Symphorosa"
        designation="parish"
        address="6135 South Austin Avenue"
        postalCode="60638"
        city="Chicago"
        state="IL"
        country="United States"
      />,
    );
    expect(addressLines()).toEqual([
      "6135 South Austin Avenue",
      "Chicago, IL 60638",
      "United States",
    ]);
  });

  it("shows no website, no Diocese label and none of the other stored fields", () => {
    render(
      <ParishCard
        variant="detail"
        name="St Mary"
        designation="parish"
        address="1 Main St"
        city="Austin"
        state="Texas"
        country="United States"
      />,
    );
    expect(screen.queryByText("Diocese")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    for (const gone of [/phone/i, /mass times/i, /confession/i, /background/i, /summary/i]) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    }
  });

  it("degrades gracefully: no postal code, no street, no designation, no address at all", () => {
    const { unmount } = render(<ParishCard name="St Anne" city="Denver" state="Colorado" />);
    expect(addressLines()).toEqual(["Denver, Colorado"]);
    // A town alone is no destination: no street and no coordinates, no directions; a
    // Maps search for the name and town instead (owner item 10).
    expect(screen.queryByRole("button", { name: /get directions/i })).not.toBeInTheDocument();
    const open = vi.fn();
    vi.stubGlobal("open", open);
    screen.getByRole("button", { name: "Look it up in Maps: St Anne" }).click();
    expect(String(open.mock.calls[0]![0])).toContain(
      `query=${encodeURIComponent("St Anne, Denver, Colorado")}`,
    );
    vi.unstubAllGlobals();
    unmount();

    render(<ParishCard name="St Jude" designation="oratory-of-unknown-kind" />);
    expect(document.querySelector("address")).toBeNull();
    expect(document.querySelectorAll("p")).toHaveLength(0);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers directions from the coordinates when there is no street", () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);

    // The common case: a town and coordinates, no street.
    const { unmount } = render(
      <ParishCard name="Chiesa" city="Roma" country="Italy" latitude={41.89} longitude={12.48} />,
    );
    expect(addressLines()).toEqual(["Roma", "Italy"]);
    screen.getByRole("button", { name: /get directions/i }).click();
    expect(String(open.mock.calls[0]![0])).toContain(encodeURIComponent("41.89,12.48"));
    unmount();

    // Nothing but coordinates: no address block, and the church can still be reached.
    render(<ParishCard name="Kapelle" designation="chapel" latitude={46.7} longitude={9.1} />);
    expect(document.querySelector("address")).toBeNull();
    screen.getByRole("button", { name: /get directions/i }).click();
    expect(String(open.mock.calls[1]![0])).toContain(encodeURIComponent("46.7,9.1"));
    vi.unstubAllGlobals();
  });

  it("sends Maps the coordinates when the record has them, and the full address otherwise", () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);

    const { unmount } = render(
      <ParishCard
        name="St Mary"
        address="1 Main St"
        city="Austin"
        state="Texas"
        country="United States"
        latitude={30.27}
        longitude={-97.74}
      />,
    );
    screen.getByRole("button", { name: /get directions/i }).click();
    expect(String(open.mock.calls[0]![0])).toContain(encodeURIComponent("30.27,-97.74"));
    unmount();

    render(
      <ParishCard
        name="St Mary"
        address="1 Main St"
        postalCode="78701"
        city="Austin"
        state="Texas"
        countryCode="US"
      />,
    );
    screen.getByRole("button", { name: /get directions/i }).click();
    expect(String(open.mock.calls[1]![0])).toContain(
      encodeURIComponent("1 Main St, Austin, Texas 78701"),
    );
    vi.unstubAllGlobals();
  });

  it("renders the distance slot under the name and designation on a list card", () => {
    render(
      <ParishCard
        name="St Anne"
        href="/parishes/st-anne"
        designation="parish"
        city="Denver"
        state="Colorado"
        distanceSlot={<span>0.4 mi</span>}
      />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: "St Anne" });
    expect(within(heading).getByRole("link")).toHaveAttribute("href", "/parishes/st-anne");
    const texts = Array.from(document.querySelectorAll("h2, p, span")).map((e) => e.textContent);
    expect(texts.indexOf("Parish")).toBeLessThan(texts.indexOf("0.4 mi"));
    expect(texts.indexOf("0.4 mi")).toBeLessThan(texts.indexOf("Denver, Colorado"));
  });

  it("has no distance line at all when no slot is passed", () => {
    render(<ParishCard name="St Anne" href="/parishes/st-anne" />);
    expect(screen.queryByText(/ mi$/)).not.toBeInTheDocument();
  });
});

describe("the directory card", () => {
  const seoul = {
    name: "Myeongdong Daeseongdang (명동대성당)",
    href: "/parishes/myeongdong",
    designation: "cathedral",
    address: "명동길 74",
    postalCode: "04537",
    city: "서울특별시",
    country: "South Korea",
    countryCode: "KR",
    latitude: 37.5633,
    longitude: 126.9873,
  };

  it("is the shared card: a stretched title link, then meta lines, then the address", () => {
    render(<ParishCard {...seoul} distanceSlot="0.4 mi away" />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("vf-entry");
    const link = within(card).getByRole("link");
    expect(link).toHaveClass("vf-entry-link");
    expect(link).toHaveAttribute("href", "/parishes/myeongdong");
    const meta = Array.from(card.querySelectorAll(".vf-entry-meta")).map((el) => el.textContent);
    expect(meta).toEqual(["Cathedral", "0.4 mi away"]);
  });

  it("puts Get directions beneath the address, inside the card and above the card's link", () => {
    render(<ParishCard {...seoul} />);
    const card = screen.getByRole("article");
    const button = within(card).getByRole("button", { name: /get directions/i });
    const address = card.querySelector("address") as HTMLElement;
    // A sibling row of the address, not a column beside it.
    expect(address.parentElement).toBe(card);
    expect(button.closest(".vf-entry-action")?.parentElement).toBe(card);
    expect(address.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button).toHaveClass("vf-btn", "vf-btn-sm", "vf-btn-ghost", "vf-entry-control");
    // A button in a link is invalid HTML and swallows the tap.
    expect(button.closest("a")).toBeNull();
  });

  it("names the church in each button, so a list of buttons can tell them apart", () => {
    render(<ParishCard {...seoul} />);
    expect(
      screen.getByRole("button", {
        name: "Get directions to Myeongdong Daeseongdang (명동대성당)",
      }),
    ).toBeInTheDocument();
    // What a sighted reader sees stays the short label.
    expect(screen.getByRole("button")).toHaveTextContent(/^Get directions$/);
  });

  it("has no directions row for a town with no coordinates, and no address row without parts", () => {
    const { unmount } = render(<ParishCard name="St Anne" city="Denver" />);
    expect(screen.queryByRole("button", { name: /get directions/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Look it up in Maps: St Anne" })).toBeInTheDocument();
    unmount();
    render(<ParishCard name="Kapelle" latitude={46.7} longitude={9.1} />);
    expect(document.querySelector("address")).toBeNull();
    expect(document.querySelector(".vf-entry-action")).not.toBeNull();
  });

  it("marks each line with its own language and direction for a screen reader", () => {
    render(<ParishCard {...seoul} />);
    const lines = Array.from(document.querySelectorAll("address span"));
    expect(lines.map((el) => el.getAttribute("lang"))).toEqual(["ko", "ko", null]);
    expect(lines.every((el) => el.getAttribute("dir") === "auto")).toBe(true);
    // The transliteration is read in the page's voice, the original in its own.
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("Myeongdong Daeseongdang (명동대성당)");
    expect(heading.querySelector('[lang="ko"]')).toHaveTextContent(/^명동대성당$/);
  });

  it("marks a name wholly in another script as that language", () => {
    render(<ParishCard name="東京カテドラル聖マリア大聖堂" href="/p" countryCode="JP" />);
    const name = screen.getByText("東京カテドラル聖マリア大聖堂");
    expect(name).toHaveAttribute("lang", "ja");
  });
});

describe("the parish page", () => {
  it("is a reading page: title, designation, address, then its controls together", () => {
    render(
      <ParishCard
        variant="detail"
        name="Basilica of St. Mary"
        designation="minor-basilica"
        address="1600 Hennepin Avenue"
        city="Minneapolis"
        state="MN"
        postalCode="55403"
        countryCode="US"
        latitude={44.97}
        longitude={-93.29}
        action={<button type="button">Share</button>}
      />,
    );
    const page = screen.getByRole("article");
    expect(page).toHaveClass("vf-detail");
    const header = page.querySelector(".vf-detail-header") as HTMLElement;
    expect(within(header).getByRole("heading", { level: 1 })).toHaveClass("vf-detail-title");
    expect(within(header).getByText("Minor Basilica")).toHaveClass("vf-detail-subtitle");
    const actions = header.querySelector(".vf-detail-actions") as HTMLElement;
    expect(
      within(actions)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Get directions", "Share"]);
    const address = header.querySelector("address") as HTMLElement;
    expect(
      address.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("has no controls row when there is nothing to put in it", () => {
    render(<ParishCard variant="detail" name="St Anne" />);
    expect(document.querySelector(".vf-detail-actions")).toBeNull();
  });
});

describe("accentBlindPattern", () => {
  /** What Postgres's ~* does with these patterns, with its word edges in JavaScript's terms. */
  const finds = (typed: string, stored: string) =>
    new RegExp(
      accentBlindPattern(typed)
        .replaceAll("\\m", "(?<![\\p{L}\\p{N}])")
        .replaceAll("\\M", "(?![\\p{L}\\p{N}])"),
      "iu",
    ).test(stored);

  it("finds a name with or without its accents, typed either way", () => {
    expect(finds("Krakow", "Kraków")).toBe(true);
    expect(finds("Kraków", "Krakow")).toBe(true);
    expect(finds("Sao", "São Paulo")).toBe(true);
    expect(finds("sao", "SÃO PAULO")).toBe(true);
    expect(finds("Dusseldorf", "Düsseldorf")).toBe(true);
    expect(finds("Lodz", "Łódź")).toBe(true);
    expect(finds("Łódź", "Lodz")).toBe(true);
    expect(finds("Malmo", "Malmö")).toBe(true);
    expect(finds("Nestor", "Néstor")).toBe(true);
    expect(finds("Istanbul", "İstanbul")).toBe(true);
  });

  it("finds Vietnamese, typed plain or with its tones", () => {
    for (const [typed, stored] of [
      ["Ha", "Hà Nội"],
      ["Noi", "Hà Nội"],
      ["Giao", "Giáo xứ"],
      ["xu", "Giáo xứ"],
      ["Duc", "Đức Bà"],
      ["Nhue", "Cổ Nhuế"],
      ["Son", "Vinh Sơn"],
      ["Quang", "Quảng Trị"],
      ["Tri", "Quảng Trị"],
      ["Sai", "Sài Gòn"],
      ["Gon", "Sài Gòn"],
    ]) {
      expect(finds(typed!, stored!), `${typed} in ${stored}`).toBe(true);
    }
    for (const word of ["Hà", "Nội", "Giáo", "xứ", "thờ", "Nhà", "Đức", "Nhuế", "Sơn", "Trị"]) {
      expect(finds(word, `Nhà thờ ${word} Việt Nam`), word).toBe(true);
    }
  });

  it("a word typed with its accents finds itself, in the letters of any language", () => {
    for (const word of [
      "Ọ̀ṣọ́",
      "Ẹ̀kọ́",
      "Ńdị́",
      "Nǐ",
      "ṭīkā",
      "ḍāka",
      "ṇa",
      "Xīnjiāng",
      "Ðakar",
      "Þingvellir",
      "ħamrun",
      "Ɓauchi",
      "ɗan",
      "Kɔfɔ",
      "ĐỨC",
    ]) {
      expect(finds(word, `Giáo xứ ${word}`), word).toBe(true);
    }
  });

  it("reaches every accented Latin letter from its plain form, and from itself", () => {
    const blocks = [
      [0xc0, 0x24f],
      [0x1e00, 0x1eff],
    ] as const;
    for (const [first, last] of blocks) {
      for (let code = first; code <= last; code++) {
        const letter = String.fromCodePoint(code);
        const base = letter.normalize("NFD")[0]!;
        if (!/\p{L}/u.test(letter) || !/[a-z]/i.test(base) || letter === base) continue;
        expect(finds(`${base}x`, `${letter}x`), `${base} finds ${letter}`).toBe(true);
        expect(finds(`${letter}x`, `${letter}x`), `${letter} finds itself`).toBe(true);
        expect(finds(`${letter}x`, `a ${base}x b`), `${letter} finds plain ${base}`).toBe(true);
      }
    }
  });

  it("means the accents a reader typed: the plain word counts only whole", () => {
    expect(finds("thờ", "Nha tho An Chau")).toBe(true);
    expect(finds("thờ", "Assumption Roman Catholic Church")).toBe(false);
    expect(finds("thờ", "Saint Thomas")).toBe(false);
    expect(finds("Nhà", "Saint Patrick's, Manhattan")).toBe(false);
    expect(finds("Đức", "Kościół Świętego Ducha")).toBe(false);
    expect(finds("Kraków", "ulica Krakowska")).toBe(false);
    // Another tone is another word.
    expect(finds("thờ", "Đền thọ")).toBe(false);
    // Typed plain, the search still reads as it always has.
    expect(finds("tho", "Assumption Roman Catholic Church")).toBe(true);
    expect(finds("Duc", "Kościół Świętego Ducha")).toBe(true);
  });

  it("finds a record that stores its accents as separate marks", () => {
    expect(finds("Noi", "Hà No\u0323\u0302i")).toBe(true);
    expect(finds("Nội", "Hà No\u0323\u0302i")).toBe(true);
    expect(finds("Ha", "Ha\u0300 Nội")).toBe(true);
    expect(finds("Eko", "E\u0323\u0301ko\u0323\u0301")).toBe(true);
  });

  it("reads the letters a reader spells out for one", () => {
    expect(finds("Strasse", "Hauptstraße")).toBe(true);
    expect(finds("Straße", "Hauptstrasse")).toBe(true);
    expect(finds("Koeln", "Köln")).toBe(true);
    expect(finds("Köln", "Koeln")).toBe(true);
    expect(finds("Muenchen", "München")).toBe(true);
    expect(finds("München", "Muenchen")).toBe(true);
    expect(finds("Soeur", "Sœur")).toBe(true);
    expect(finds("Thorlak", "Þorlákur")).toBe(true);
    // Plain letters with no one letter of their own read as themselves.
    expect(finds("Nguyen", "Nguyễn")).toBe(true);
  });

  it("still tells different words apart", () => {
    expect(finds("Krakow", "Kraljevo")).toBe(false);
    expect(finds("Paris", "Porto")).toBe(false);
  });

  it("matches another script as typed, in either case, and digits as they are", () => {
    expect(accentBlindPattern("대성당")).toBe("대성당");
    expect(accentBlindPattern("60614")).toBe("60614");
    expect(accentBlindPattern("Мо")).toBe("[мМ][оО]");
    expect(finds("대성당", "서울 대성당")).toBe(true);
    expect(finds("москва", "МОСКВА")).toBe(true);
    expect(finds("Москва", "москва")).toBe(true);
    // A vowel sign belongs to its word, in Hindi or Thai.
    expect(finds("कैथेड्रल", "कैथेड्रल चर्च")).toBe(true);
  });

  it("reads no further than a word can be told apart, so a pasted run of letters costs little", () => {
    expect(accentBlindPattern("ö".repeat(100))).toBe(accentBlindPattern("ö".repeat(40)));
    expect(accentBlindPattern("ö".repeat(100)).length).toBeLessThan(15_000);
    expect(finds(`${"a".repeat(40)}zzz`, "a".repeat(40))).toBe(true);
  });

  it("holds only letters, classes and the groups it adds: nothing a reader typed is syntax", () => {
    for (const word of ["Strasse", "thờ", "Ẹ̀kọ́"]) {
      const syntax = accentBlindPattern(word)
        .replaceAll("\\m", "")
        .replaceAll("\\M", "")
        .replace(/[\p{L}\p{M}]/gu, "");
      expect(syntax).toMatch(/^[[\]()?:|*-]+$/);
    }
  });
});

describe("a church with two names", () => {
  it("marks the original's language when it holds a second name of its own", () => {
    render(<ParishCard name="Samgu (Dae Seongdang) (삼구 (대성당))" countryCode="KR" />);
    const original = screen.getByText("삼구 (대성당)");
    expect(original).toHaveAttribute("lang", "ko");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Samgu (Dae Seongdang) (삼구 (대성당))",
    );
  });
});

describe("parishDisplayName", () => {
  it("sets a second name beside the first, not after a raw semicolon", () => {
    expect(
      parishDisplayName("Saint Rose of Lima Catholic Church;Iglesia Católica Santa Rosa de Lima"),
    ).toBe("Saint Rose of Lima Catholic Church (Iglesia Católica Santa Rosa de Lima)");
    expect(parishDisplayName("Đền Thánh Đức Mẹ La-Vang; Our Lady of Lavang Catholic Church")).toBe(
      "Đền Thánh Đức Mẹ La-Vang (Our Lady of Lavang Catholic Church)",
    );
  });

  it("says a name once, and leaves a plain one alone", () => {
    expect(parishDisplayName("St. Anne;St. Anne")).toBe("St. Anne");
    expect(parishDisplayName("St. Anne")).toBe("St. Anne");
    expect(parishDisplayName(" St. Anne ; ")).toBe("St. Anne");
  });

  it("does not mistake the semicolon that ends an HTML entity", () => {
    expect(parishDisplayName("St. Mary&#39;s Church")).toBe("St. Mary&#39;s Church");
  });
});

describe("church address and designation helpers", () => {
  it("places the postal code by country, and drops what the record lacks", () => {
    expect(
      parishAddressLines({
        address: "Hörsteler Straße 7",
        postalCode: "48431",
        city: "Rheine",
        country: "Germany",
        countryCode: "DE",
      }),
    ).toEqual(["Hörsteler Straße 7", "48431 Rheine", "Germany"]);
    expect(
      parishAddressLines({
        postalCode: "2060",
        city: "North Sydney",
        state: "NSW",
        countryCode: "AU",
      }),
    ).toEqual(["North Sydney, NSW 2060"]);
    // No code, but the country name says where the postal code goes.
    expect(
      parishAddressLines({ city: "Chicago", state: "IL", postalCode: "60629", country: "USA" }),
    ).toEqual(["Chicago, IL 60629", "USA"]);
    expect(parishAddressLines({ postalCode: "00184", countryCode: "IT" })).toEqual(["00184"]);
    expect(parishAddressLines({ city: " ", country: null })).toEqual([]);
  });

  it("shows one value of a semicolon list, as an envelope would", () => {
    expect(
      parishAddressLines({ address: "14-18;18 Belvidere Street", city: "Boston", state: "MA" }),
    ).toEqual(["14-18 Belvidere Street", "Boston, MA"]);
    expect(
      parishAddressLines({ address: "113 Baxter Street", city: "New York;Manhattan", state: "NY" }),
    ).toEqual(["113 Baxter Street", "New York, NY"]);
    expect(parishAddressLines({ address: "12;14;16 Main St" })).toEqual(["12 Main St"]);
    expect(parishAddressLines({ address: "Main St 5;7" })).toEqual(["Main St 5"]);
    expect(parishAddressLines({ address: "Main Street;Elm Street" })).toEqual(["Main Street"]);
    expect(parishAddressLines({ address: "5;7" })).toEqual(["5"]);
    expect(parishAddressLines({ postalCode: "10001;10002", country: "Italy;Vatican" })).toEqual([
      "10001",
      "Italy",
    ]);
  });

  it("leaves a semicolon that belongs to the text alone", () => {
    expect(parishAddressLines({ address: "Saints Peter &amp; Paul Road" })).toEqual([
      "Saints Peter &amp; Paul Road",
    ]);
  });

  it("writes the postal code after the town in the countries that do", () => {
    expect(
      parishAddressLines({ city: "Singapore", postalCode: "048616", countryCode: "SG" }),
    ).toEqual(["Singapore 048616"]);
    expect(
      parishAddressLines({
        city: "Cape Town",
        state: "Western Cape",
        postalCode: "8001",
        country: "South Africa",
      }),
    ).toEqual(["Cape Town, Western Cape 8001", "South Africa"]);
    expect(parishAddressLines({ city: "Makati", postalCode: "1226", countryCode: "PH" })).toEqual([
      "Makati 1226",
    ]);
    expect(
      parishAddressLines({
        city: "São Paulo",
        state: "SP",
        postalCode: "01310-100",
        countryCode: "BR",
      }),
    ).toEqual(["São Paulo, SP 01310-100"]);
    expect(
      parishAddressLines({ city: "London", postalCode: "SW1A 1AA", countryCode: "GB" }),
    ).toEqual(["London SW1A 1AA"]);
  });

  it("writes a country stored as a bare code in words, and places the postal code by it", () => {
    expect(parishAddressLines({ city: "Wien", country: "AT" })).toEqual(["Wien", "Austria"]);
    expect(parishAddressLines({ city: "Chicago", postalCode: "60629", country: "US" })).toEqual([
      "Chicago 60629",
      "United States",
    ]);
    // Not a code anything knows: as stored, never "Unknown Region".
    expect(parishAddressLines({ city: "X", country: "ZZ" })).toEqual(["X", "ZZ"]);
  });

  it("labels only the designations it knows — never a raw token", () => {
    expect(parishDesignationLabel("minor-basilica")).toBe("Minor Basilica");
    expect(parishDesignationLabel("Major Basilica")).toBe("Major Basilica");
    expect(parishDesignationLabel("major_basilica")).toBe("Major Basilica");
    expect(parishDesignationLabel("chapel")).toBe("Chapel");
    expect(parishDesignationLabel("oratory")).toBe("Oratory");
    expect(parishDesignationLabel("basilica")).toBe("Basilica");
    expect(parishDesignationLabel("wayside_cross")).toBeNull();
    expect(parishDesignationLabel(undefined)).toBeNull();
  });
});

describe("the language of a line", () => {
  it.each([
    ["수성로72길", "KR", "ko"],
    ["보행자 및 차량통로( 전체 편집자 : SATO )", "KR", "ko"],
    ["カトリック潮見教会", "JP", "ja"],
    // Han alone is settled by the country.
    ["文京区", "JP", "ja"],
    ["吉阳区", "CN", "zh"],
    ["屏東縣", "TW", "zh-Hant"],
    ["מנהרת כרם", "IL", "he"],
    ["شارع دكتور محمود صلاح الدين", "EG", "ar"],
    ["Κοκκινάκη 4", "GR", "el"],
    ["Комсомольская улица", "RU", "ru"],
    ["Заславська вулиця 25", "UA", "uk"],
    ["Люлин планина 5", "BG", "bg"],
    ["ถนนสุขุมวิท", "TH", "th"],
    ["बागमती प्रदेश", "NP", "ne"],
    ["Հաղթանակի պողոտա", "AM", "hy"],
  ])("%s in %s is %s", (line, code, language) => {
    expect(parishTextLanguage(line, code)).toBe(language);
  });

  it("leaves Latin script, numbers, and lines mostly in another script to the page", () => {
    expect(parishTextLanguage("Via Roma 12", "IT")).toBeUndefined();
    expect(parishTextLanguage("9574320", "IL")).toBeUndefined();
    expect(parishTextLanguage("Dae Seongdang (대성당)", "KR")).toBeUndefined();
    expect(parishTextLanguage("Rue Aïn Harrouda زنقة عين حرودة", "MA")).toBeUndefined();
    expect(parishTextLanguage("", "KR")).toBeUndefined();
    expect(parishTextLanguage(null)).toBeUndefined();
  });
});

describe("parish card helpers", () => {
  it("strips the place parts a directory row already joined into `location`", () => {
    // ParishListItem.location is "address, city, state".
    expect(
      parishStreetAddress({
        location: "1530 Logan St, Denver, Colorado",
        city: "Denver",
        state: "Colorado",
      }),
    ).toBe("1530 Logan St");
    // Nothing but the place: there is no postal address to show.
    expect(
      parishStreetAddress({ location: "Denver, Colorado", city: "Denver", state: "Colorado" }),
    ).toBeNull();
    expect(parishStreetAddress({ location: "" })).toBeNull();
    expect(parishStreetAddress({ location: "12 Chapel Rd" })).toBe("12 Chapel Rd");
  });
});
