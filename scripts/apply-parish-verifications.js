#!/usr/bin/env node
/* eslint-disable */
// Parish verification loader (owner item 10). Runs at deploy, after `prisma migrate deploy`
// and the database validator (scripts/start.sh), and by hand with --dry-run.
//
// Each file in prisma/data/parish-verifications/<country>/<source>.json holds what an
// official source (a diocese's own directory) confirms for the directory's rows, as
// produced by scripts/parishes/verify-diocese.ts:
//   { "source": { key, countryCode, jurisdiction, kind, listUrl, termsUrl, termsStatus,
//                 robotsOk, adapter, notes, readOn },
//     "rows": [ { id, slug, expect: { address, postalCode }, set: { ...confirmed values },
//                 verifiedFields: [...], addressKey, subtitle, sourceUrl, officialId } ] }
//
// For each row, in its own transaction, it:
//   1. locks the live row and applies NOTHING unless it is still the same parish in the same
//      state the file was made from: same id and slug, published, the street and postal code
//      exactly as read then (`expect`), and no "verifiedFields" yet (so it never overwrites
//      a confirmation, and a second run changes nothing);
//   2. snapshots the row into PublishedContentVersion (reason "parish-verification"), as
//      every protected update does (content-protection.ts), and bumps its version;
//   3. merges the confirmed values and the names of the confirmed fields into the payload,
//      with the address key and subtitle the application computes;
//   4. records each confirmed field in the internal ParishFieldVerification table (source
//      page and date; never public), and the source with its counts in ParishSource.
// Rows that no longer match are skipped and counted. It never deletes or unpublishes
// anything (removals ship as migrations with ParishRemoval backups, e.g. 0161).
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
 * Why the live row may not take this file's values, or null when it may.
 * `live` is { contentType, slug, isPublished, payload }.
 */
function skipReason(live, row) {
  if (!live) return "missing";
  if (live.contentType !== "PARISH") return "not a parish";
  if (live.slug !== row.slug) return "slug changed";
  if (!live.isPublished) return "unpublished";
  const payload = live.payload && typeof live.payload === "object" ? live.payload : {};
  if (Array.isArray(payload.verifiedFields)) return "already verified";
  if (
    !same(payload.address, row.expect.address) ||
    !same(payload.postalCode, row.expect.postalCode)
  ) {
    return "address changed since read";
  }
  return null;
}

async function applyRow(prisma, source, row, { dryRun }) {
  return prisma.$transaction(async (tx) => {
    const [live] = await tx.$queryRawUnsafe(
      `SELECT "id", "contentType"::text AS "contentType", "slug", "isPublished", "payload",
              "title", "subtitle", "version", "contentChecksum"
         FROM "PublishedContent" WHERE "id" = $1 FOR UPDATE`,
      row.id,
    );
    const reason = skipReason(live, row);
    if (reason) return { applied: false, reason };
    if (dryRun) return { applied: false, reason: "dry run: would apply" };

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
      `verify: ${row.verifiedFields.join(",")} from ${source.key}`,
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
      JSON.stringify({ ...row.set, verifiedFields: row.verifiedFields }),
      row.addressKey,
      row.subtitle,
    );
    for (const field of row.verifiedFields) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "ParishFieldVerification"
           ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId",
            "checkedAt", "method", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4::jsonb, 'confirmed', $5, $6, $7, $8::timestamp, 'scrape',
                 CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT ("contentId", "field") DO NOTHING`,
        idFor("pfv_", `${row.id}:${field}`),
        row.id,
        field,
        JSON.stringify(row.set[field]),
        source.kind,
        row.sourceUrl,
        row.officialId,
        `${source.readOn} 12:00:00`,
      );
    }
    return { applied: true, reason: "applied" };
  });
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

/** Applies every data file; returns per-file counts. */
async function applyParishVerifications(
  prisma,
  { dir = DEFAULT_DIR, dryRun = false, log = console.log } = {},
) {
  const results = [];
  for (const { file, data } of readDataFiles(dir)) {
    const counts = {};
    for (const row of data.rows) {
      let outcome;
      try {
        outcome = await applyRow(prisma, data.source, row, { dryRun });
      } catch (err) {
        outcome = { applied: false, reason: `error: ${String(err && err.message).slice(0, 80)}` };
      }
      counts[outcome.reason] = (counts[outcome.reason] || 0) + 1;
    }
    if (!dryRun) {
      const [{ n }] = await prisma.$queryRawUnsafe(
        `SELECT count(DISTINCT v."contentId")::int AS n FROM "ParishFieldVerification" v
          WHERE v."officialId" LIKE $1`,
        `${data.source.key}:%`,
      );
      await recordSource(prisma, data.source, { verifiedTotal: n }).catch(() => undefined);
    }
    log(`[parish-verifications] ${path.basename(file)}: ${JSON.stringify(counts)}`);
    results.push({ file, counts });
  }
  return results;
}

module.exports = { applyParishVerifications, readDataFiles, skipReason };

if (require.main === module) {
  const dryRun =
    process.argv.includes("--dry-run") || process.env.PARISH_VERIFICATIONS_DRY_RUN === "1";
  const dirArg = process.argv.find((a) => a.startsWith("--dir="));
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  applyParishVerifications(prisma, {
    dir: dirArg ? dirArg.slice("--dir=".length) : DEFAULT_DIR,
    dryRun,
  })
    .catch((err) => console.log(`[parish-verifications] skipped: ${err && err.message}`))
    .finally(() => prisma.$disconnect().finally(() => process.exit(0)));
}
