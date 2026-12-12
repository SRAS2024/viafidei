#!/usr/bin/env node
/* eslint-disable */
// Parish verification loader (owner item 10). Runs at every container start (scripts/start.sh,
// after `prisma migrate deploy` and the database validator), and by hand with --dry-run.
// Every file is safe to apply again: a second run changes nothing.
//
// It applies the data files under prisma/data/parish-verifications/, in path order:
//
// corrections/*.json — { "corrections": [ { id, slug, reason, live, restore, unverify } ] }:
//   puts back what a row held before a wrong confirmation (`restore`), only while the live
//   row still holds exactly the wrong value (`live`); the fields in `unverify` stop being
//   called confirmed and their ParishFieldVerification rows become "unconfirmable".
//
// removals/*.json — { "removals": [ { id, slug, title, reason, evidenceUrl, evidenceExcerpt,
//   expect: { address, postalCode } } ] }: a listing withdrawn on official evidence (not in
//   communion, closed, ...), as migration 0161 did. Only while it is the same published,
//   unverified listing (id, slug, title) still at the street and postal code the official
//   list gives (`expect`, compared folded: "4027 S. Wilbur Road" = "4027 South Wilbur Road"),
//   and only ONCE: a listing with a ParishRemoval row is never withdrawn again. It backs the
//   row up whole, with its checklist item, into ParishRemoval with the evidence (the insert
//   must write that one row, or nothing is done), rejects the checklist item, and unpublishes
//   the row. It never deletes anything. The owner restores a listing by republishing it and
//   setting ParishRemoval.restoredAt; a restore never deletes the ParishRemoval row, which is
//   what keeps this loader (run at every start) from withdrawing the listing again.
//
// <country>/<source>.json — what an official source (a diocese's own directory) confirms for
//   the directory's rows, as written by scripts/parishes/verify-diocese.ts:
//   { "source": { key, countryCode, jurisdiction, kind, listUrl, termsUrl, termsStatus,
//                 robotsOk, adapter, notes, readOn },
//     "rows": [ { id, slug, expect: { address, postalCode }, set: { ...confirmed values },
//                 verifiedFields: [...], addressKey, subtitle, sourceUrl, officialId,
//                 flags?: ["number-changed"], secondSource?: { url, excerpt, readOn } } ] }
//   For each row, in its own transaction, it:
//     1. locks the live row and applies NOTHING unless it is still the same parish in the
//        same state the file was made from: same id and slug, published, the street and
//        postal code exactly as read then (`expect`), and no official "verifiedFields" yet
//        (so it never overwrites a confirmation, and a second run changes nothing; a website
//        the worker confirmed by the parish's own address is kept beside the file's
//        fields, and its internal check gives way to the official one); and a row that
//        gives another house number on the street we hold (flagged "number-changed", or so
//        by comparison) only with `secondSource`: a second official or government source
//        (a county or city parcel record, the parish's own site; never an aggregator, never
//        the first source's site) that a person opened and that names the new number as the
//        church. Without one it is skipped: "number changed: needs a second source";
//     2. snapshots the row into PublishedContentVersion (reason "parish-verification"), as
//        every protected update does (content-protection.ts), and bumps its version;
//     3. merges the confirmed values and the names of the confirmed fields into the payload,
//        with the address key and subtitle the application computes;
//     4. records each confirmed field in the internal ParishFieldVerification table (source
//        page and date, and the second source for the street; never public), and the source
//        with its counts in ParishSource.
//
// Rows that no longer match are skipped and counted.
//
// Plain JavaScript + @prisma/client so it runs in the slim standalone runtime (no tsx).
// It never fails the deploy: an error is logged and the server still starts.
//
//   node scripts/apply-parish-verifications.js [--dry-run] [--dir=prisma/data/parish-verifications]
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_DIR = path.join(__dirname, "..", "prisma", "data", "parish-verifications");
const LOCK_TIMEOUT_MS = 3000;
const STATEMENT_TIMEOUT_MS = 10000;
/** The whole run's ceiling: past it the loader logs and exits 0 so the server starts. */
const WALL_CLOCK_MS = Number(process.env.PARISH_VERIFICATIONS_MAX_MS || 60000);

