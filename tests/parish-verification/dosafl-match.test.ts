/**
 * The Diocese of St. Augustine adapter reads its parish page's "Parish Information" card,
 * and the matcher confirms a directory row only on agreeing, unrivalled signals.
 */
import { describe, expect, it } from "vitest";

import {
  decodeCfEmail,
  dosaflLastPage,
  dosaflParishLinks,
  parseDosaflParish,
} from "@/lib/parish-verification/dosafl";
import {
  matchName,
  matchOfficialRecords,
  type OfficialParishRecord,
} from "@/lib/parish-verification/match";

/** "office@example.org" obfuscated by Cloudflare with key 0x42. */
const cf = (email: string, key = 0x42) =>
  key.toString(16).padStart(2, "0") +
  [...email].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, "0")).join("");

const PAGE = `<h1 style="color: #fff">Christ the King Catholic Church</h1>
<div class="parish-card-item">
  <span class="parish-card-label">Address</span>
  <span class="parish-card-value">742 Arlington Road N.</span>
  <span class="parish-card-value">Jacksonville, FL 32211</span>
</div>
<div class="parish-card-item">
  <span class="parish-card-label">Phone</span>
  <span class="parish-card-value">
    <a href="tel:9047240080">(904) 724-0080</a>
  </span>
</div>
<div class="parish-card-item">
  <span class="parish-card-label">Email</span>
  <span class="parish-card-value">
    <a href="/cdn-cgi/l/email-protection#x"><span class="__cf_email__" data-cfemail="${cf("office@ctkcatholic.com")}">[email&#160;protected]</span></a>
  </span>
</div>
<div class="parish-card-item">
  <span class="parish-card-label">Website</span>
  <span class="parish-card-value">
    <a href="http://www.ctkcatholic.com" target="_blank" rel="noopener">ctkcatholic.com</a>
  </span>
</div>`;

const URL_ = "https://dosafl.com/parish/christ-the-king-catholic-church/";

describe("the dosafl.com adapter", () => {
  it("reads the parish card", () => {
    expect(parseDosaflParish(PAGE, URL_)).toEqual({
      officialId: "dosafl:christ-the-king-catholic-church",
      sourceUrl: URL_,
      name: "Christ the King Catholic Church",
      street: "742 Arlington Road N.",
      city: "Jacksonville",
      stateCode: "FL",
      postalCode: "32211",
      phone: "(904) 724-0080",
      email: "office@ctkcatholic.com",
      website: "http://www.ctkcatholic.com",
      diocese: "Diocese of St. Augustine",
    });
  });

  it("refuses a page without a full address", () => {
    expect(
      parseDosaflParish(PAGE.replace("Jacksonville, FL 32211", "Jacksonville"), URL_),
    ).toBeNull();
  });

  it("decodes Cloudflare's email obfuscation and rejects junk", () => {
    expect(decodeCfEmail(cf("a@b.org", 0x13))).toBe("a@b.org");
    expect(decodeCfEmail("zz")).toBeNull();
  });

  it("lists the parish pages and the last list page", () => {
    const list = `<a href="https://dosafl.com/parish/b-church/">B</a><a href="https://dosafl.com/parish/a-church/">A</a>
      <a href="?parish_query_paged=2">2</a><a href="?parish_query_paged=4">4</a>`;
    expect(dosaflParishLinks(list)).toEqual([
      "https://dosafl.com/parish/a-church/",
      "https://dosafl.com/parish/b-church/",
    ]);
    expect(dosaflLastPage(list)).toBe(4);
  });
});

const official = (over: Partial<OfficialParishRecord> = {}): OfficialParishRecord => ({
  officialId: "dosafl:x",
  sourceUrl: URL_,
  name: "Christ the King Catholic Church",
  street: "742 Arlington Road N.",
  city: "Jacksonville",
  stateCode: "FL",
  postalCode: "32211",
  phone: "(904) 724-0080",
  email: null,
  website: "http://www.ctkcatholic.com",
  diocese: "Diocese of St. Augustine",
  ...over,
});
const row = (id: string, title: string, payload: Record<string, unknown>) => ({
  id,
  slug: id,
  title,
  payload,
});

