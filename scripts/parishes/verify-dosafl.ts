#!/usr/bin/env tsx
/**
 * Verify the Diocese of St. Augustine's parishes against its own directory (owner item 10).
 *
 *   tsx scripts/parishes/verify-dosafl.ts --out=<dir> [--fetch] [--production]
 *
 * --fetch       reads https://dosafl.com/parishes/ and every parish page (one request every
 *               2 s) into <dir>/dosafl-official.json; without it the saved file is reused.
 * --production  reads the published parish rows of north-east Florida from production,
 *               READ-ONLY, through scripts/desktop-app/railway-public-db-url.mjs (in-process;
 *               the URL is never printed). Without it, DATABASE_URL is used.
 *
 * Writes <dir>/dosafl-report.json (matched / ambiguous / unmatched) and
 * <dir>/dosafl-migration.sql: guarded, re-runnable updates for the matched rows only (each
 * matched by id + slug + its current address and postal code, and only while it has no
 * verifiedFields yet), plus their ParishFieldVerification rows. Nothing is written to any
 * database by this script.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

import { parishAddressKeyForPayload } from "../../src/lib/admin-worker/parish-address";
import { generateContentSubtitle } from "../../src/lib/content-shared/content-subtitle";
import {
  DOSAFL_SOURCE,
  dosaflLastPage,
  dosaflParishLinks,
  parseDosaflParish,
} from "../../src/lib/parish-verification/dosafl";
import {
  matchOfficialRecords,
  type DirectoryParishRow,
  type OfficialParishRecord,
} from "../../src/lib/parish-verification/match";

const UA = "ViaFideiBot/1.0 (+https://etviafidei.com/sources)";
const arg = (name: string) =>
  process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.split("=")[1] ?? null;
const has = (name: string) => process.argv.includes(`--${name}`);

const outDir = arg("out");
if (!outDir) throw new Error("--out=<dir> is required");
mkdirSync(outDir, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow" });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function fetchOfficial(): Promise<OfficialParishRecord[]> {
  const first = await get(`${DOSAFL_SOURCE.listUrl}?parish_query_paged=1`);
  const links = new Set(dosaflParishLinks(first));
  const last = dosaflLastPage(first);
  for (let page = 2; page <= Math.min(last, 20); page++) {
    await sleep(2000);
    for (const l of dosaflParishLinks(
      await get(`${DOSAFL_SOURCE.listUrl}?parish_query_paged=${page}`),
    ))
      links.add(l);
  }
  const records: OfficialParishRecord[] = [];
  for (const url of [...links].sort()) {
    await sleep(2000);
    try {
      const rec = parseDosaflParish(await get(url), url);
      if (rec) records.push(rec);
      else console.log(`no address on ${url}`);
    } catch (e) {
      console.log(`skipped ${url}: ${(e as Error).message}`);
    }
  }
  console.log(`${links.size} pages, ${records.length} records`);
  return records;
}

function productionUrl(): string {
  const helper = path.join(__dirname, "..", "desktop-app", "railway-public-db-url.mjs");
  const out = execFileSync(process.execPath, [helper], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    cwd: process.env.RAILWAY_LINKED_DIR ?? process.cwd(),
  });
  const found = out
    .trim()
    .split("\n")
    .map((l) => {
      try {
        return JSON.parse(l) as { publicDbUrl?: string };
      } catch {
        return null;
      }
    })
    .find((v) => v?.publicDbUrl);
  if (!found?.publicDbUrl) throw new Error("could not resolve the Railway project");
  return found.publicDbUrl;
}

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
const qj = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const nullable = (v: unknown) => (typeof v === "string" ? q(v) : "NULL");

async function main() {
  const officialFile = path.join(outDir!, "dosafl-official.json");
  const officials: OfficialParishRecord[] =
    has("fetch") || !existsSync(officialFile)
      ? await fetchOfficial()
      : (JSON.parse(readFileSync(officialFile, "utf8")) as OfficialParishRecord[]);
  writeFileSync(officialFile, JSON.stringify(officials, null, 2));

  const prisma = new PrismaClient(
    has("production") ? { datasources: { db: { url: productionUrl() } } } : undefined,
  );
  let rows: DirectoryParishRow[];
  try {
    // Read-only: one SELECT of the published parishes in a box around the diocese.
    await prisma.$executeRawUnsafe("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
    rows = await prisma.$queryRawUnsafe<DirectoryParishRow[]>(
      `SELECT "id", "slug", "title", "payload" FROM "PublishedContent"
       WHERE "contentType" = 'PARISH' AND "isPublished"
         AND "latitude" BETWEEN 28.6 AND 31.2 AND "longitude" BETWEEN -84.0 AND -80.7`,
    );
  } finally {
    await prisma.$disconnect();
  }
  console.log(`${rows.length} directory rows in the area`);

  const verdicts = matchOfficialRecords(officials, rows);
  const summary = { matched: 0, ambiguous: 0, unmatched: 0 };
  for (const v of verdicts) summary[v.kind] += 1;
  writeFileSync(
    path.join(outDir!, "dosafl-report.json"),
    JSON.stringify(
      {
        summary,
        verdicts: verdicts.map((v) =>
          v.kind === "matched"
            ? {
                kind: v.kind,
                official: v.official,
                slug: v.row.slug,
                id: v.row.id,
                signals: v.signals,
                was: {
                  address: v.row.payload.address ?? null,
                  postalCode: v.row.payload.postalCode ?? null,
                },
              }
            : v.kind === "ambiguous"
              ? {
                  kind: v.kind,
                  official: v.official,
                  reason: v.reason,
                  candidates: v.candidates.map((c) => ({
                    slug: c.slug,
                    city: c.payload.city ?? null,
                  })),
                }
              : v,
        ),
      },
      null,
      2,
    ),
  );

  const sql: string[] = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const v of verdicts) {
    if (v.kind !== "matched") continue;
    const o = v.official;
    const set: Record<string, unknown> = {
      address: o.street,
      postalCode: o.postalCode,
      diocese: o.diocese,
      ...(o.phone ? { phone: o.phone } : {}),
      ...(o.email ? { email: o.email } : {}),
      ...(o.website ? { website: o.website } : {}),
      ...(v.row.payload.city ? {} : { city: o.city }),
      ...(v.row.payload.countryCode ? {} : { countryCode: "US", country: "United States" }),
    };
    const confirmed = ["address", "postalCode", "diocese", "phone", "email", "website"].filter(
      (k) => k in set,
    );
    const merged = { ...v.row.payload, ...set };
    const key = parishAddressKeyForPayload(merged);
    const subtitle = generateContentSubtitle({
      contentType: "PARISH",
      title: v.row.title,
      fields: merged,
    });
    sql.push(
      `-- ${v.row.slug} = ${o.sourceUrl} (${v.signals.join("+")})
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || ${qj({ ...set, verifiedFields: confirmed })},
    "addressKey" = ${q(key)},
    "subtitle" = ${q(subtitle)},
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = ${q(v.row.id)}
  AND content."slug" = ${q(v.row.slug)}
  AND (content."payload"->>'address') IS NOT DISTINCT FROM ${nullable(v.row.payload.address)}
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM ${nullable(v.row.payload.postalCode)}
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', ${q(o.sourceUrl)}, ${q(o.officialId)}, TIMESTAMP '${today} 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ${confirmed.map((k) => `(${q(k)}, ${qj(set[k])})`).join(", ")}) AS checks(field, value)
WHERE content."id" = ${q(v.row.id)} AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;`,
    );
  }
  sql.push(`INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5(${q(DOSAFL_SOURCE.key)}), ${q(DOSAFL_SOURCE.key)}, 'US', ${q(DOSAFL_SOURCE.jurisdiction)},
  'diocese', ${q(DOSAFL_SOURCE.listUrl)}, ${q(DOSAFL_SOURCE.termsUrl)}, 'ok', true,
  'src/lib/parish-verification/dosafl.ts', TIMESTAMP '${today} 12:00:00', ${officials.length}, ${summary.matched},
  'robots.txt allows all user agents but named AI crawlers; Content-Signal search=yes, ai-train=no, use=reference. Used to check listed facts only, by script, 1 request per 2 s.')
ON CONFLICT ("key") DO NOTHING;`);
  writeFileSync(path.join(outDir!, "dosafl-migration.sql"), sql.join("\n\n") + "\n");
  console.log(JSON.stringify(summary));
}

void main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