/** Every data file under the directory, sorted, as parsed JSON. */
function readDataFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (d) => {
    for (const name of fs.readdirSync(d).sort()) {
      const full = path.join(d, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".json"))
        out.push({ file: full, data: JSON.parse(fs.readFileSync(full, "utf8")) });
    }
  };
  walk(dir);
  return out;
}

const same = (a, b) => (a === undefined ? null : a) === (b === undefined ? null : b);
const idFor = (prefix, text) => prefix + crypto.createHash("md5").update(text).digest("hex");

/**
 * Directories and listings that are not a parish's own site, so never a second source
 * (src/lib/parish-verification/text.ts AGGREGATORS; a test holds the two lists equal).
 */
const AGGREGATORS = [
  "catholicmasses.org",
  "masstimes.org",
  "catholicmasstime.org",
  "discovermass.com",
  "gcatholic.org",
  "thecatholicdirectory.com",
  "catholicdirectory.org",
  "yelp.com",
  "google.com",
  "goo.gl",
  "mapquest.com",
  "yellowpages.com",
  "churchfinder.com",
  "faithstreet.com",
  "usccb.org",
];

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * The house number a street line starts with ("45-14 245th Street" → "45-14"), or null
 * ("2nd Street" has none). As text.ts hasHouseNumber; a test holds the two equal.
 */
function houseNumberOf(street) {
  if (typeof street !== "string") return null;
  const line = street.trim();
  if (/^\d+(?:st|nd|rd|th)\b/i.test(line)) return null;
  const m = /^([A-Z]?-?\d+[A-Z]?(?:-\d+)?)\s/i.exec(line);
  return m ? m[1].toLowerCase() : null;
}

/** True when an official street gives another house number than ours (text.ts). */
function houseNumberChanged(ours, official) {
  const a = houseNumberOf(ours);
  const b = houseNumberOf(official);
  return a !== null && b !== null && a !== b;
}

/**
 * A row's second source when the loader may take it, else null: a page a person opened
 * (url + what it says), on another site than the first source, and not an aggregator's.
 */
