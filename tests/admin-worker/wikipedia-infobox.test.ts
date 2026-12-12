/**
 * Wikipedia infobox parsing — the yield multiplier for SAINT corroboration
 * (the feast day usually lives in the infobox, not the abstract). These tests
 * pin the deterministic wikitext parser: brace-balanced block extraction,
 * top-level parameter splitting (pipes inside links/templates don't split),
 * and value cleaning (refs dropped, links → labels, date templates → ISO).
 */
import { describe, expect, it } from "vitest";

import { patronageItems } from "@/lib/admin-worker/structured/ingestors";
import {
  articleProse,
  cleanInfoboxValue,
  extractInfoboxBlock,
  parseInfobox,
} from "@/lib/admin-worker/structured/wikipedia-infobox";

const WIKITEXT = `{{Short description|Peruvian saint}}
{{Infobox saint
| name = Rose of Lima
| birth_date = {{birth date|1586|4|20|df=y}}
| death_date = {{death date and age|1617|8|24|1586|4|20|df=y}}
| feast_day = {{nowrap|23 August}}<ref>Roman Martyrology</ref>
| patronage = [[Lima]], [[Peru]]; embroiderers, gardeners
| canonized_date = 12 April 1671
| canonized_by = [[Pope Clement X]]
| titles = [[Virgin (title)|Virgin]]
}}
'''Rose of Lima''' was a Peruvian [[Dominican Order|Dominican]] tertiary.`;

describe("extractInfoboxBlock", () => {
  it("extracts the brace-balanced infobox (nested templates intact)", () => {
    const block = extractInfoboxBlock(WIKITEXT);
    expect(block).not.toBeNull();
    expect(block!.startsWith("{{Infobox saint")).toBe(true);
    expect(block!.endsWith("}}")).toBe(true);
    expect(block).toContain("feast_day");
  });

  it("returns null when there is no infobox", () => {
    expect(extractInfoboxBlock("just prose, no template")).toBeNull();
  });
});

describe("cleanInfoboxValue", () => {
  it("drops refs, unwraps nowrap, and keeps the value", () => {
    expect(cleanInfoboxValue("{{nowrap|23 August}}<ref>Roman Martyrology</ref>")).toBe("23 August");
  });

  it("converts links to their labels", () => {
    expect(cleanInfoboxValue("[[Lima]], [[Peru]]; embroiderers")).toBe("Lima, Peru; embroiderers");
    expect(cleanInfoboxValue("[[Pope Clement X|Clement X]]")).toBe("Clement X");
  });

  it("converts birth/death date templates to ISO dates", () => {
    expect(cleanInfoboxValue("{{birth date|1586|4|20|df=y}}")).toBe("1586-04-20");
    expect(cleanInfoboxValue("{{death date and age|1617|8|24|1586|4|20|df=y}}")).toBe("1617-08-24");
  });
});

describe("parseInfobox", () => {
  it("parses the full field map with cleaned values", () => {
    const box = parseInfobox(WIKITEXT);
    expect(box.name).toBe("Rose of Lima");
    expect(box.feast_day).toBe("23 August");
    expect(box.birth_date).toBe("1586-04-20");
    expect(box.death_date).toBe("1617-08-24");
    expect(box.patronage).toBe("Lima, Peru; embroiderers, gardeners");
    expect(box.canonized_date).toBe("12 April 1671");
    expect(box.canonized_by).toBe("Pope Clement X");
  });

  it("does not split on pipes inside links or templates", () => {
    const box = parseInfobox(`{{Infobox saint
| titles = [[Virgin (title)|Virgin]] and {{nowrap|Doctor|of}} something
| feast_day = 1 October
}}`);
    expect(box.feast_day).toBe("1 October");
    expect(box.titles).toContain("Virgin");
  });

  it("returns {} for wikitext without an infobox", () => {
    expect(parseInfobox("no box here")).toEqual({});
  });

  it("reads the one-line {{Saint}} redirect to Infobox saint (Edward Colman)", () => {
    const box = parseInfobox(
      "{{Short description|English Catholic courtier and martyr}}\n" +
        "{{Saint|name=Edward Coleman|titles=Layman|death_date=3 December 1678 (aged 42)" +
        "|feast_day=3 December|honored_in=[[Roman Catholic Church]]" +
        "|beatified_date=15 December 1929 by [[Pope Pius XI]]|honorific-prefix=Blessed}}" +
        "Edward Colman was a courtier.",
    );
    expect(box.feast_day).toBe("3 December");
    expect(box.honored_in).toBe("Roman Catholic Church");
    expect(box.honorific_prefix).toBe("Blessed");
    expect(box.beatified_date).toContain("15 December 1929");
    // Only the whole template name: a template that merely starts with
    // "Saint" is not an infobox.
    expect(parseInfobox("{{Saints of the day|feast_day=1 May}}")).toEqual({});
  });
});