describe("matchOfficialRecords", () => {
  it("confirms a row with the same name in the same town", () => {
    const [v] = matchOfficialRecords(
      [official()],
      [
        row("ctk", "Christ the King Catholic Church", { city: "Jacksonville", state: "Florida" }),
        row("ctk-elsewhere", "Christ the King", { city: "Tampa", state: "Florida" }),
      ],
    );
    expect(v).toMatchObject({ kind: "matched", row: { id: "ctk" }, signals: ["name", "town"] });
  });

  it("is ambiguous with two same-named rows in town, or one only in another town", () => {
    const two = matchOfficialRecords(
      [official()],
      [
        row("a", "Christ the King", { city: "Jacksonville" }),
        row("b", "Christ the King Church", { city: "Jacksonville" }),
      ],
    );
    expect(two[0]!.kind).toBe("ambiguous");
    const away = matchOfficialRecords(
      [official()],
      [row("a", "Christ the King", { city: "Orange Park" })],
    );
    expect(away[0]).toMatchObject({ kind: "ambiguous", reason: "same name, another town" });
  });

  it("takes the website as the second signal when the town differs", () => {
    const [v] = matchOfficialRecords(
      [official()],
      [row("a", "Christ the King", { city: "Arlington", website: "https://ctkcatholic.com/" })],
    );
    expect(v).toMatchObject({ kind: "matched", signals: ["name", "website"] });
  });

  it("never confirms one row as two parishes, and reports what has no listing", () => {
    const out = matchOfficialRecords(
      [
        official(),
        official({ officialId: "dosafl:y", website: null, phone: null }),
        official({ name: "Holy Family" }),
      ],
      [row("a", "Christ the King", { city: "Jacksonville" })],
    );
    expect(out.map((v) => v.kind)).toEqual(["ambiguous", "ambiguous", "unmatched"]);
  });

  it("folds Saint/St and drops Mission and Catholic Church", () => {
    expect(matchName("St. Joseph Mission")).toBe(matchName("Saint Joseph Catholic Church"));
  });
});

describe("the dpi_gis (Diocesan platform) adapter", () => {
  it("reads each parish item and skips other modules", async () => {
    const { parseDpiGisParishes, DPI_GIS_SOURCES } =
      await import("@/lib/parish-verification/dpi-gis");
    const html = `<li class="dpi_gis-poi-list-item flex-row" data-id="dpi_gis-parishes-list-item-9"
        data-name="Blessed Trinity Parish" data-address="5 S.E. 17th St."
        data-city="Ocala" data-statecode=""
        data-zipcode="34471" data-email=""
        data-phone="(352) 629-8092" data-latitude="29.172168"
        data-longitude="-82.136088" data-module="parishes"
        data-website="http://www.btocala.org/">
      <li class="dpi_gis-poi-list-item flex-row" data-id="dpi_gis-schools-list-item-1"
        data-name="A School" data-address="1 Main" data-city="Ocala" data-zipcode="34471" data-module="schools">`;
    expect(parseDpiGisParishes(html, DPI_GIS_SOURCES["us-diocese-orlando"]!)).toEqual([
      {
        officialId: "us-diocese-orlando:9",
        sourceUrl: "https://www.orlandodiocese.org/find-a-parish/",
        name: "Blessed Trinity Parish",
        street: "5 S.E. 17th St.",
        city: "Ocala",
        stateCode: "FL",
        postalCode: "34471",
        phone: "(352) 629-8092",
        email: null,
        website: "http://www.btocala.org/",
        diocese: "Diocese of Orlando",
        latitude: 29.172168,
        longitude: -82.136088,
      },
    ]);
  });
});