function secondSourceOf(row) {
  const s = row.secondSource;
  if (!s || typeof s !== "object") return null;
  if (typeof s.url !== "string" || !/^https?:\/\//i.test(s.url)) return null;
  if (typeof s.excerpt !== "string" || s.excerpt.trim().length < 20) return null;
  const host = hostOf(s.url);
  if (!host || host === hostOf(row.sourceUrl)) return null;
  if (AGGREGATORS.some((d) => host === d || host.endsWith(`.${d}`))) return null;
  return { url: s.url, excerpt: s.excerpt.trim() };
}

/**
 * Why a row that gives another house number on our street may not apply yet, or null.
 * The directory's number is often the rectory's, the office's or the school's (review
 * 2026-12-05: 10 of 17 were), so a second source must name it as the church.
 */
function numberChangeReason(row) {
  const flagged = Array.isArray(row.flags) && row.flags.includes("number-changed");
  const changed =
    flagged || houseNumberChanged(row.expect && row.expect.address, row.set && row.set.address);
  return changed && !secondSourceOf(row) ? "number changed: needs a second source" : null;
}

/**
 * True when an official source has confirmed a field of this listing. Every confirmed field
 * counts but "website", which the Admin Worker may confirm on its own when the parish's
 * site shows the parish's address (src/lib/admin-worker/parish-website-match.ts;
 * `officiallyConfirmedFields` in parish-confirmed.ts keeps the same rule, and a test holds
 * them equal). A "verifiedFields" that is present but not a list counts, as the
 * migrations' `payload ? 'verifiedFields'` guard did.
 */
function officiallyVerified(payload) {
  if (!Object.prototype.hasOwnProperty.call(payload, "verifiedFields")) return false;
  const list = payload.verifiedFields;
  if (!Array.isArray(list)) return true;
  return list.some((field) => field !== "website");
}

/** The listing's confirmed fields kept beside a file's: today only a worker-confirmed website. */
function keptConfirmedFields(payload, fields) {
  const list = Array.isArray(payload.verifiedFields) ? payload.verifiedFields : [];
  return [...new Set([...fields, ...list.filter((f) => typeof f === "string")])];
}

/**
 * Why the live row may not take this file's values, or null when it may.
 * `live` is { contentType, slug, isPublished, payload }.
 */
function skipReason(live, row) {
  if (!live) return "missing";
  if (live.contentType !== "PARISH") return "not a parish";
  if (live.slug !== row.slug) return "slug changed";
  if (!live.isPublished) return "unpublished";
  const payload = live.payload && typeof live.payload === "object" ? live.payload : {};
  if (officiallyVerified(payload)) return "already verified";
  if (
    !same(payload.address, row.expect.address) ||
    !same(payload.postalCode, row.expect.postalCode)
  ) {
    return "address changed since read";
  }
  return numberChangeReason(row);
}

async function applyRow(prisma, source, row, { dryRun }) {
  return prisma.$transaction(
    async (tx) => {
      // Bounded: a row another session holds is skipped quickly ("error: … lock timeout"),
      // never waited on, so the server's start (and Railway's healthcheck) is not delayed.
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      const [live] = await tx.$queryRawUnsafe(
        `SELECT "id", "contentType"::text AS "contentType", "slug", "isPublished", "payload",
              "title", "subtitle", "version", "contentChecksum"
         FROM "PublishedContent" WHERE "id" = $1 ${dryRun ? "" : "FOR UPDATE"}`,
        row.id,
      );
      const reason = skipReason(live, row);
      if (reason) return { applied: false, reason };
      if (dryRun) return { applied: false, reason: "dry run: would apply" };
      const second = secondSourceOf(row);

      await tx.$executeRawUnsafe(
        `INSERT INTO "PublishedContentVersion"
         ("id", "publishedContentId", "contentType", "slug", "version", "title", "subtitle",
          "payload", "contentChecksum", "changeSummary", "reason", "changeKind", "qualityScore",
          "evidenceCount", "createdAt")
       VALUES ($1, $2, 'PARISH', $3, $4, $5, $6, $7::jsonb, $8, $9, 'parish-verification',
               'replace', 1, 1, CURRENT_TIMESTAMP)`,
        idFor("pcv_", `${live.id}:${live.version}:${source.key}`),
        live.id,
        live.slug,
        live.version,
        live.title,
        live.subtitle,
        JSON.stringify(live.payload),
        live.contentChecksum,
        `verify: ${row.verifiedFields.join(",")} from ${source.key}` +
          (second ? ` and ${hostOf(second.url)}` : ""),
      );
      await tx.$executeRawUnsafe(
        `UPDATE "PublishedContent"
          SET "payload" = "payload" || $2::jsonb,
              "addressKey" = $3,
              "subtitle" = $4,
              "contentChecksum" = NULL,
              "version" = "version" + 1,
              "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = $1`,
        row.id,
        JSON.stringify({
          ...row.set,
          verifiedFields: keptConfirmedFields(live.payload || {}, row.verifiedFields),
        }),
        row.addressKey,
        row.subtitle,
      );
      for (const field of row.verifiedFields) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ParishFieldVerification"
           ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId",
            "checkedAt", "evidenceExcerpt", "method", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4::jsonb, 'confirmed', $5, $6, $7, $8::timestamp, $9, 'scrape',
                 CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT ("contentId", "field") DO UPDATE
           SET "value" = EXCLUDED."value", "verdict" = 'confirmed', "sourceKind" = EXCLUDED."sourceKind",
               "sourceUrl" = EXCLUDED."sourceUrl", "officialId" = EXCLUDED."officialId",
               "checkedAt" = EXCLUDED."checkedAt", "evidenceExcerpt" = EXCLUDED."evidenceExcerpt",
               "method" = 'scrape', "updatedAt" = CURRENT_TIMESTAMP
         WHERE "ParishFieldVerification"."method" = 'address-match'`,
          idFor("pfv_", `${row.id}:${field}`),
          row.id,
          field,
          JSON.stringify(row.set[field]),
          source.kind,
          row.sourceUrl,
          row.officialId,
          `${source.readOn} 12:00:00`,
          // The street's second source (a changed house number), kept with its check.
          field === "address" && second ? `Second source: ${second.url} (${second.excerpt})` : null,
        );
      }
      return { applied: true, reason: "applied" };
    },
    { maxWait: 5000, timeout: STATEMENT_TIMEOUT_MS + 5000 },
  );
}

async function recordSource(prisma, source, counts) {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ParishSource"
       ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl", "termsStatus",
        "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes", "createdAt",
        "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::timestamp, $12, $13, $14,
             CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT ("key") DO UPDATE SET "matchedCount" = EXCLUDED."matchedCount",
       "recordCount" = EXCLUDED."recordCount", "lastRunAt" = EXCLUDED."lastRunAt",
       "updatedAt" = CURRENT_TIMESTAMP`,
    idFor("psrc_", source.key),
    source.key,
    source.countryCode,
    source.jurisdiction,
    source.kind,
    source.listUrl,
    source.termsUrl ?? null,
    source.termsStatus ?? "unknown",
    source.robotsOk ?? null,
    source.adapter ?? null,
    `${source.readOn} 12:00:00`,
    source.recordCount ?? 0,
    counts.verifiedTotal,
    source.notes ?? null,
  );
}

/** True when a correction changes or unconfirms any part of the address. */
function correctionTouchesAddress(c) {
  const addressFields = ["address", "postalCode", "city", "state", "country", "countryCode"];
  return (
    addressFields.some((f) => Object.prototype.hasOwnProperty.call(c.restore || {}, f)) ||
    (c.unverify || []).some((f) => f === "address" || f === "postalCode")
  );
}

/** Why a correction may not apply to the live row, or null when it may. */
function correctionSkipReason(live, c) {
  if (!live) return "missing";
  if (live.contentType !== "PARISH") return "not a parish";
  if (live.slug !== c.slug) return "slug changed";
  const payload = live.payload && typeof live.payload === "object" ? live.payload : {};
  for (const [key, value] of Object.entries(c.live)) {
    if (!same(payload[key], value)) return "already corrected or changed";
  }
  const confirmed = Array.isArray(payload.verifiedFields) ? payload.verifiedFields : [];
  if (c.unverify.length > 0 && !c.unverify.some((f) => confirmed.includes(f))) {
    return "already corrected or changed";
  }
  return null;
}

/**
 * A correction: put back what a row had before a wrong confirmation (its own `restore`
 * values), only while the live row still holds exactly the wrong value (`live`); drop the
 * fields from verifiedFields; mark their checks unconfirmable. Snapshotted first.
 */
async function applyCorrection(prisma, c, { dryRun }) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      const [live] = await tx.$queryRawUnsafe(
        `SELECT "id", "contentType"::text AS "contentType", "slug", "payload", "title", "subtitle",
                "version", "contentChecksum"
           FROM "PublishedContent" WHERE "id" = $1 ${dryRun ? "" : "FOR UPDATE"}`,
        c.id,
      );
      const reason = correctionSkipReason(live, c);
      if (reason) return { applied: false, reason };
      if (dryRun) return { applied: false, reason: "dry run: would correct" };
      await tx.$executeRawUnsafe(
        `INSERT INTO "PublishedContentVersion"
           ("id", "publishedContentId", "contentType", "slug", "version", "title", "subtitle",
            "payload", "contentChecksum", "changeSummary", "reason", "changeKind", "qualityScore",
            "evidenceCount", "createdAt")
         VALUES ($1, $2, 'PARISH', $3, $4, $5, $6, $7::jsonb, $8, $9, 'parish-verification-correction',
                 'restore', 1, 1, CURRENT_TIMESTAMP)`,
        idFor("pcv_", `${live.id}:${live.version}:correction`),
        live.id,
        live.slug,
        live.version,
        live.title,
        live.subtitle,
        JSON.stringify(live.payload),
        live.contentChecksum,
        `correct: ${c.reason}`,
      );
      const confirmed = (live.payload.verifiedFields || []).filter((f) => !c.unverify.includes(f));
      // The address key is recomputed only when the address itself is corrected; a website
      // or a name correction leaves it (and the listing's place) as it is.
      const touchesAddress = correctionTouchesAddress(c);
      // A corrected name is the row's title too ("Frances", not "Francis").
      const title =
        typeof c.restore.title === "string" && c.restore.title.trim() ? c.restore.title : null;
      await tx.$executeRawUnsafe(
        `UPDATE "PublishedContent"
            SET "payload" = ${touchesAddress ? `("payload" - 'addressKey')` : `"payload"`} || $2::jsonb,
                ${touchesAddress ? `"addressKey" = NULL,` : ""}
                "title" = coalesce($3, "title"),
                "contentChecksum" = NULL,
                "version" = "version" + 1,
                "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = $1`,
        c.id,
        JSON.stringify({ ...c.restore, verifiedFields: confirmed }),
        title,
      );
      await tx.$executeRawUnsafe(
        `UPDATE "ParishFieldVerification"
            SET "verdict" = 'unconfirmable', "evidenceExcerpt" = $3, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "contentId" = $1 AND "field" = ANY($2::text[])`,
        c.id,
        c.unverify,
        c.reason,
      );
      return { applied: true, reason: "corrected" };
    },
    { maxWait: 5000, timeout: STATEMENT_TIMEOUT_MS + 5000 },
  );
}

