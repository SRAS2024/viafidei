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
 * Why the live row may not take this file's values, or null when it may.
 * `live` is { contentType, slug, isPublished, payload }.
 */
function skipReason(live, row) {
  if (!live) return "missing";
  if (live.contentType !== "PARISH") return "not a parish";
  if (live.slug !== row.slug) return "slug changed";
  if (!live.isPublished) return "unpublished";
  const payload = live.payload && typeof live.payload === "object" ? live.payload : {};
  // Present at all (even null) counts, as the migrations' `payload ? 'verifiedFields'` guard.
  if (Object.prototype.hasOwnProperty.call(payload, "verifiedFields")) return "already verified";
  if (
    !same(payload.address, row.expect.address) ||
    !same(payload.postalCode, row.expect.postalCode)
  ) {
    return "address changed since read";
  }
  return null;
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
      await tx.$executeRawUnsafe(
        `UPDATE "PublishedContent"
            SET "payload" = ("payload" - 'addressKey') || $2::jsonb,
                "addressKey" = NULL,
                "contentChecksum" = NULL,
                "version" = "version" + 1,
                "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = $1`,
        c.id,
        JSON.stringify({ ...c.restore, verifiedFields: confirmed }),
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

/** Why a removal may not apply to the live row, or null when it may. */
function removalSkipReason(live, r) {
  if (!live) return "missing";
  if (live.contentType !== "PARISH") return "not a parish";
  if (live.slug !== r.slug || live.title !== r.title) return "slug or title changed";
  if (!live.isPublished) return "already removed or unpublished";
  const payload = live.payload && typeof live.payload === "object" ? live.payload : {};
  // A listing confirmed against an official source is never removed by a data file.
  if (Object.prototype.hasOwnProperty.call(payload, "verifiedFields"))
    return "verified: not removed";
  return null;
}

/**
 * A removal on official evidence (as migration 0161): back the row up whole, with its
 * checklist item, into ParishRemoval with the evidence; reject the checklist item so no
 * import brings it back; unpublish (never delete). Only while the row is the same
 * published, unverified listing the file names.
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
      if (dryRun) return { applied: false, reason: "dry run: would remove" };
      await tx.$executeRawUnsafe(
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
  applyParishVerifications,
  readDataFiles,
  skipReason,
  correctionSkipReason,
  removalSkipReason,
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