describe("the older Diocesan parish list (dpiModuleElement)", () => {
  it("reads name, address lines, phone, website and coordinates", async () => {
    const { parseDiocesanParishes, DPI_GIS_SOURCES } =
      await import("@/lib/parish-verification/dpi-gis");
    const html = `<div class="parish dpiModuleElement" data-id="44" data-city="Largo" data-zipcode="33774" data-name="St. Jerome" data-latitude="27.871590" data-longitude="-82.838966" data-websiteUrl="www.stjeromeonline.org/" data-slug="st-jerome-largo">
 <div class="information left">
 <h3><a href="/parishes/st-jerome-largo/">St. Jerome</a></h3>
 <div class="address">10895 Hamlin Blvd</div>
 <div class="address">Largo, FL 33774</div>
 <div>(727) 595-4610</div>
 </div></div>`;
    expect(parseDiocesanParishes(html, DPI_GIS_SOURCES["us-diocese-st-petersburg"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-diocese-st-petersburg:st-jerome-largo",
        name: "St. Jerome",
        street: "10895 Hamlin Blvd",
        city: "Largo",
        postalCode: "33774",
        phone: "(727) 595-4610",
        website: "http://www.stjeromeonline.org/",
        diocese: "Diocese of St. Petersburg",
        latitude: 27.87159,
      }),
    ]);
  });
});

describe("the older Diocesan list with the address only in data attributes", () => {
  it("reads data-address, data-city and data-zipcode, and the phone in the item", async () => {
    const { parseDiocesanParishes, DPI_GIS_SOURCES } =
      await import("@/lib/parish-verification/dpi-gis");
    const html = `<div class="parish dpiModuleElement" data-id="1" data-city="Fort Myers Beach" data-zipcode="33931" data-name="Ascension Parish" data-latitude="26.426305" data-longitude="-81.908029" data-websiteUrl="https://example.org/" data-address="6025 Estero Blvd." data-slug="ascension-parish-fort-myers-beach">
 <div class="information left"><p class="small">6025 Estero Blvd.<br /> Fort Myers Beach, FL 33931<br /> US<br />(239) 463-6754<br /></p>
 <div><span class='assignmentName'>Rev. A</span> (239) 000-0000</div></div></div>`;
    expect(parseDiocesanParishes(html, DPI_GIS_SOURCES["us-diocese-venice"]!)).toEqual([
      expect.objectContaining({
        street: "6025 Estero Blvd.",
        city: "Fort Myers Beach",
        stateCode: "FL",
        postalCode: "33931",
        phone: "(239) 463-6754",
        diocese: "Diocese of Venice",
      }),
    ]);
  });
});

describe("distance", () => {
  it("doubts a name-and-town match more than 1.5 km from the official address", () => {
    const o = official({ latitude: 39.68, longitude: -75.75, website: null, phone: null });
    const far = row("a", "Christ the King", {
      city: "Jacksonville",
      latitude: 39.7,
      longitude: -75.75,
    });
    expect(matchOfficialRecords([o], [far])[0]).toMatchObject({ kind: "ambiguous" });
    const near = row("b", "Christ the King", {
      city: "Jacksonville",
      latitude: 39.681,
      longitude: -75.75,
    });
    expect(matchOfficialRecords([o], [near])[0]).toMatchObject({
      kind: "matched",
      signals: ["name", "town", "place"],
    });
  });
});