/** Street words folded, so two sources' lines compare ("S. Wilbur Road" = "South Wilbur Rd"). */
const STREET_WORDS = {
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  northeast: "ne",
  northwest: "nw",
  southeast: "se",
  southwest: "sw",
  street: "st",
  avenue: "ave",
  av: "ave",
  road: "rd",
  drive: "dr",
  boulevard: "blvd",
  lane: "ln",
  place: "pl",
  court: "ct",
  circle: "cir",
  terrace: "ter",
  trail: "trl",
  highway: "hwy",
  parkway: "pkwy",
  saint: "st",
  mount: "mt",
  fort: "ft",
  first: "1st",
  second: "2nd",
  third: "3rd",
  fourth: "4th",
  fifth: "5th",
  sixth: "6th",
  seventh: "7th",
  eighth: "8th",
  ninth: "9th",
  tenth: "10th",
};

/** A street line as its house number and folded words; null without a house number. */
function streetParts(line) {
  const number = houseNumberOf(line);
  if (number === null) return null;
  const words = line
    .trim()
    .replace(/^[A-Z]?-?\d+[A-Z]?(?:-\d+)?\s+/i, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => (Object.prototype.hasOwnProperty.call(STREET_WORDS, w) ? STREET_WORDS[w] : w));
  return { number, words };
}

