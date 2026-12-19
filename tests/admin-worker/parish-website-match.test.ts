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
  HEALTH_UNKNOWN_RECHECK_MS,
  hiddenOnOneReading,
  nextCheckAt,
  ONE_READING_CATCH_UP_MS,
  planCheck,
  planHealth,
  RECHECK_CONFIRMED_MS,
  standingSuspicion,
  STRIKE_GAP_MS,
  websiteMatchDue,
  websiteMatchEnabled,
  type CandidateRow,
  type HealthPlan,
  type HealthRow,
  type PlannedCheck,
  type PriorCheck,
} from "@/lib/admin-worker/parish-website-match";
import { officiallyConfirmedFields } from "@/lib/content-shared/parish-confirmed";
import {
  notReadCheck,
  type WebsiteHealth,
  type WebsiteOutcome,
} from "@/lib/parish-verification/website-check";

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

const HOUR = 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();

describe("an official website's health: hidden only on a second bad reading a day or more later", () => {
  const official = "https://holycross.example.org/";
  const row = (over: Partial<HealthRow> = {}): HealthRow => ({
    id: "p1",
    slug: "holy-cross",
    title: "Holy Cross Church",
    website: official,
    verifiedFields: ["address", "postalCode", "website"],
    healthVerdict: "healthy",
    healthValue: { url: official, finalUrl: official, detail: "working" },
    ...over,
  });
  const reading = (status: WebsiteHealth, detail: string = status) => ({
    status,
    finalUrl: official,
    detail,
  });
  const spam = reading("hijacked", "spam at holycross.example.org (a taken-over domain)");
  const fine = reading("healthy", "working");
  const silent = reading("unknown", "the site did not answer");
  /** The row as a plan leaves it, for the next reading. */
  const after = (before: HealthRow, plan: HealthPlan | null): HealthRow => {
    const fields = new Set(before.verifiedFields as string[]);
    if (plan!.action === "hide") fields.delete("website");
    if (plan!.action === "show") fields.add("website");
    return {
      ...before,
      verifiedFields: [...fields],
      healthVerdict: plan!.verdict,
      healthValue: plan!.value,
    };
  };
  const at = (ms: number) => new Date(ms);
  const first = planHealth(row(), spam, at(NOW));
  const suspect = after(row(), first);

  it("records a first bad reading as a suspicion and leaves the website shown", () => {
    expect(first).toMatchObject({
      action: "record",
      verdict: "suspect",
      suspected: true,
      value: { url: official, suspect: { verdict: "hijacked", at: iso(NOW), detail: spam.detail } },
    });
  });

  it("hides it when a second reading at least 24 hours later finds the same", () => {
    const second = planHealth(suspect, spam, at(NOW + STRIKE_GAP_MS));
    expect(second).toMatchObject({
      action: "hide",
      verdict: "hijacked",
      value: { suppressedAt: iso(NOW + STRIKE_GAP_MS), firstFoundAt: iso(NOW) },
    });
    expect(second!.value).not.toHaveProperty("suspect");
    // Any of the three bad findings counts as the second.
    expect(planHealth(suspect, reading("parked"), at(NOW + 25 * HOUR))?.action).toBe("hide");
  });

  it("does not count a second bad reading under 24 hours later, and keeps the first's time", () => {
    const early = planHealth(suspect, spam, at(NOW + 23 * HOUR));
    expect(early).toMatchObject({
      action: "record",
      verdict: "suspect",
      value: { suspect: { at: iso(NOW) } },
    });
    // 24 hours after the FIRST reading, not after the early one, is enough.
    expect(planHealth(after(suspect, early), spam, at(NOW + 24 * HOUR))?.action).toBe("hide");
  });

  it("never hides on a reading that cannot tell, and keeps the suspicion waiting", () => {
    const quiet = planHealth(suspect, silent, at(NOW + 25 * HOUR));
    expect(quiet).toMatchObject({
      action: "record",
      verdict: "suspect",
      suspected: false,
      value: { detail: "the site did not answer", suspect: { at: iso(NOW) } },
    });
    expect(planHealth(after(suspect, quiet), spam, at(NOW + 49 * HOUR))?.action).toBe("hide");
    // With no suspicion it is simply unknown: recorded, never hidden.
    expect(planHealth(row(), silent, at(NOW))).toMatchObject({
      action: "record",
      verdict: "unknown",
      suspected: false,
    });
  });

  it("clears the suspicion on a healthy reading: the next bad one is a first again", () => {
    const cleared = planHealth(suspect, fine, at(NOW + 25 * HOUR));
    expect(cleared).toMatchObject({ action: "record", verdict: "healthy" });
    expect(cleared!.value).not.toHaveProperty("suspect");
    expect(planHealth(after(suspect, cleared), spam, at(NOW + 50 * HOUR))).toMatchObject({
      action: "record",
      verdict: "suspect",
      value: { suspect: { at: iso(NOW + 50 * HOUR) } },
    });
  });

  it("starts afresh for a new website, and forgets a suspicion after a week", () => {
    const changed = { ...suspect, website: "https://new.example.org/" };
    expect(planHealth(changed, spam, at(NOW + 25 * HOUR))).toMatchObject({
      action: "record",
      verdict: "suspect",
      value: { suspect: { at: iso(NOW + 25 * HOUR) } },
    });
    expect(planHealth(suspect, spam, at(NOW + 7 * DAY))).toMatchObject({
      action: "record",
      verdict: "suspect",
      value: { suspect: { at: iso(NOW + 7 * DAY) } },
    });
    expect(standingSuspicion(suspect.healthValue, official, NOW + 7 * DAY - 1)).not.toBeNull();
    expect(standingSuspicion(suspect.healthValue, official, NOW + 7 * DAY)).toBeNull();
  });

  it("keeps a hidden website hidden while it cannot be read or is still bad, and shows it when healthy", () => {
    const hidden = after(suspect, planHealth(suspect, spam, at(NOW + 25 * HOUR)));
    expect(hidden.verifiedFields).toEqual(["address", "postalCode"]);
    for (const r of [silent, spam]) {
      expect(planHealth(hidden, r, at(NOW + 30 * DAY))).toMatchObject({
        action: "record",
        verdict: "hijacked",
        suspected: false,
        value: { suppressedAt: iso(NOW + 25 * HOUR) },
      });
    }
    expect(planHealth(hidden, fine, at(NOW + 30 * DAY))).toMatchObject({
      action: "show",
      verdict: "healthy",
      value: { restoredAt: iso(NOW + 30 * DAY) },
    });
  });

  it("never hides or shows a website that is not shown for another reason", () => {
    // The owner's own hiding, or never shown: the finding is kept, nothing changes.
    const notShown = row({ verifiedFields: ["address", "postalCode"] });
    expect(planHealth(notShown, spam, at(NOW))).toMatchObject({
      action: "record",
      verdict: "hijacked",
      suspected: false,
    });
    expect(planHealth(notShown, fine, at(NOW))).toMatchObject({
      action: "record",
      verdict: "healthy",
    });
    // A run whose budget ran out stores nothing.
    expect(planHealth(row(), reading("budget"), at(NOW))).toBeNull();
  });
});