/**
 * WRAPPER TEMPLATES — the regression this suite exists to prevent.
 *
 * Measured live on 2026-09-08: `{{Infobox Christian leader}}` on Pope
 * Zephyrinus (Q101306) writes his feast days as
 * `feast_day = {{unbulleted list|20 December (…)|26 August (…)}}`. The cleaner
 * deleted every template it did not recognise, so the value cleaned to "" and
 * — because only non-empty values are recorded — the `feast_day` key vanished
 * from the parsed map altogether. The saint ingest then reported
 * `feast_uncorroborated` against an article that states the feast twice. The
 * same erasure emptied `{{plainlist}}` patronages and `{{start date}}`
 * canonization dates (the only status source for a saint with no P411).
 */
const ZEPHYRINUS_FEAST =
  "{{unbulleted list|20 December ([[Maronite Church]], [[Eastern Orthodoxy|Orthodox Churches]], " +
  "[[Latin Church]])|26 August ([[General Roman Calendar of 1960|Latin Church pre-1969]])}}";

describe("cleanInfoboxValue — wrapper templates", () => {
  it("unwraps a list template into its dates, in document order", () => {
    expect(cleanInfoboxValue(ZEPHYRINUS_FEAST)).toBe(
      "20 December (Maronite Church, Orthodox Churches, Latin Church); " +
        "26 August (Latin Church pre-1969)",
    );
  });

  it("keeps a piped link inside a list argument whole", () => {
    // The separator pipe of [[Eastern Orthodoxy|Orthodox Churches]] must not
    // be read as an argument separator, or one date becomes two fragments.
    expect(cleanInfoboxValue(ZEPHYRINUS_FEAST)).not.toContain("Eastern Orthodoxy");
    expect(cleanInfoboxValue("{{ubl|[[A (x)|A]] and [[B]]}}")).toBe("A and B");
  });

  it("unwraps every list flavour and turns bullets into separators", () => {
    expect(cleanInfoboxValue("{{hlist|Rome|Milan}}")).toBe("Rome; Milan");
    expect(cleanInfoboxValue("{{plainlist|\n* Farmers\n* Bakers\n* [[Poland]]\n}}")).toBe(
      "Farmers; Bakers; Poland",
    );
    expect(cleanInfoboxValue("{{bulleted list|Sailors|Travellers}}")).toBe("Sailors; Travellers");
  });

  it("drops named parameters, which are chrome rather than content", () => {
    expect(cleanInfoboxValue("{{ubl|class=nowrap|1 January|2 February}}")).toBe(
      "1 January; 2 February",
    );
  });

  it("reads start/end date templates as dates, at day or year precision", () => {
    expect(cleanInfoboxValue("{{start date|1997|10|19}}")).toBe("1997-10-19");
    expect(cleanInfoboxValue("{{start date|1997}}")).toBe("1997");
  });

  it("STILL drops a template it does not recognise, rather than guessing", () => {
    // The allowlist is the whole point: an unread template is not evidence.
    expect(cleanInfoboxValue("{{convert|12|mi|km}}")).toBe("");
    expect(cleanInfoboxValue("{{citation needed|date=May 2024}}")).toBe("");
  });

  it("resolves nested wrappers innermost-first", () => {
    expect(cleanInfoboxValue("{{ubl|{{nowrap|23 August}}|{{small|20 December}}}}")).toBe(
      "23 August; 20 December",
    );
  });
});