/**
 * The same building on the same street: the same house number, and the folded street words
 * the same as far as the shorter line goes ("3521 4th St." = "3521 4th Street";
 * "1460 5th Ave E" = "1460 5th Avenue East"; "4027 Wilbur Road" ≠ "4027 S. Wilbur Road").
 */
function sameStreetLine(a, b) {
  const x = streetParts(a);
  const y = streetParts(b);
  if (!x || !y || x.number !== y.number) return false;
  const n = Math.min(x.words.length, y.words.length);
  if (n === 0) return false;
  for (let i = 0; i < n; i++) if (x.words[i] !== y.words[i]) return false;
  return true;
}

/** Two postal codes that do not disagree (a US ZIP+4 is its first five digits). */
function samePostalCode(a, b) {
  const fold = (v) => (typeof v === "string" ? v.toUpperCase().replace(/\s+/g, "") : "");
  const x = fold(a);
  const y = fold(b);
  if (!x || !y) return true; // one side states none: nothing to disagree with
  return /^\d{5}/.test(x) && /^\d{5}/.test(y) ? x.slice(0, 5) === y.slice(0, 5) : x === y;
}

/** True when a live payload is at the street and postal code an official list gives. */
/**
 * The same street with no house number on either side ("North Gower Street"): every word
 * the same, in order (no prefix), and the same postal code stated on both sides. Used only
 * as the guard that a listing is still exactly as it was read (an owner-approved removal of
 * a listing that never had a number); a street with a number is compared by sameStreetLine.
 */
function sameUnnumberedStreet(a, b, postalA, postalB) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (houseNumberOf(a) !== null || houseNumberOf(b) !== null) return false;
  const fold = (line) =>
    line
      .trim()
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .map((w) => (Object.prototype.hasOwnProperty.call(STREET_WORDS, w) ? STREET_WORDS[w] : w))
      .join(" ");
  const x = fold(a);
  const stated = (v) => typeof v === "string" && v.trim() !== "";
  return x !== "" && x === fold(b) && stated(postalA) && stated(postalB);
}

function atOfficialAddress(payload, expected) {
  return (
    Boolean(expected) &&
    (sameStreetLine(payload.address, expected.address) ||
      sameUnnumberedStreet(
        payload.address,
        expected.address,
        payload.postalCode,
        expected.postalCode,
      )) &&
    samePostalCode(payload.postalCode, expected.postalCode)
  );
}

