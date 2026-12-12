/**
 * The website address-match lane's schedule (parish-website-match.ts) and the rule that a
 * website the worker confirmed by its address is not an official confirmation
 * (parish-confirmed.ts, parish-verified.ts, and the deploy loader's copy of the rule).
 */
import { createRequire } from "node:module";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { isVerifiedParish } from "@/lib/admin-worker/parish-verified";
import {
  nextCheckAt,
  RECHECK_CONFIRMED_MS,
  websiteMatchDue,
  websiteMatchEnabled,
  type PriorCheck,
} from "@/lib/admin-worker/parish-website-match";
import { officiallyConfirmedFields } from "@/lib/content-shared/parish-confirmed";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 5);
const site = "https://www.stbrigidparish.org/";

const prior = (verdict: string, daysAgo: number, value: PriorCheck["value"] = {}): PriorCheck => ({
  verdict,
  method: "address-match",
  checkedAt: new Date(NOW - daysAgo * DAY),
  value: { url: site, address: "59 Main Street", ...value },
});

const due = (
  p: PriorCheck | null,
  over: { website?: string; address?: string; shown?: string[] } = {},
) =>
  websiteMatchDue({
    website: over.website ?? site,
    address: over.address ?? "59 Main Street",
    verifiedFields: new Set(over.shown ?? (p?.verdict === "confirmed" ? ["website"] : [])),
    prior: p,
    now: NOW,
  });

describe("when a parish's website is checked", () => {
  it("checks a website never checked, unless an official source confirmed it", () => {
    expect(due(null)).toBe(true);
    expect(due(null, { shown: ["address", "postalCode", "website"] })).toBe(false);
    expect(due(null, { website: "" })).toBe(false);
  });

  it("never re-checks an official directory's confirmation", () => {
    expect(due({ ...prior("confirmed", 400), method: "scrape" })).toBe(false);
  });

  it("re-checks a confirmed website every 90 days, sooner after a failed try", () => {
    expect(due(prior("confirmed", 89))).toBe(false);
    expect(due(prior("confirmed", 91))).toBe(true);
    expect(nextCheckAt(prior("confirmed", 0))).toBe(NOW + RECHECK_CONFIRMED_MS);
    expect(due(prior("confirmed", 8, { failures: 1 }))).toBe(true);
    expect(due(prior("stale", 29))).toBe(false);
    expect(due(prior("stale", 31))).toBe(true);
  });

  it("backs off a site that did not answer: 7, 14, 28 … up to 120 days", () => {
    const down = (failures: number, daysAgo: number) =>
      due(prior("unconfirmable", daysAgo, { outcome: "unreachable", failures }));
    expect(down(1, 6)).toBe(false);
    expect(down(1, 8)).toBe(true);
    expect(down(2, 13)).toBe(false);
    expect(down(2, 15)).toBe(true);
    expect(down(9, 119)).toBe(false);
    expect(down(9, 121)).toBe(true);
  });

  it("waits longer for a site that does not show the address, and longest for a non-parish site", () => {
    expect(due(prior("unconfirmable", 119, { outcome: "no-address-match" }))).toBe(false);
    expect(due(prior("unconfirmable", 121, { outcome: "no-address-match" }))).toBe(true);
    expect(due(prior("unconfirmable", 300, { outcome: "denied-host" }))).toBe(false);
  });

  it("checks again at once when the website or the address on file changes", () => {
    const p = prior("unconfirmable", 1, { outcome: "no-address-match" });
    expect(due(p)).toBe(false);
    expect(due(p, { website: "https://new-site.org/" })).toBe(true);
    expect(due(p, { address: "61 Main Street" })).toBe(true);
  });

  it("puts back a confirmation the payload lost (another writer's race)", () => {
    expect(due(prior("confirmed", 1), { shown: [] })).toBe(true);
  });

  it("leaves a website the owner withheld alone, unless the website itself changes", () => {
    const withheld = prior("withheld", 400);
    expect(due(withheld, { shown: [] })).toBe(false);
    expect(due(withheld, { website: "https://new-site.org/", shown: [] })).toBe(true);
  });
});