describe("an address-match confirmation: hidden only on a second bad reading a day or more later", () => {
  const confirmedValue = {
    url: site,
    address: "59 Main Street",
    outcome: "confirmed" as WebsiteOutcome,
    finalUrl: site,
    page: `${site}contact`,
    locality: "town" as const,
    exactNumber: true,
    nameFound: true,
    signals: null,
    supporting: 1,
    negatives: [],
    validators: { page: `${site}contact`, etag: '"7"', lastModified: null },
    failures: 0,
    firstConfirmedAt: "2026-08-01T00:00:00.000Z",
    lastConfirmedAt: "2026-08-01T00:00:00.000Z",
    detail: "confirmed",
  };
  const candidate: CandidateRow = {
    id: "p2",
    slug: "st-brigid",
    title: "Saint Brigid Church",
    website: site,
    address: "59 Main Street",
    city: "Millbury",
    postalCode: "01527",
    phone: null,
    diocese: null,
    latitude: null,
    longitude: null,
    verifiedFields: ["website"],
    verdict: "confirmed",
    method: "address-match",
    checkedAt: new Date(NOW - 100 * DAY),
    value: confirmedValue,
  };
  const reading = (outcome: WebsiteOutcome) => notReadCheck(outcome, `found: ${outcome}`);
  /** The row as a plan leaves it, for the next check. */
  const after = (before: CandidateRow, plan: PlannedCheck | null, ms: number): CandidateRow => ({
    ...before,
    verdict: plan!.verdict,
    value: plan!.value,
    checkedAt: new Date(ms),
    verifiedFields: plan!.suppress ? [] : before.verifiedFields,
  });
  const first = planCheck(candidate, reading("parked"), new Date(NOW));
  const suspect = after(candidate, first, NOW);

  it("keeps a website shown and confirmed on its first bad reading", () => {
    expect(first).toMatchObject({
      verdict: "confirmed",
      result: "suspected",
      suppress: false,
      becameStale: false,
      value: {
        outcome: "parked",
        failures: 0,
        // The confirmation's evidence is kept.
        page: `${site}contact`,
        validators: confirmedValue.validators,
        suspect: { verdict: "parked", at: iso(NOW), detail: "found: parked" },
      },
    });
  });

  it("reads it again a day later, while the suspicion stands", () => {
    const prior: PriorCheck = {
      verdict: suspect.verdict!,
      method: "address-match",
      checkedAt: suspect.checkedAt!,
      value: suspect.value,
    };
    expect(nextCheckAt(prior)).toBe(NOW + DAY);
    const dueAt = (ms: number) =>
      websiteMatchDue({
        website: site,
        address: "59 Main Street",
        verifiedFields: new Set(["website"]),
        prior,
        now: ms,
      });
    expect(dueAt(NOW + 23 * HOUR)).toBe(false);
    expect(dueAt(NOW + 25 * HOUR)).toBe(true);
    // Six and a half days later, the site still not answering, the suspicion is nearly over:
    // the usual week for a confirmed site that was down, not another day.
    const silent = {
      ...prior,
      checkedAt: new Date(NOW + 6.5 * DAY),
      value: { ...prior.value, outcome: "unreachable" as WebsiteOutcome, failures: 1 },
    };
    expect(nextCheckAt(silent)).toBe(NOW + 6.5 * DAY + 7 * DAY);
    expect(nextCheckAt({ ...silent, checkedAt: new Date(NOW + 5 * DAY) })).toBe(NOW + 6 * DAY);
  });

  it("hides it when the second reading, a day or more later, is bad too", () => {
    const second = planCheck(suspect, reading("hijacked"), new Date(NOW + STRIKE_GAP_MS));
    expect(second).toMatchObject({
      verdict: "stale",
      suppress: true,
      suspicion: { verdict: "parked", at: iso(NOW) },
    });
    expect(second!.value).not.toHaveProperty("suspect");
    // Too soon: not yet.
    const early = planCheck(suspect, reading("hijacked"), new Date(NOW + 12 * HOUR));
    expect(early).toMatchObject({
      verdict: "confirmed",
      suppress: false,
      result: "suspected",
      value: { suspect: { at: iso(NOW) } },
    });
  });

  it("keeps the suspicion through a site that did not answer, and never hides for that", () => {
    const down = planCheck(suspect, reading("unreachable"), new Date(NOW + 25 * HOUR));
    expect(down).toMatchObject({
      verdict: "confirmed",
      suppress: false,
      result: "kept",
      value: { outcome: "unreachable", failures: 1, suspect: { at: iso(NOW) } },
    });
    const then = after(suspect, down, NOW + 25 * HOUR);
    expect(planCheck(then, reading("parked"), new Date(NOW + 49 * HOUR))?.suppress).toBe(true);
  });

  it("clears the suspicion when the address is confirmed again", () => {
    const good = planCheck(suspect, reading("confirmed"), new Date(NOW + 25 * HOUR));
    expect(good).toMatchObject({ verdict: "confirmed", suppress: false, result: "confirmed" });
    expect(good!.value).not.toHaveProperty("suspect");
    const again = planCheck(
      after(suspect, good, NOW + 25 * HOUR),
      reading("parked"),
      new Date(NOW + 50 * HOUR),
    );
    expect(again).toMatchObject({ suppress: false, result: "suspected" });
  });

  it("starts afresh when the website on file changes, without the old site's confirmation", () => {
    const changed = { ...suspect, website: "https://www.stbrigid-new.org/" };
    const plan = planCheck(changed, reading("parked"), new Date(NOW + 25 * HOUR));
    expect(plan).toMatchObject({
      suppress: false,
      result: "suspected",
      // Stale at once, as any hand-changed website that does not confirm (the owner is asked).
      verdict: "stale",
      becameStale: true,
      value: {
        url: "https://www.stbrigid-new.org/",
        page: null,
        validators: null,
        suspect: { at: iso(NOW + 25 * HOUR) },
      },
    });
  });
});