/** Why a removal may not apply to the live row, or null when it may. */
function removalSkipReason(live, r) {
  if (!live) return "missing";
  if (live.contentType !== "PARISH") return "not a parish";
  if (live.slug !== r.slug || live.title !== r.title) return "slug or title changed";
  if (!live.isPublished) return "already removed or unpublished";
  const payload = live.payload && typeof live.payload === "object" ? live.payload : {};
  // A listing confirmed against an official source is never removed by a data file (a
  // website the worker confirmed by its address does not count: an official list of
  // communities not in communion outranks a page showing an address).
  if (officiallyVerified(payload)) return "verified: not removed";
  // Only the listing still at the address the official list gives (`expect`).
  if (!atOfficialAddress(payload, r.expect)) return "not at the official list's address";
  return null;
}

/**
 * Why a listing removed before is not removed again, or null when it never was: the
 * owner restored it (ParishRemoval.restoredAt set; the row is never deleted on a restore),
 * or another path withdrew it and logged it (a duplicate merge, a migration).
 */
function removalLoggedReason(logged) {
  if (!logged) return null;
  return logged.restoredAt ? "restored: kept" : "removal logged before: skipped";
}

/**
 * A removal on official evidence (as migration 0161): back the row up whole, with its
 * checklist item, into ParishRemoval with the evidence; reject the checklist item so no
 * import brings it back; unpublish (never delete). Only while the row is the same
 * published, unverified listing the file names, at the official address, and only if it
 * was never removed before: a listing with a ParishRemoval row (restored by the owner, or
 * withdrawn by another path) is left as it is. A restore sets ParishRemoval.restoredAt
 * and never deletes the ParishRemoval row.
 */
async function applyRemoval(prisma, file, r, { dryRun }) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      const [live] = await tx.$queryRawUnsafe(
        `SELECT "id", "contentType"::text AS "contentType", "slug", "title", "isPublished", "payload"
           FROM "PublishedContent" WHERE "id" = $1 ${dryRun ? "" : "FOR UPDATE"}`,
        r.id,
      );
      const reason = removalSkipReason(live, r);
      if (reason) return { applied: false, reason };
      // Withdrawn once, never again (this loader runs at every start; the files stay).
      const [logged] = await tx.$queryRawUnsafe(
        `SELECT "restoredAt" FROM "ParishRemoval" WHERE "contentId" = $1`,
        r.id,
      );
      const again = removalLoggedReason(logged);
      if (again) return { applied: false, reason: again };
      if (dryRun) return { applied: false, reason: "dry run: would remove" };
      const backedUp = await tx.$executeRawUnsafe(
        `INSERT INTO "ParishRemoval"
           ("id", "contentId", "slug", "title", "reason", "evidenceUrl", "evidenceExcerpt", "backup",
            "removedBy", "removedAt")
         SELECT $1, content."id", content."slug", content."title", $2, $3, $4,
                jsonb_build_object(
                  'publishedContent', to_jsonb(content.*),
                  'checklistItem', (SELECT to_jsonb(item.*) FROM "ChecklistItem" AS item
                                    WHERE item."id" = content."checklistItemId")),
                $5, CURRENT_TIMESTAMP
           FROM "PublishedContent" AS content WHERE content."id" = $6
         ON CONFLICT ("contentId") DO NOTHING`,
        idFor("prm_", r.id),
        r.reason,
        r.evidenceUrl,
        r.evidenceExcerpt,
        `deploy loader: ${file}`,
        r.id,
      );
      // Nothing is withdrawn without its backup: throwing rolls the transaction back.
      if (Number(backedUp) !== 1) throw new Error(`backup not written (${backedUp} rows): kept`);
      await tx.$executeRawUnsafe(
        `UPDATE "ChecklistItem" SET "approvalStatus" = 'REJECTED'::"ChecklistApprovalStatus",
                "rejectedAt" = CURRENT_TIMESTAMP, "rejectedReason" = $2, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = (SELECT "checklistItemId" FROM "PublishedContent" WHERE "id" = $1)
            AND "approvalStatus" <> 'REJECTED'::"ChecklistApprovalStatus"`,
        r.id,
        `Withdrawn (${r.reason}): ${r.evidenceExcerpt}`.slice(0, 500),
      );
      await tx.$executeRawUnsafe(
        `UPDATE "PublishedContent" SET "isPublished" = false, "unpublishedAt" = CURRENT_TIMESTAMP,
                "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = $1`,
        r.id,
      );
      return { applied: true, reason: "removed" };
    },
    { maxWait: 5000, timeout: STATEMENT_TIMEOUT_MS + 5000 },
  );
}