describe("the on/off switch", () => {
  const saved = process.env.PARISH_WEBSITE_CHECK;
  afterEach(() => {
    if (saved === undefined) delete process.env.PARISH_WEBSITE_CHECK;
    else process.env.PARISH_WEBSITE_CHECK = saved;
  });
  it("is on unless set to off", () => {
    delete process.env.PARISH_WEBSITE_CHECK;
    expect(websiteMatchEnabled()).toBe(true);
    for (const off of ["off", "OFF", "0", "false", "stop"]) {
      process.env.PARISH_WEBSITE_CHECK = off;
      expect(websiteMatchEnabled()).toBe(false);
    }
    process.env.PARISH_WEBSITE_CHECK = "on";
    expect(websiteMatchEnabled()).toBe(true);
  });
});

const require = createRequire(import.meta.url);
const loader = require(join(process.cwd(), "scripts", "apply-parish-verifications.js")) as {
  officiallyVerified: (payload: Record<string, unknown>) => boolean;
  keptConfirmedFields: (payload: Record<string, unknown>, fields: string[]) => string[];
  skipReason: (live: unknown, row: unknown) => string | null;
  correctionTouchesAddress: (c: {
    restore?: Record<string, unknown>;
    unverify?: string[];
  }) => boolean;
  removalSkipReason: (live: unknown, r: unknown) => string | null;
};

describe("a website confirmed by its address is not an official confirmation", () => {
  const cases: Array<Record<string, unknown>> = [
    {},
    { verifiedFields: [] },
    { verifiedFields: ["website"] },
    { verifiedFields: ["address", "postalCode"] },
    { verifiedFields: ["address", "postalCode", "website"] },
    { verifiedFields: ["phone"] },
  ];

  it("in the app and in the deploy loader alike", () => {
    for (const payload of cases) {
      expect(loader.officiallyVerified(payload), JSON.stringify(payload)).toBe(
        officiallyConfirmedFields(payload).size > 0,
      );
    }
    // A present but malformed list still counts as verified in the loader (as before).
    expect(loader.officiallyVerified({ verifiedFields: null })).toBe(true);
  });

  it("does not spare a listing from merges, address research or communion checks", () => {
    expect(isVerifiedParish("some-parish", { verifiedFields: ["website"] })).toBe(false);
    expect(isVerifiedParish("some-parish", { verifiedFields: ["address", "website"] })).toBe(true);
  });

  it("does not stop an official file's row, and is kept beside its fields", () => {
    const row = {
      id: "p1",
      slug: "st-anne-town",
      expect: { address: "12 Main Road", postalCode: "12345" },
      set: { address: "12 Main Road", postalCode: "12345" },
      verifiedFields: ["address", "postalCode"],
    };
    const live = (payload: Record<string, unknown>) => ({
      contentType: "PARISH",
      slug: "st-anne-town",
      isPublished: true,
      payload: { address: "12 Main Road", postalCode: "12345", ...payload },
    });
    expect(loader.skipReason(live({ verifiedFields: ["website"] }), row)).toBeNull();
    expect(loader.skipReason(live({ verifiedFields: ["address", "website"] }), row)).toBe(
      "already verified",
    );
    expect(
      loader.keptConfirmedFields({ verifiedFields: ["website"] }, ["address", "postalCode"]),
    ).toEqual(["address", "postalCode", "website"]);
    expect(loader.keptConfirmedFields({}, ["address"])).toEqual(["address"]);
  });

  it("does not shield a listing an official list of non-Catholic communities names", () => {
    const r = {
      slug: "chapel",
      title: "Chapel",
      expect: { address: "1 Road", postalCode: "11111" },
    };
    const live = (payload: Record<string, unknown>) => ({
      contentType: "PARISH",
      slug: "chapel",
      title: "Chapel",
      isPublished: true,
      payload: { address: "1 Road", postalCode: "11111", ...payload },
    });
    expect(loader.removalSkipReason(live({ verifiedFields: ["website"] }), r)).toBeNull();
    expect(loader.removalSkipReason(live({ verifiedFields: ["address"] }), r)).toBe(
      "verified: not removed",
    );
  });
});

describe("the loader's corrections", () => {
  it("recompute the address key only when the address itself is corrected", () => {
    expect(loader.correctionTouchesAddress({ restore: {}, unverify: ["website"] })).toBe(false);
    expect(loader.correctionTouchesAddress({ restore: { title: "X" }, unverify: [] })).toBe(false);
    expect(loader.correctionTouchesAddress({ restore: { address: "1 Road" }, unverify: [] })).toBe(
      true,
    );
    expect(loader.correctionTouchesAddress({ restore: {}, unverify: ["postalCode"] })).toBe(true);
  });
});