describe("the WP Store Locator adapter", () => {
  it("reads the feed, drops a parenthetical note and skips schools", async () => {
    const { parseWpslStores, wpslSearchUrls, WPSL_SOURCES } =
      await import("@/lib/parish-verification/wpsl");
    const source = WPSL_SOURCES["us-archdiocese-baltimore"]!;
    const stores = [
      {
        id: 196859,
        store: "St. Vincent de Paul (merged with St. Leo)",
        address: "120 Front Street",
        address2: "",
        city: "Baltimore",
        state: "Maryland",
        zip: "21202",
        lat: "39.291352",
        lng: "-76.606312",
        phone: "410-962-5078",
        email: "parishoffice@stvchurch.org",
        url: "https://www.stvchurch.org/",
      },
      {
        id: 2,
        store: "St. Mary's School",
        address: "1 Main",
        city: "Baltimore",
        state: "Maryland",
        zip: "21202",
      },
    ];
    expect(parseWpslStores(stores, source)).toEqual([
      expect.objectContaining({
        officialId: "us-archdiocese-baltimore:196859",
        name: "St. Vincent de Paul",
        street: "120 Front Street",
        stateCode: "MD",
        postalCode: "21202",
        phone: "410-962-5078",
        email: "parishoffice@stvchurch.org",
        diocese: "Archdiocese of Baltimore",
      }),
    ]);
    expect(wpslSearchUrls(source)[0]).toContain("action=store_search");
  });
});

describe("far away", () => {
  it("never confirms a row more than 5 km from the official address, even on a shared phone", () => {
    const o = official({ latitude: 42.75, longitude: -78.3, website: null });
    const far = row("a", "Christ the King", {
      city: "Elsewhere",
      phone: "(904) 724-0080",
      latitude: 42.86,
      longitude: -78.3,
    });
    expect(matchOfficialRecords([o], [far])[0]).toMatchObject({ kind: "ambiguous" });
  });
});

describe("wpslChurchName", () => {
  it("names the church of a worship site and drops notes", async () => {
    const { wpslChurchName } = await import("@/lib/parish-verification/wpsl");
    expect(wpslChurchName("Christ Our Hope [2008] – St. Matthias Worship Site")).toBe(
      "St. Matthias",
    );
    expect(wpslChurchName("St. Anthony Of Padua [1891]")).toBe("St. Anthony Of Padua");
    expect(wpslChurchName("St. Vincent de Paul (merged with St. Leo)")).toBe("St. Vincent de Paul");
  });
});

describe("the pf-item finder (Archdiocese of New York)", () => {
  it("splits the address line and names the church after the parish", async () => {
    const { parsePfItems, splitPfAddress, PF_ITEMS_SOURCES } =
      await import("@/lib/parish-verification/pf-items");
    expect(
      splitPfAddress(
        "470, Westchester Avenue, Crestwood Gardens, City of Yonkers, Westchester County, New York, 10707, United States",
        "New York",
      ),
    ).toEqual({ street: "470 Westchester Avenue", city: "Yonkers", zip: "10707" });
    expect(
      splitPfAddress("Saint Patrick, 5th Avenue, Manhattan, New York, 10022", "New York"),
    ).toBeNull();
    const html = `<div class="pf-item" id="entry-4886" data-id="4886" data-lat="40.9703216" data-lng="-73.8203721" data-title="Annunciation - Our Lady of Fatima: Annunciation Church" data-address="470, Westchester Avenue, Crestwood Gardens, City of Yonkers, Westchester County, New York, 10707, United States" data-phone="914-779-7345" data-website="https://www.annunciation-fatima.com/" data-url="https://www.archny.org/places/x">`;
    expect(parsePfItems(html, PF_ITEMS_SOURCES["us-archdiocese-new-york"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-archdiocese-new-york:4886",
        name: "Annunciation Church",
        street: "470 Westchester Avenue",
        city: "Yonkers",
        postalCode: "10707",
        phone: "914-779-7345",
        diocese: "Archdiocese of New York",
      }),
    ]);
  });
});

describe("state names", () => {
  it("knows a row's state written out in full or abbreviated", () => {
    const o = official({
      stateCode: "OH",
      city: "University Hts.",
      latitude: 41.4917,
      longitude: -81.5373,
      website: null,
      phone: null,
      name: "Gesu",
    });
    const ours = row("gesu", "Gesu Church", {
      city: "University Heights",
      state: "Ohio",
      latitude: 41.4945,
      longitude: -81.5373,
    });
    expect(matchOfficialRecords([o], [ours])[0]).toMatchObject({
      kind: "matched",
      signals: ["name", "place"],
    });
  });
});