// Until 1.5 one hijacked, parked or moved-away reading hid a website at once. Those hidden so
// are read again a day after their last check, not in 30 days, until a reading settles them:
// a second bad one a day or more after the first keeps the website hidden as the rule now says
// (and records when the first was), a healthy one shows it, one that cannot tell waits.
describe("a website hidden on one bad reading before 1.5: caught up", () => {
  const HIDDEN_AT = NOW - 9 * DAY;
  const official = "https://stjude.example.org/";
  /** The health record the rule before 1.5 left: hidden at once, no firstFoundAt. */
  const healthPath = {
    url: official,
    finalUrl: official,
    detail: "a parked domain",
    confirmedBy: "official directory",
    suppressedAt: iso(HIDDEN_AT),
  };
  const hidden = (over: Partial<HealthRow> = {}): HealthRow => ({
    id: "p3",
    slug: "st-jude",
    title: "Saint Jude Church",
    website: official,
    verifiedFields: ["address", "postalCode"],
    healthVerdict: "parked",
    healthValue: healthPath,
    ...over,
  });
  const reading = (status: WebsiteHealth, detail: string = status) => ({
    status,
    finalUrl: official,
    detail,
  });

  it("knows such a record, and no other", () => {
    expect(hiddenOnOneReading("parked", healthPath, official, NOW)).toBe(iso(HIDDEN_AT));
    expect(hiddenOnOneReading("moved-away", healthPath, official, NOW)).toBe(iso(HIDDEN_AT));
    // Hidden since 1.5, on two readings: the record has firstFoundAt.
    const twice = { ...healthPath, firstFoundAt: iso(HIDDEN_AT - DAY) };
    expect(hiddenOnOneReading("parked", twice, official, NOW)).toBeNull();
    // Not hidden, a suspicion, another website, or hidden 30 days ago or more.
    expect(hiddenOnOneReading("healthy", healthPath, official, NOW)).toBeNull();
    expect(hiddenOnOneReading("suspect", healthPath, official, NOW)).toBeNull();
    expect(hiddenOnOneReading("parked", healthPath, "https://new.example.org/", NOW)).toBeNull();
    const end = HIDDEN_AT + ONE_READING_CATCH_UP_MS;
    expect(hiddenOnOneReading("parked", healthPath, official, end - 1)).toBe(iso(HIDDEN_AT));
    expect(hiddenOnOneReading("parked", healthPath, official, end)).toBeNull();
    expect(hiddenOnOneReading("parked", { url: official }, official, NOW)).toBeNull();
  });

  it("keeps it hidden on a second bad reading a day or more later, now on two readings", () => {
    const plan = planHealth(hidden(), reading("hijacked", "spam"), new Date(NOW));
    expect(plan).toMatchObject({
      action: "record",
      verdict: "hijacked",
      suspected: false,
      value: { detail: "spam", suppressedAt: iso(HIDDEN_AT), firstFoundAt: iso(HIDDEN_AT) },
    });
    // Settled: back to the 30-day round with the others.
    expect(hiddenOnOneReading(plan!.verdict, plan!.value, official, NOW)).toBeNull();
  });

  it("shows it again when the site is healthy", () => {
    expect(planHealth(hidden(), reading("healthy"), new Date(NOW))).toMatchObject({
      action: "show",
      verdict: "healthy",
      value: { restoredAt: iso(NOW) },
    });
  });

  it("keeps it hidden and waiting while the site cannot be read", () => {
    const plan = planHealth(hidden(), reading("unknown"), new Date(NOW));
    expect(plan).toMatchObject({ action: "record", verdict: "parked", suspected: false });
    expect(plan!.value).not.toHaveProperty("firstFoundAt");
    expect(hiddenOnOneReading(plan!.verdict, plan!.value, official, NOW)).toBe(iso(HIDDEN_AT));
  });

  it("does not count a bad reading less than a day after the hiding", () => {
    const lately = hidden({ healthValue: { ...healthPath, suppressedAt: iso(NOW - 20 * HOUR) } });
    const plan = planHealth(lately, reading("parked"), new Date(NOW));
    expect(plan).toMatchObject({ action: "record", verdict: "parked" });
    expect(plan!.value).not.toHaveProperty("firstFoundAt");
    // A day after it, it counts.
    expect(planHealth(lately, reading("parked"), new Date(NOW + 4 * HOUR))!.value).toMatchObject({
      firstFoundAt: iso(NOW - 20 * HOUR),
    });
  });

  it("keeps when the first reading was on a website hidden since 1.5, whatever it reads next", () => {
    const twice = hidden({
      healthVerdict: "hijacked",
      healthValue: { ...healthPath, firstFoundAt: iso(HIDDEN_AT - DAY) },
    });
    for (const r of [reading("hijacked"), reading("parked"), reading("unknown")]) {
      expect(planHealth(twice, r, new Date(NOW))!.value).toMatchObject({
        suppressedAt: iso(HIDDEN_AT),
        firstFoundAt: iso(HIDDEN_AT - DAY),
      });
    }
  });

  // The address path: the rule before 1.5 left the check stale and the health record hidden.
  const staleCheck = {
    url: site,
    address: "59 Main Street",
    outcome: "parked" as WebsiteOutcome,
    finalUrl: site,
    page: `${site}contact`,
    locality: "town" as const,
    exactNumber: true,
    nameFound: true,
    signals: null,
    supporting: 1,
    negatives: [],
    validators: null,
    failures: 1,
    firstConfirmedAt: "2026-08-01T00:00:00.000Z",
    lastConfirmedAt: "2026-08-01T00:00:00.000Z",
    detail: "found: parked",
  };
  const addressPath = {
    url: site,
    finalUrl: site,
    detail: "found: parked",
    suppressedAt: iso(HIDDEN_AT),
    confirmedBy: "address-match",
  };
  const byAddress: CandidateRow = {
    id: "p4",
    slug: "st-brigid",
    title: "Saint Brigid Church",
    website: site,
    address: "59 Main Street",
    city: "Millbury",
    postalCode: "01527",
    phone: null,
    diocese: null,
    latitude: null,
    longitude: null,
    verifiedFields: [],
    verdict: "stale",
    method: "address-match",
    checkedAt: new Date(HIDDEN_AT),
    value: staleCheck,
    healthVerdict: "parked",
    healthValue: addressPath,
  };
  const check = (outcome: WebsiteOutcome) => notReadCheck(outcome, `found: ${outcome}`);
  const dueAt = (row: CandidateRow, ms: number) =>
    websiteMatchDue({
      website: row.website,
      address: row.address,
      verifiedFields: new Set(row.verifiedFields as string[]),
      prior: {
        verdict: row.verdict!,
        method: row.method!,
        checkedAt: row.checkedAt!,
        value: row.value,
      },
      now: ms,
      health: { verdict: row.healthVerdict ?? null, value: row.healthValue ?? null },
    });

  it("reads an address-match website hidden so again a day after its last check, not in 30 days", () => {
    expect(dueAt(byAddress, HIDDEN_AT + 23 * HOUR)).toBe(false);
    expect(dueAt(byAddress, HIDDEN_AT + 25 * HOUR)).toBe(true);
    // Hidden since 1.5 on two readings: a stale check's 30 days, as before.
    const twice = { ...byAddress, healthValue: { ...addressPath, firstFoundAt: iso(HIDDEN_AT) } };
    expect(dueAt(twice, HIDDEN_AT + 25 * HOUR)).toBe(false);
    expect(dueAt(twice, HIDDEN_AT + 31 * DAY)).toBe(true);
    // Shown again by hand meanwhile: not caught up.
    expect(dueAt({ ...byAddress, verifiedFields: ["website"] }, HIDDEN_AT + 25 * HOUR)).toBe(false);
  });

  it("settles it on a second bad reading, shows it on its address, and waits on silence", () => {
    const later = new Date(HIDDEN_AT + 25 * HOUR);
    expect(planCheck(byAddress, check("hijacked"), later)).toMatchObject({
      verdict: "stale",
      suppress: false,
      settles: iso(HIDDEN_AT),
    });
    expect(planCheck(byAddress, check("hijacked"), new Date(HIDDEN_AT + 20 * HOUR))).toMatchObject({
      settles: null,
    });
    expect(planCheck(byAddress, check("confirmed"), later)).toMatchObject({
      verdict: "confirmed",
      confirmsListing: true,
      settles: null,
    });
    const silent = planCheck(byAddress, check("unreachable"), later);
    expect(silent).toMatchObject({ settles: null, suppress: false });
    const after = {
      ...byAddress,
      verdict: silent!.verdict,
      value: silent!.value,
      checkedAt: later,
    };
    expect(dueAt(after, later.getTime() + 25 * HOUR)).toBe(true);
  });
});

describe("an official website whose health could not be told", () => {
  it("is looked at again after two days, not thirty", () => {
    expect(HEALTH_UNKNOWN_RECHECK_MS).toBe(2 * DAY);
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
