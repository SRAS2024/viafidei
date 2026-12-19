/**
 * The sacraments a member has received (src/lib/sacraments/received.ts), which the add
 * control on each sacrament's page and the line under a member's name both read: the
 * Catechism's order, each sacrament once, Holy Orders by the highest order recorded, and
 * their names and drawings.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MILESTONE_PRESETS } from "@/lib/data/milestone-presets";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import {
  MEDALLION_NAMES,
  MEDALLION_WIDTHS,
  medallionSrc,
  medallionSrcSet,
} from "@/lib/sacraments/medallions";
import {
  HOLY_ORDERS_SLUGS,
  ITEM_SLUG,
  SACRAMENT_KEYS,
  medallionFor,
  presetFor,
  receivedNameKey,
  receivedSacraments,
  sacramentForItem,
  slugsOf,
} from "@/lib/sacraments/received";

let n = 0;
const m = (slug: string, tier = "SACRAMENT") => ({ id: `m${++n}`, tier, slug });

describe("the sacraments received", () => {
  it("come in the Catechism's order, whatever order they were recorded in", () => {
    const got = receivedSacraments([
      m("matrimony"),
      m("reconciliation"),
      m("baptism"),
      m("first-communion"),
      m("anointing"),
      m("confirmation"),
      m("holy-orders-deacon"),
    ]);
    expect(got.map((r) => r.key)).toEqual([...SACRAMENT_KEYS]);
  });

  it("show Holy Orders once, by the highest order recorded", () => {
    const deacon = m("holy-orders-deacon");
    const bishop = m("holy-orders-bishop");
    const priest = m("holy-orders-priest");
    const before = m("holy-orders");
    expect(receivedSacraments([deacon, bishop, priest, before])).toEqual([
      { key: "holyOrders", degree: "bishop", id: bishop.id, slug: bishop.slug },
    ]);
    expect(receivedSacraments([before, deacon])).toEqual([
      { key: "holyOrders", degree: "deacon", id: deacon.id, slug: deacon.slug },
    ]);
    // A record of the 1.4 apps, with no order: Holy Orders all the same.
    expect(receivedSacraments([before])).toEqual([
      { key: "holyOrders", degree: null, id: before.id, slug: "holy-orders" },
    ]);
  });

  it("are the sacrament milestones only, in either spelling of their kind", () => {
    expect(
      receivedSacraments([
        m("baptism", "sacrament"),
        m("retreat", "SPIRITUAL"),
        m("baptism", "PERSONAL"),
        m("personal-x", "PERSONAL"),
        m("knighthood"),
      ]).map((r) => r.key),
    ).toEqual(["baptism"]);
    expect(receivedSacraments([])).toEqual([]);
  });

  it("record each sacrament as the website's preset, under its stored title", () => {
    const sacraments = MILESTONE_PRESETS.sacrament as readonly { slug: string; title: string }[];
    for (const key of SACRAMENT_KEYS) {
      if (key === "holyOrders") continue;
      expect(sacraments).toContainEqual(presetFor(key));
      expect(slugsOf(key)).toEqual([presetFor(key).slug]);
    }
    expect(presetFor("eucharist")).toEqual({
      slug: "first-communion",
      title: "First Holy Communion",
    });
    expect(presetFor("holyOrders", "priest")).toEqual({
      slug: "holy-orders-priest",
      title: "Holy Orders (Priest)",
    });
    expect(slugsOf("holyOrders")).toEqual(HOLY_ORDERS_SLUGS);
  });

  it("know the sacrament of each of the seven pages, and of no other", () => {
    for (const key of SACRAMENT_KEYS) expect(sacramentForItem(ITEM_SLUG[key])).toBe(key);
    expect(sacramentForItem("anointing-of-the-sick")).toBe("anointing");
    expect(sacramentForItem("anointing")).toBeNull();
    expect(sacramentForItem("our-father")).toBeNull();
  });
});

describe("their names", () => {
  it("are Profile > Milestones' names, First Confession and the order included", () => {
    const t = createTranslator("en");
    const names = receivedSacraments([
      m("baptism"),
      m("reconciliation"),
      m("holy-orders-priest"),
      m("first-communion"),
    ]).map((r) => t(receivedNameKey(r)));
    expect(names).toEqual([
      "Baptism",
      "First Holy Communion",
      "First Confession",
      "Holy Orders: Priest",
    ]);
    expect(t(receivedNameKey({ key: "holyOrders", degree: null }))).toBe("Holy Orders");
  });

  it.each(SUPPORTED_LOCALES)("%s: has a name of its own for each, in its language", (locale) => {
    const t = createTranslator(locale);
    const keys = [
      ...SACRAMENT_KEYS.filter((k) => k !== "holyOrders").map((key) => ({ key, degree: null })),
      ...(["deacon", "priest", "bishop", null] as const).map((degree) => ({
        key: "holyOrders" as const,
        degree,
      })),
    ].map(receivedNameKey);
    const names = keys.map((key) => t(key));
    for (const [i, name] of names.entries()) {
      expect(name, keys[i]).not.toBe(keys[i]);
      expect(name.trim(), keys[i]).not.toBe("");
    }
    expect(new Set(names).size).toBe(names.length);
  });

  // Holy Orders is one sacrament in three orders: its name on the add control, the control's
  // dialog and the milestone of before is the word each order's name begins with. Spanish
  // called it "Orden sacerdotal" (the priesthood) over "Orden sagrado: Diácono", and Polish
  // "Kapłaństwo" over "Sakrament święceń: Diakon": a deacon heard two sacraments.
  it.each(SUPPORTED_LOCALES)(
    "%s: calls Holy Orders by the word its three orders' names begin with",
    (locale) => {
      const t = createTranslator(locale);
      const generic = t(receivedNameKey({ key: "holyOrders", degree: null }));
      for (const degree of ["deacon", "priest", "bishop"] as const) {
        const named = t(receivedNameKey({ key: "holyOrders", degree }));
        expect(named.startsWith(generic), `${named} / ${generic}`).toBe(true);
        expect(named.length).toBeGreaterThan(generic.length);
      }
    },
  );
});

describe("their drawings", () => {
  it("are the owner's nine, Holy Orders by its order and the one of before as a deacon's", () => {
    const drawn = SACRAMENT_KEYS.filter((k) => k !== "holyOrders").map((key) =>
      medallionFor({ key, degree: null }),
    );
    expect(drawn).toEqual([
      "baptism",
      "confirmation",
      "eucharist",
      "confession",
      "anointing",
      "matrimony",
    ]);
    expect(medallionFor({ key: "holyOrders", degree: "bishop" })).toBe("bishop");
    expect(medallionFor({ key: "holyOrders", degree: null })).toBe("deacon");
  });

  it("are each in public/ at every width the pages ask for", () => {
    for (const name of MEDALLION_NAMES) {
      for (const width of MEDALLION_WIDTHS) {
        expect(existsSync(join(process.cwd(), "public", medallionSrc(name, width)))).toBe(true);
      }
      expect(medallionSrcSet(name)).toBe(
        `/sacrament-medallions/${name}-48.webp 48w, /sacrament-medallions/${name}-96.webp 96w, /sacrament-medallions/${name}-192.webp 192w`,
      );
    }
  });
});