describe("the embedded JSON finder (Diocese of Cleveland)", () => {
  it("reads open parishes from the page's array and drops the town from the title", async () => {
    const { parseJsonLocations, JSON_LOCATIONS_SOURCES } =
      await import("@/lib/parish-verification/json-locations");
    const entries = [
      {
        id: "6",
        type: "Parish",
        open: "1",
        title: "Assumption in Broadview Heights",
        address: "9183 Broadview Rd.",
        address2: "",
        city: "Broadview Hts.",
        state: "OH",
        zip: "44147-2596",
        lat: "41.3164",
        lng: "-81.68385",
        phone: "(440) 526-1177",
        site: "http://www.coabvm.org",
        contact_email2: "a@b.org",
        note: 'a "quoted" ] bracket',
      },
      {
        id: "7",
        type: "Parish",
        open: "0",
        title: "Closed in Town",
        address: "1 Main",
        city: "Town",
        state: "OH",
        zip: "44000",
      },
      {
        id: "8",
        type: "School",
        open: "1",
        title: "A School",
        address: "1 Main",
        city: "Town",
        state: "OH",
        zip: "44000",
      },
    ];
    const html = `<script> let locations = ${JSON.stringify(entries)}; </script>`;
    expect(parseJsonLocations(html, JSON_LOCATIONS_SOURCES["us-diocese-cleveland"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-diocese-cleveland:6",
        name: "Assumption",
        street: "9183 Broadview Rd.",
        city: "Broadview Hts.",
        postalCode: "44147",
        phone: "(440) 526-1177",
        email: "a@b.org",
        website: "http://www.coabvm.org",
        diocese: "Diocese of Cleveland",
      }),
    ]);
  });
});

describe("the WP Google Map Gold places (Diocese of Tyler)", () => {
  it("reads each place with its extra fields, and needs a numbered street", async () => {
    const { parseWpgmpPlaces, WPGMP_SOURCES } =
      await import("@/lib/parish-verification/json-locations");
    const places = [
      {
        id: "70",
        title: "St. Edward Parish",
        address: "800 East Tyler",
        location: {
          lat: "32.205443",
          lng: "-95.842894",
          city: "Athens",
          state: "TX",
          postal_code: "75751-2140",
          extra_fields: {
            website: "http://www.stedwardsparish.org",
            email: "pastor@stedwardsparish.org",
            phone: "(903) 675-2509",
          },
        },
      },
      {
        id: "71",
        title: "No Number",
        address: "Main Street",
        location: { city: "Athens", state: "TX", postal_code: "75751" },
      },
    ];
    const html = `{"map_options":{},"places":${JSON.stringify(places)},"other":[]}`;
    expect(parseWpgmpPlaces(html, WPGMP_SOURCES["us-diocese-tyler"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-diocese-tyler:70",
        name: "St. Edward Parish",
        street: "800 East Tyler",
        city: "Athens",
        postalCode: "75751",
        phone: "(903) 675-2509",
        email: "pastor@stedwardsparish.org",
        diocese: "Diocese of Tyler",
      }),
    ]);
  });
});

describe("the parish-school locator (Diocese of Wichita)", () => {
  it("splits the one-line address and drops the place after the name", async () => {
    const { parsePslParishes, PSL_SOURCES } =
      await import("@/lib/parish-verification/json-locations");
    const parishes = [
      {
        name: "St. Mary - Aleppo",
        address: "25741 W. 13th St. N., Garden Plain, Kansas 67050",
        city: "Garden Plain",
        lat: "37.7066683",
        lng: "-97.6403886",
        id: 11,
        type: "parish",
      },
      {
        name: "A School",
        address: "1 Main, Town, Kansas 67000",
        city: "Town",
        id: 12,
        type: "school",
      },
    ];
    const html = `<script> var pslPlacesObject = {}; pslPlacesObject.parishes = ${JSON.stringify(parishes)}; </script>`;
    expect(parsePslParishes(html, PSL_SOURCES["us-diocese-wichita"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-diocese-wichita:11",
        name: "St. Mary",
        street: "25741 W. 13th St. N.",
        city: "Garden Plain",
        postalCode: "67050",
        phone: null,
        diocese: "Diocese of Wichita",
      }),
    ]);
  });
});