/** Applies every data file; returns per-file counts. */
async function applyParishVerifications(
  prisma,
  { dir = DEFAULT_DIR, dryRun = false, log = console.log } = {},
) {
  const results = [];
  for (const { file, data } of readDataFiles(dir)) {
    const counts = {};
    if (Array.isArray(data.removals)) {
      for (const r of data.removals) {
        let outcome;
        try {
          outcome = await applyRemoval(prisma, path.basename(file), r, { dryRun });
        } catch (err) {
          const message = String(err && err.message);
          outcome = {
            applied: false,
            reason: /lock timeout|55P03/i.test(message)
              ? "locked by another session: skipped"
              : `error: ${message.replace(/\s+/g, " ").slice(-80)}`,
          };
        }
        counts[outcome.reason] = (counts[outcome.reason] || 0) + 1;
      }
      log(`[parish-verifications] ${path.basename(file)}: ${JSON.stringify(counts)}`);
      results.push({ file, counts });
      continue;
    }
    if (Array.isArray(data.corrections)) {
      for (const c of data.corrections) {
        let outcome;
        try {
          outcome = await applyCorrection(prisma, c, { dryRun });
        } catch (err) {
          const message = String(err && err.message);
          outcome = {
            applied: false,
            reason: /lock timeout|55P03/i.test(message)
              ? "locked by another session: skipped"
              : `error: ${message.replace(/\s+/g, " ").slice(-80)}`,
          };
        }
        counts[outcome.reason] = (counts[outcome.reason] || 0) + 1;
      }
      log(`[parish-verifications] ${path.basename(file)}: ${JSON.stringify(counts)}`);
      results.push({ file, counts });
      continue;
    }
    for (const row of data.rows) {
      let outcome;
      try {
        outcome = await applyRow(prisma, data.source, row, { dryRun });
      } catch (err) {
        const message = String(err && err.message);
        outcome = {
          applied: false,
          reason: /lock timeout|could not obtain lock|55P03/i.test(message)
            ? "locked by another session: skipped"
            : /statement timeout|57014/i.test(message)
              ? "statement timeout: skipped"
              : `error: ${message.replace(/\s+/g, " ").slice(-80)}`,
        };
      }
      counts[outcome.reason] = (counts[outcome.reason] || 0) + 1;
    }
    if (!dryRun) {
      try {
        const [{ n }] = await prisma.$queryRawUnsafe(
          `SELECT count(DISTINCT v."contentId")::int AS n FROM "ParishFieldVerification" v
            WHERE v."officialId" LIKE $1`,
          `${data.source.key}:%`,
        );
        await recordSource(prisma, data.source, { verifiedTotal: n });
      } catch (err) {
        log(
          `[parish-verifications] ${path.basename(file)}: source not recorded (${String(err && err.message).slice(0, 80)})`,
        );
      }
    }
    log(`[parish-verifications] ${path.basename(file)}: ${JSON.stringify(counts)}`);
    results.push({ file, counts });
  }
  return results;
}

module.exports = {
  AGGREGATORS,
  applyParishVerifications,
  readDataFiles,
  skipReason,
  houseNumberChanged,
  secondSourceOf,
  correctionSkipReason,
  removalSkipReason,
  removalLoggedReason,
  correctionTouchesAddress,
  atOfficialAddress,
  officiallyVerified,
  keptConfirmedFields,
};

if (require.main === module) {
  const dryRun =
    process.argv.includes("--dry-run") || process.env.PARISH_VERIFICATIONS_DRY_RUN === "1";
  const dirArg = process.argv.find((a) => a.startsWith("--dir="));
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  // Never hold the server's start: whatever is still running after the ceiling is left
  // for the next deploy (every row is its own transaction, so nothing is half-applied).
  const timer = setTimeout(() => {
    console.log(
      `[parish-verifications] stopped after ${WALL_CLOCK_MS} ms; the rest waits for the next deploy`,
    );
    process.exit(0);
  }, WALL_CLOCK_MS);
  timer.unref();
  applyParishVerifications(prisma, {
    dir: dirArg ? dirArg.slice("--dir=".length) : DEFAULT_DIR,
    dryRun,
  })
    .catch((err) => console.log(`[parish-verifications] skipped: ${err && err.message}`))
    .finally(() => prisma.$disconnect().finally(() => process.exit(0)));
}