describe("parseInfobox — a wrapped value is a PRESENT value", () => {
  it("records feast_day / patronage / canonized_date that live in templates", () => {
    const box = parseInfobox(`{{Infobox Christian leader
| name = Zephyrinus
| feast_day = ${ZEPHYRINUS_FEAST}
| patronage = {{plainlist|
* Farmers
* Bakers
}}
| canonized_date = {{start date|1997|10|19}}
}}`);
    // Before the fix each of these three keys was absent from the map.
    expect(box.feast_day).toContain("20 December");
    expect(box.feast_day).toContain("26 August");
    expect(box.patronage).toBe("Farmers; Bakers");
    expect(box.canonized_date).toBe("1997-10-19");
  });
});

describe("articleProse — the body the feast-wording check reads", () => {
  it("drops the infobox and keeps the running text, links as their labels", () => {
    const prose = articleProse(
      `${WIKITEXT}\n\n== Veneration ==\nHer [[feast day|feast]] is kept on 23 August.<ref>Martyrology</ref>`,
    );
    expect(prose).toContain("Rose of Lima was a Peruvian Dominican tertiary.");
    expect(prose).toContain("Veneration.");
    expect(prose).toContain("Her feast is kept on 23 August.");
    // The infobox is judged by its own rule, never as prose.
    expect(prose).not.toContain("canonized_by");
    expect(prose).not.toContain("Pope Clement X");
    expect(prose).not.toContain("Martyrology");
  });
});

describe("a patronage list keeps its items apart", () => {
  const patronage = (value: string) =>
    patronageItems(
      parseInfobox(
        `{{Infobox saint\n| patronage = ${value}\n| birth_date = c. 1170<br>Caleruega\n}}`,
      ).patronage ?? "",
    );

  it("reads a line break as a separator, keeping a place with its country", () => {
    // Saint Joachim's infobox, as written.
    expect(
      patronage(
        "Fathers<br/>grandparents<br/>[[Adjuntas, Puerto Rico]]<br/>[[Dolores, Eastern Samar]]<br/>[[Fasnia]], [[Tenerife]]<br/>[[Carmelites]] <br/> [[San Joaquin, Iloilo]]",
      ),
    ).toEqual([
      "Fathers",
      "grandparents",
      "Adjuntas, Puerto Rico",
      "Dolores, Eastern Samar",
      "Fasnia, Tenerife",
      "Carmelites",
      "San Joaquin, Iloilo",
    ]);
  });

  it("never divides what stands in a bracket, whichever way the list is separated", () => {
    // Saint Mary of Egypt's.
    expect(
      patronage(
        "[[Chastity]] (warfare against the flesh, deliverance from carnal passions), demons (deliverance from), fever",
      ),
    ).toEqual([
      "Chastity (warfare against the flesh, deliverance from carnal passions)",
      "demons (deliverance from)",
      "fever",
    ]);
    expect(patronage("chastity (the flesh; the passions); Adjuntas, Puerto Rico")).toEqual([
      "chastity (the flesh; the passions)",
      "Adjuntas, Puerto Rico",
    ]);
    // A remark that makes a patronage too long to keep goes, and the patronage stays.
    const remark =
      "as the shepherds of the whole Greek countryside called him for centuries, and do";
    expect(patronage(`shepherds (${remark}), fever`)).toEqual(["shepherds", "fever"]);
  });

  it("splits a semicolon list only at its semicolons", () => {
    // Saint Willibrord's: the last item is one place, not "Netherlands" a second time.
    expect(
      patronage(
        "Convulsions; epilepsy; epileptics; Luxembourg; Netherlands; Archdiocese of Utrecht, Netherlands",
      ),
    ).toEqual([
      "Convulsions",
      "epilepsy",
      "epileptics",
      "Luxembourg",
      "Netherlands",
      "Archdiocese of Utrecht, Netherlands",
    ]);
  });

  it("parts two links that only a removed reference stood between", () => {
    // Saint Michael's: "[[Israel]]<ref>…</ref> [[Normandy]]" read as one place.
    expect(
      patronage("[[Germany]], [[Israel]]<ref>Kock 2021</ref> [[Normandy]], [[France]]"),
    ).toEqual(["Germany", "Israel", "Normandy", "France"]);
  });

  it("leaves every other field as one value", () => {
    const box = parseInfobox("{{Infobox saint\n| birth_date = c. 1170<br>Caleruega\n}}");
    expect(box.birth_date).toBe("c. 1170 Caleruega");
  });
});