describe("the GEO my WP map (Diocese of Kansas City–St. Joseph)", () => {
  it("reads the address from the info window and drops the title's note", async () => {
    const { parseGmwLocations, GMW_SOURCES } =
      await import("@/lib/parish-verification/json-locations");
    const locations = [
      {
        ID: "468",
        title: "St. Bartholomew (Mission of Holy Rosary, Clinton)",
        lat: "38.5294",
        lng: "-93.518639",
        info_window_content:
          '<div class="gmw">St. Bartholomew<br>504 E Benton St, Windsor, MO 65360, USA <a>Get directions</a></div>',
      },
      {
        ID: "469",
        title: "No Address",
        lat: "38.5",
        lng: "-93.5",
        info_window_content: "<div>Windsor</div>",
      },
    ];
    const html = `{"map":{},"locations":${JSON.stringify(locations)}}`;
    expect(parseGmwLocations(html, GMW_SOURCES["us-diocese-kansas-city-st-joseph"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-diocese-kansas-city-st-joseph:468",
        name: "St. Bartholomew",
        street: "504 E Benton St",
        city: "Windsor",
        stateCode: "MO",
        postalCode: "65360",
      }),
    ]);
  });
});

describe("Drupal Leaflet popups (Dioceses of Gaylord and Gary)", () => {
  it("reads name, address lines, website and phone from each feature's popup", async () => {
    const { parseLeafletFeatures, LEAFLET_SOURCES } =
      await import("@/lib/parish-verification/json-locations");
    const popup =
      '<div class="directory"><div class="field field--name-field-name field--item"><a href="/church/st-thomas">St. Thomas Aquinas</a></div>' +
      '<div class="field field--name-field-primary-address"><p class="address" translate="no">\n 2567 Buell Road <br>\n Elmira, MI 49730<br>\n </p></div>' +
      '<div class="field field--name-field-website"><div class="field--label">Website</div><div class="field--item"><a href="http://www.stmarycathedral.org/">x</a></div></div>' +
      '<div class="field field--name-field-phone"><div class="field--label">Phone</div><div class="field--item">(231) 555-0100</div></div></div>';
    const features = [
      { type: "point", lat: 45.0667, lon: -84.8586, entity_id: "5", popup: { value: popup } },
      {
        type: "point",
        lat: 45,
        lon: -84,
        entity_id: "6",
        popup: { value: '<div class="field--name-field-name"><a>No Address</a></div>' },
      },
    ];
    const html = `{"leaflet":{"features":${JSON.stringify(features)}}}`;
    expect(parseLeafletFeatures(html, LEAFLET_SOURCES["us-diocese-gaylord"]!)).toEqual([
      expect.objectContaining({
        officialId: "us-diocese-gaylord:5",
        name: "St. Thomas Aquinas",
        street: "2567 Buell Road",
        city: "Elmira",
        stateCode: "MI",
        postalCode: "49730",
        phone: "(231) 555-0100",
        website: "http://www.stmarycathedral.org/",
        diocese: "Diocese of Gaylord",
      }),
    ]);
  });
});

describe("the Archdiocese of Washington directory", () => {
  it("keeps 'street town' whole and splits it only with the matched row's town", async () => {
    const { parseAdwListing, splitStreetFromTown } =
      await import("@/lib/parish-verification/pf-items");
    const html = `<div class="parish-listing__school marker" data-lat="39.0063117" data-lng="-76.7879755"> <h4 class="parish-listing__school-title"> <a href="https://adw.org/parishes/ascension/">Ascension</a> </h4> <div class="parish-listing__address"> <p class="address-wrap"><i class="fa fa-map-marker"></i> <em>Address:</em> 12700 Lanham Severn Road Bowie, MD, 20720</p> </div> </div>`;
    expect(parseAdwListing(html)).toEqual([
      expect.objectContaining({
        officialId: "us-archdiocese-washington:ascension",
        name: "Ascension",
        street: "12700 Lanham Severn Road Bowie",
        city: "",
        stateCode: "MD",
        postalCode: "20720",
      }),
    ]);
    expect(splitStreetFromTown("12700 Lanham Severn Road Bowie", "Bowie")).toBe(
      "12700 Lanham Severn Road",
    );
    expect(splitStreetFromTown("12700 Lanham Severn Road Bowie", "Laurel")).toBeNull();
  });

  it("compares street lines folded", async () => {
    const { streetKey } = await import("@/lib/parish-verification/text");
    expect(streetKey("1315 36th Street Northwest")).toBe(streetKey("1315 36th St., NW"));
  });
});

describe("Google My Maps KML (Archdiocese of San Antonio, Diocese of Brooklyn)", () => {
  it("reads each placemark's ExtendedData, preferring the Name field over the layer label", async () => {
    const { parseKmlPlacemarks, KML_SOURCES } = await import("@/lib/parish-verification/kml");
    const kml = `<kml><Document><Placemark>
      <name>Central Urban Deanery (CUD)</name>
      <ExtendedData>
        <Data name="Name"><value>St. Mary</value></Data>
        <Data name="Street"><value><![CDATA[202 North St. Mary's Street]]></value></Data>
        <Data name="City"><value>San Antonio</value></Data>
        <Data name="State"><value>TX</value></Data>
        <Data name="Zipcode"><value>78205</value></Data>
      </ExtendedData></Placemark>
      <Placemark><name>Divine Mercy Parish</name><ExtendedData>
        <Data name="Address"><value>206 Skillman Avenue</value></Data>
        <Data name="City"><value>Brooklyn</value></Data>
        <Data name="Zip"><value>11211.0</value></Data>
        <Data name="Phone"><value>(347) 521-0068</value></Data>
        <Data name="Website"><value>http://divinemercybrooklyn.org/</value></Data>
      </ExtendedData><Point><coordinates>-73.94,40.71,0</coordinates></Point></Placemark></Document></kml>`;
    const [mary, mercy] = parseKmlPlacemarks(kml, KML_SOURCES["us-diocese-brooklyn"]!);
    expect(mary).toMatchObject({
      name: "St. Mary",
      street: "202 North St. Mary's Street",
      city: "San Antonio",
      stateCode: "TX",
      postalCode: "78205",
      latitude: null,
    });
    expect(mercy).toMatchObject({
      name: "Divine Mercy Parish",
      postalCode: "11211",
      phone: "(347) 521-0068",
      website: "http://divinemercybrooklyn.org/",
      latitude: 40.71,
      longitude: -73.94,
      diocese: "Diocese of Brooklyn",
    });
  });
});

describe("the Archdiocese of Philadelphia (ArcGIS web map + parish pages)", () => {
  it("takes each church's page and point from the map, and the church address, not the rectory's", async () => {
    const { archphilaChurchLinks, parseArchphilaParish, fromWebMercator } =
      await import("@/lib/parish-verification/archphila");
    const webMap = {
      operationalLayers: [
        { title: "Parish Boundaries", featureCollection: { layers: [] } },
        {
          title: "Church Location (territorial)",
          featureCollection: {
            layers: [
              {
                featureSet: {
                  features: [
                    {
                      attributes: {
                        NAME: "St. Margaret",
                        web: "http://archphila.org/parish/st-margaret-narberth/",
                      },
                      geometry: { x: -8378900, y: 4865600 },
                    },
                  ],
                },
              },
            ],
          },
        },
      ],
    };
    const [link] = archphilaChurchLinks(webMap);
    expect(link!.url).toBe("https://archphila.org/parish/st-margaret-narberth/");
    expect(link!.lat).toBeCloseTo(fromWebMercator(-8378900, 4865600).lat, 6);
    const page = `<div class="entry-content parish-content"> <h2>St. Margaret</h2>
      <div><span><b>Address:</b></span> <span id="parishaddress">208 N Narberth Ave., Narberth, PA 19072</span></div>
      <div><span><b>Rectory Address:</b></span> <span id="fulladdress">200 Rectory Lane, Narberth, PA 19072-1806</span></div>
      <div><span><b>Rectory Phone:</b></span> <span>610-664-3770</span></div>
      <div><span><b>Web Site:</b></span> <span><a rel="nofollow" href="http://www.saintmarg.org">www.saintmarg.org</a></span></div>`;
    expect(parseArchphilaParish(page, link!)).toMatchObject({
      name: "St. Margaret",
      street: "208 N Narberth Ave.",
      city: "Narberth",
      postalCode: "19072",
      phone: "610-664-3770",
      website: "http://www.saintmarg.org",
      diocese: "Archdiocese of Philadelphia",
    });
    // A church line without a ZIP keeps the town and leaves the postal code unstated
    // (the rectory's ZIP is not taken for the church).
    const noZip = page.replace(
      "208 N Narberth Ave., Narberth, PA 19072",
      "401 Brookline Blvd., Havertown",
    );
    expect(parseArchphilaParish(noZip, link!)).toMatchObject({
      street: "401 Brookline Blvd.",
      city: "Havertown",
      stateCode: "PA",
      postalCode: "",
    });
    // Street and town run together before the state and ZIP (review 2026-12-05): the town
    // is never taken into the street; the line is split later with our row's town.
    const joined = page.replace(
      "208 N Narberth Ave., Narberth, PA 19072",
      "215 East County Line Road Warminster, PA 18974",
    );
    expect(parseArchphilaParish(joined, link!)).toMatchObject({
      street: "215 East County Line Road Warminster",
      city: "",
      stateCode: "PA",
      postalCode: "18974",
    });
    const { splitStreetFromTown } = await import("@/lib/parish-verification/pf-items");
    expect(splitStreetFromTown("215 East County Line Road Warminster", "Warminster")).toBe(
      "215 East County Line Road",
    );
    // Our row's town is Hatboro: not split, so that row is left out.
    expect(splitStreetFromTown("215 East County Line Road Warminster", "Hatboro")).toBeNull();
  });
});

describe("KML schools and coordinates (review 2026-12-04)", () => {
  it("skips a schools folder and never takes NaN for a coordinate", async () => {
    const { parseKmlPlacemarks, KML_SOURCES } = await import("@/lib/parish-verification/kml");
    const pm = (name: string, coords: string) => `<Placemark><name>${name}</name><ExtendedData>
      <Data name="Address"><value>1 Main Street</value></Data><Data name="City"><value>Brooklyn</value></Data>
      <Data name="Zip"><value>11211</value></Data></ExtendedData><Point><coordinates>${coords}</coordinates></Point></Placemark>`;
    const kml = `<kml><Document><Folder><name>Parishes</name>${pm("St. Ann", "x,y,0")}</Folder>
      <Folder><name>Catholic Schools</name>${pm("St. Ann Elementary", "-73.9,40.7,0")}</Folder></Document></kml>`;
    const out = parseKmlPlacemarks(kml, KML_SOURCES["us-diocese-brooklyn"]!);
    expect(out.map((r) => r.name)).toEqual(["St. Ann"]);
    expect(out[0]).toMatchObject({ latitude: null, longitude: null });
  });
});
