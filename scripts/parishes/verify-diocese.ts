#!/usr/bin/env tsx
/**
 * Verify a diocese's parishes against its own directory (owner item 10).
 *
 *   tsx scripts/parishes/verify-diocese.ts --source=<key> --out=<dir> [--fetch] [--geocode] [--production]
 *
 * Sources: "us-diocese-st-augustine" (dosafl.com, one page per parish) and every
 * Diocesan-platform diocese in DPI_GIS_SOURCES (one finder page with every parish).
 *
 * --fetch       reads the source (one request every 2 s) into <dir>/<key>-official.json;
 *               without it the saved file is reused.
 * --geocode     adds the US Census Geocoder's position of each official address that has none.
 * --production  reads the published parish rows of north-east Florida from production,
 *               READ-ONLY, through scripts/desktop-app/railway-public-db-url.mjs (in-process;
 *               the URL is never printed). Without it, DATABASE_URL is used.
 *
 * Writes <dir>/<key>-report.json (matched / ambiguous / unmatched),
 * <dir>/<key>-migration.sql: guarded, re-runnable updates for the matched rows only (each
 * matched by id + slug + its current address and postal code, and only while it has no
 * verifiedFields yet), plus their ParishFieldVerification rows, and <dir>/<key>.json, the
 * data file scripts/apply-parish-verifications.js applies at deploy. A row that gives another
 * house number on the street we hold is written flagged ("number-changed") and left out of
 * the SQL: the loader holds it until a person adds a second official source (`secondSource`)
 * naming that number as the church. Nothing is written to any database by this script.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

import { parishAddressKeyForPayload } from "../../src/lib/admin-worker/parish-address";
import { generateContentSubtitle } from "../../src/lib/content-shared/content-subtitle";
import {
  DOSAFL_SOURCE,
  EASTERN_CHURCH_NAME,
  dosaflParishLinks,
  parseDosaflParish,
} from "../../src/lib/parish-verification/dosafl";
import { DPI_GIS_SOURCES, parseDiocesanParishes } from "../../src/lib/parish-verification/dpi-gis";
import { KML_SOURCES, kmlUrl, parseKmlPlacemarks } from "../../src/lib/parish-verification/kml";
import {
  ARCHPHILA_SOURCE,
  archphilaChurchLinks,
  parseArchphilaParish,
} from "../../src/lib/parish-verification/archphila";
import {
  ADW_SOURCE,
  PF_ITEMS_SOURCES,
  parseAdwListing,
  parsePfItems,
  splitStreetFromTown,
} from "../../src/lib/parish-verification/pf-items";
import {
  JSON_LOCATIONS_SOURCES,
  GMW_SOURCES,
  LEAFLET_SOURCES,
  PSL_SOURCES,
  WPGMP_SOURCES,
  parseGmwLocations,
  parseLeafletFeatures,
  parseJsonLocations,
  parsePslParishes,
  parseWpgmpPlaces,
} from "../../src/lib/parish-verification/json-locations";
import {
  NOT_A_PARISH_NAME,
  WPSL_SOURCES,
  parseWpslStores,
  wpslSearchUrls,
} from "../../src/lib/parish-verification/wpsl";
import {
  cleanPhone,
  decodeHtmlEntities,
  houseNumberChanged,
  isAggregatorSite,
  mayReplaceStreet,
  pageNamesParish,
  storedStreetLine,
} from "../../src/lib/parish-verification/text";
import {
  matchOfficialRecords,
  type DirectoryParishRow,
  type OfficialParishRecord,
} from "../../src/lib/parish-verification/match";

const SOURCE_NOTES_BY_KEY: Record<string, string> = {
  "us-diocese-st-augustine":
    "robots.txt allows all user agents but named AI crawlers; Content-Signal search=yes, ai-train=no, use=reference. Used to check listed facts only, by script, 1 request per 2 s.",
  "us-diocese-st-petersburg":
    "robots.txt disallows nothing (read 2026-11-28). The public parish list page is read once, by script, to check listed facts.",
  "us-diocese-venice":
    "robots.txt disallows only /wp-content/uploads/wpforms/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
  "us-diocese-scranton":
    "robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
  "us-diocese-wilmington":
    "robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
  "us-archdiocese-hartford":
    "robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
  "us-archdiocese-baltimore":
    "robots.txt disallows only calendar views (read 2026-11-28). The public parish finder's own JSON feed (WP Store Locator) is read by script, one request every 2 s, to check listed facts.",
  "us-diocese-buffalo":
    "robots.txt disallows only a plugin file (read 2026-11-28). The public parish finder's own JSON feed (WP Store Locator) is read by script, one request every 2 s, to check listed facts.",
  "us-archdiocese-new-york":
    "robots.txt disallows only /cpresources/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
  "us-diocese-cleveland":
    "robots.txt allows all with Crawl-delay 3 (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
  "us-diocese-tyler":
    "robots.txt disallows only a forms upload folder (read 2026-11-28). The public parishes page (its map plugin's data) is read once, by script, to check listed facts.",
  "us-diocese-wichita":
    "No robots.txt (the address serves the site's page; read 2026-11-28). The public find-a-parish page is read once, by script, to check listed facts.",
  "us-diocese-kansas-city-st-joseph":
    "robots.txt allows all with Content-Signal search=yes, ai-train=no, use=reference (read 2026-11-28). The public parishes page is read once, by script, to check listed facts (no training).",
  "us-diocese-gaylord":
    "robots.txt read 2026-11-29 (standard Drupal paths only). The public find-a-parish map page is read once, by script, to check listed facts.",
  "us-diocese-gary":
    "robots.txt read 2026-11-29 (standard Drupal paths only). The public find-a-church map page is read once, by script, to check listed facts.",
  "us-archdiocese-washington":
    "robots.txt disallows only two upload folders (read 2026-11-29). The public parish directory page is read once, by script, to check listed facts.",
  "us-archdiocese-san-antonio":
    "The parishes page embeds a Google My Maps map; its KML export is read once (google.com robots.txt allows /maps/d/), by script, to check listed facts.",
  "us-diocese-brooklyn":
    "The parishes page embeds a Google My Maps map; its KML export is read once (google.com robots.txt allows /maps/d/), by script, to check listed facts.",
  "us-archdiocese-philadelphia":
    "robots.txt carries only the content-signal preamble, no directives (read 2026-12-04). The finder's ArcGIS web map and each parish page are read once, by script, one request every 2 s, to check listed facts.",
  "us-diocese-orlando":
    "robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.",
};
const UA = "ViaFideiBot/1.0 (+https://etviafidei.com/sources)";
const arg = (name: string) =>
  process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.split("=")[1] ?? null;
const has = (name: string) => process.argv.includes(`--${name}`);

const outDir = arg("out");
if (!outDir) throw new Error("--out=<dir> is required");
const sourceKey = arg("source") ?? DOSAFL_SOURCE.key;
const dpi = DPI_GIS_SOURCES[sourceKey];
const wpsl = WPSL_SOURCES[sourceKey];
const pf = PF_ITEMS_SOURCES[sourceKey];
const jl = JSON_LOCATIONS_SOURCES[sourceKey];
const gmp = WPGMP_SOURCES[sourceKey];
const psl = PSL_SOURCES[sourceKey];
const gmw = GMW_SOURCES[sourceKey];
const leaf = LEAFLET_SOURCES[sourceKey];
const adw = sourceKey === ADW_SOURCE.key ? ADW_SOURCE : null;
const kml = KML_SOURCES[sourceKey];
const phila = sourceKey === ARCHPHILA_SOURCE.key ? ARCHPHILA_SOURCE : null;
if (
  !dpi &&
  !wpsl &&
  !pf &&
  !jl &&
  !gmp &&
  !psl &&
  !gmw &&
  !leaf &&
  !adw &&
  !kml &&
  !phila &&
  sourceKey !== DOSAFL_SOURCE.key
)
  throw new Error(`unknown --source=${sourceKey}`);
const SOURCE_NOTES = SOURCE_NOTES_BY_KEY[sourceKey] ?? "terms not recorded";
const SOURCE = phila
  ? { ...phila, kind: "diocese", adapter: "src/lib/parish-verification/archphila.ts" }
  : kml
    ? { ...kml, kind: "diocese", adapter: "src/lib/parish-verification/kml.ts" }
    : adw
      ? { ...adw, kind: "diocese", adapter: "src/lib/parish-verification/pf-items.ts" }
      : leaf
        ? { ...leaf, kind: "diocese", adapter: "src/lib/parish-verification/json-locations.ts" }
        : gmw
          ? { ...gmw, kind: "diocese", adapter: "src/lib/parish-verification/json-locations.ts" }
          : psl
            ? { ...psl, kind: "diocese", adapter: "src/lib/parish-verification/json-locations.ts" }
            : gmp
              ? {
                  ...gmp,
                  kind: "diocese",
                  adapter: "src/lib/parish-verification/json-locations.ts",
                }
              : jl
                ? {
                    ...jl,
                    kind: "diocese",
                    adapter: "src/lib/parish-verification/json-locations.ts",
                  }
                : pf
                  ? { ...pf, kind: "diocese", adapter: "src/lib/parish-verification/pf-items.ts" }
                  : wpsl
                    ? { ...wpsl, kind: "diocese", adapter: "src/lib/parish-verification/wpsl.ts" }
                    : dpi
                      ? {
                          ...dpi,
                          kind: "diocese",
                          adapter: "src/lib/parish-verification/dpi-gis.ts",
                        }
                      : {
                          ...DOSAFL_SOURCE,
                          stateCode: "FL",
                          adapter: "src/lib/parish-verification/dosafl.ts",
                          box: { minLat: 28.6, maxLat: 31.2, minLon: -84.0, maxLon: -80.7 },
                        };
mkdirSync(outDir, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow" });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function fetchOfficial(): Promise<OfficialParishRecord[]> {
  if (phila) {
    const links = archphilaChurchLinks(JSON.parse(await get(phila.webMapUrl)));
    const records: OfficialParishRecord[] = [];
    for (const link of links) {
      await sleep(2000);
      try {
        const rec = parseArchphilaParish(await get(link.url), link);
        if (rec) records.push(rec);
      } catch (e) {
        console.log(`skipped ${link.url}: ${(e as Error).message}`);
      }
    }
    console.log(`${links.length} pages, ${records.length} records`);
    return records;
  }
  if (kml) {
    const records = parseKmlPlacemarks(await get(kmlUrl(kml)), kml);
    console.log(`${records.length} records`);
    return records;
  }
  if (adw) {
    const records = parseAdwListing(await get(adw.listUrl));
    console.log(`${records.length} records`);
    return records;
  }
  if (leaf) {
    const records = parseLeafletFeatures(await get(leaf.listUrl), leaf);
    console.log(`${records.length} records`);
    return records;
  }
  if (gmw) {
    const records = parseGmwLocations(await get(gmw.listUrl), gmw);
    console.log(`${records.length} records`);
    return records;
  }
  if (psl) {
    const records = parsePslParishes(await get(psl.listUrl), psl);
    console.log(`${records.length} records`);
    return records;
  }
  if (gmp) {
    const records = parseWpgmpPlaces(await get(gmp.listUrl), gmp);
    console.log(`${records.length} records`);
    return records;
  }
  if (jl) {
    const records = parseJsonLocations(await get(jl.listUrl), jl);
    console.log(`${records.length} records`);
    return records;
  }
  if (pf) {
    const records = parsePfItems(await get(pf.listUrl), pf);
    console.log(`${records.length} records`);
    return records;
  }
  if (wpsl) {
    const byId = new Map<string, OfficialParishRecord>();
    for (const url of wpslSearchUrls(wpsl)) {
      try {
        for (const r of parseWpslStores(JSON.parse(await get(url)), wpsl))
          byId.set(r.officialId, r);
      } catch (e) {
        console.log(`skipped a search: ${(e as Error).message}`);
      }
      await sleep(2000);
    }
    console.log(`${byId.size} records`);
    return [...byId.values()];
  }
  if (dpi) {
    const records = parseDiocesanParishes(await get(dpi.listUrl), dpi);
    console.log(`${records.length} records`);
    return records;
  }
  // The list links only its neighbouring pages, so page on until a page adds nothing.
  const links = new Set<string>();
  for (let page = 1; page <= 20; page++) {
    if (page > 1) await sleep(2000);
    const found = dosaflParishLinks(
      await get(`${DOSAFL_SOURCE.listUrl}?parish_query_paged=${page}`),
    );
    const before = links.size;
    for (const l of found) links.add(l);
    if (links.size === before) break;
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

/**
 * Each official address's position from the US Census Geocoder (public domain), one
 * request a second; used only to compare with the directory's own point.
 */
async function geocode(records: OfficialParishRecord[]): Promise<void> {
  for (const r of records) {
    if (typeof r.latitude === "number") continue;
    const address = `${r.street}, ${r.city}, ${r.stateCode} ${r.postalCode}`;
    const url =
      "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" +
      encodeURIComponent(address);
    try {
      const body = JSON.parse(await get(url)) as {
        result?: { addressMatches?: Array<{ coordinates: { x: number; y: number } }> };
      };
      const hit = body.result?.addressMatches?.[0]?.coordinates;
      r.latitude = hit ? hit.y : null;
      r.longitude = hit ? hit.x : null;
    } catch {
      r.latitude = null;
      r.longitude = null;
    }
    await sleep(1000);
  }
  console.log(
    `geocoded ${records.filter((r) => typeof r.latitude === "number").length}/${records.length}`,
  );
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
  const officialFile = path.join(outDir!, `${sourceKey}-official.json`);
  const officials: OfficialParishRecord[] =
    has("fetch") || !existsSync(officialFile)
      ? await fetchOfficial()
      : (JSON.parse(readFileSync(officialFile, "utf8")) as OfficialParishRecord[]);
  // Every official text decoded once more (named entities such as &ndash; included), a
  // phone written as people write it, and an aggregator's page never taken as the parish's site.
  for (const o of officials) {
    for (const k of ["name", "street", "city", "email", "website"] as const) {
      const v = o[k];
      if (typeof v === "string")
        (o as unknown as Record<string, string>)[k] = decodeHtmlEntities(v);
    }
    o.phone = cleanPhone(o.phone);
    if (isAggregatorSite(o.website)) o.website = null;
  }
  // Schools, offices and the like are not parishes (a finder may list them beside parishes).
  for (let i = officials.length - 1; i >= 0; i--) {
    if (NOT_A_PARISH_NAME.test(officials[i]!.name)) officials.splice(i, 1);
  }
  // An Eastern Catholic parish the diocese lists belongs to its own eparchy.
  for (const o of officials) if (EASTERN_CHURCH_NAME.test(o.name)) o.diocese = null;
  if (has("geocode")) await geocode(officials);
  writeFileSync(officialFile, JSON.stringify(officials, null, 2));

  const prisma = new PrismaClient(
    has("production") ? { datasources: { db: { url: productionUrl() } } } : undefined,
  );
  let rows: DirectoryParishRow[];
  try {
    // Read-only: one SELECT, inside a READ ONLY transaction (the database refuses any write).
    rows = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      return tx.$queryRawUnsafe<DirectoryParishRow[]>(
        `SELECT "id", "slug", "title", "payload" FROM "PublishedContent"
         WHERE "contentType" = 'PARISH' AND "isPublished"
           AND "latitude" BETWEEN ${SOURCE.box.minLat} AND ${SOURCE.box.maxLat}
           AND "longitude" BETWEEN ${SOURCE.box.minLon} AND ${SOURCE.box.maxLon}`,
      );
    });
  } finally {
    await prisma.$disconnect();
  }
  console.log(`${rows.length} directory rows in the area`);

  const verdicts = matchOfficialRecords(officials, rows);
  const summary = { matched: 0, ambiguous: 0, unmatched: 0 };
  for (const v of verdicts) summary[v.kind] += 1;
  writeFileSync(
    path.join(outDir!, `${sourceKey}-report.json`),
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
                  at: [v.row.payload.latitude ?? null, v.row.payload.longitude ?? null],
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

  // A website is confirmed only when it answers and names the parish (review 2026-12-04:
  // dead hosts, error pages and two hijacked domains were found among official listings).
  // The address stored is where it ends up: after HTTP redirects and one meta refresh
  // (review 2026-12-05: stmichaellvt.org → stmichaellvt.com). Null when it does not check.
  async function websiteChecks(url: string, name: string, hops = 0): Promise<string | null> {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA },
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return null;
      if (isAggregatorSite(res.url)) return null;
      const page = await res.text();
      const refresh =
        /<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["']?\s*\d+\s*;\s*url=([^"'>\s]+)/i.exec(
          page,
        )?.[1];
      if (refresh && hops === 0) {
        await sleep(1000);
        return websiteChecks(new URL(refresh, res.url).toString(), name, 1);
      }
      return pageNamesParish(page, name) ? res.url : null;
    } catch {
      return null;
    } finally {
      await sleep(1000);
    }
  }
  const sql: string[] = [];
  const dataRows: unknown[] = [];
  const skippedWeak: string[] = [];
  const needsSecondSource: string[] = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const v of verdicts) {
    if (v.kind !== "matched") continue;
    const o = v.official;
    // A source whose line runs street and town together: split it with our row's town,
    // or leave the row out.
    if (o.city === "") {
      const street = splitStreetFromTown(o.street, String(v.row.payload.city ?? ""));
      if (!street) {
        skippedWeak.push(`${v.row.slug} (street not split)`);
        continue;
      }
      o.street = street;
    }
    // Only a street with a house number (never a PO box or a name), and never a different
    // street than the numbered one we hold: directories often list the parish office.
    const ours = typeof v.row.payload.address === "string" ? v.row.payload.address : null;
    if (!mayReplaceStreet(ours, o.street)) {
      skippedWeak.push(`${v.row.slug} (street kept: "${ours ?? ""}" vs "${o.street}")`);
      continue;
    }
    if (o.website) o.website = await websiteChecks(o.website, o.name);
    const set: Record<string, unknown> = {
      // Our fuller line is kept when the official one is a shortened form of it.
      address: storedStreetLine(ours, o.street),
      ...(o.postalCode ? { postalCode: o.postalCode } : {}),
      ...(o.diocese ? { diocese: o.diocese } : {}),
      ...(o.phone ? { phone: o.phone } : {}),
      ...(o.email ? { email: o.email } : {}),
      ...(o.website ? { website: o.website } : {}),
      ...(v.row.payload.city ? {} : { city: o.city }),
      ...(v.row.payload.countryCode ? {} : { countryCode: "US", country: "United States" }),
    };
    // Name and place alone, and a ZIP other than ours: not enough to change the ZIP (a
    // diocese may list a post-office-box ZIP). The row waits for a stronger signal.
    const ourZip = typeof v.row.payload.postalCode === "string" ? v.row.payload.postalCode : null;
    const weak = !v.signals.some((s) => s === "town" || s === "website" || s === "phone");
    if (weak && ourZip && o.postalCode && ourZip.slice(0, 5) !== o.postalCode) {
      skippedWeak.push(v.row.slug);
      continue;
    }
    // Another house number on the street we hold is often the rectory, the office or the
    // school (review 2026-12-05: 10 of 17 such rows were). The row is written, flagged, but
    // the loader applies it only once a person has opened a second official or government
    // source (a county or city parcel record, the parish's own site) that names the new
    // number as the church, and added it as `secondSource: { url, excerpt, readOn }`.
    // This script never adds one, and leaves the row out of the SQL it writes.
    const numberChanged = houseNumberChanged(ours, o.street);
    if (numberChanged) needsSecondSource.push(`${v.row.slug} (${ours} → ${o.street})`);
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
    dataRows.push({
      id: v.row.id,
      slug: v.row.slug,
      signals: v.signals,
      expect: {
        address: typeof v.row.payload.address === "string" ? v.row.payload.address : null,
        postalCode: typeof v.row.payload.postalCode === "string" ? v.row.payload.postalCode : null,
      },
      set,
      verifiedFields: confirmed,
      addressKey: key,
      subtitle,
      sourceUrl: o.sourceUrl,
      officialId: o.officialId,
      ...(numberChanged ? { flags: ["number-changed"] } : {}),
    });
    if (numberChanged) {
      sql.push(`-- ${v.row.slug}: held, the house number changed (${ours} → ${o.street});
-- it needs a second official source naming that number as the church.`);
      continue;
    }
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
VALUES ('psrc_' || md5(${q(SOURCE.key)}), ${q(SOURCE.key)}, 'US', ${q(SOURCE.jurisdiction)},
  'diocese', ${q(SOURCE.listUrl)}, ${q(SOURCE.termsUrl)}, 'ok', true,
  ${q(SOURCE.adapter)}, TIMESTAMP '${today} 12:00:00', ${officials.length}, ${summary.matched},
  ${q(SOURCE_NOTES)})
ON CONFLICT ("key") DO NOTHING;`);
  writeFileSync(path.join(outDir!, `${sourceKey}-migration.sql`), sql.join("\n\n") + "\n");
  // The data file the deploy-time loader applies (scripts/apply-parish-verifications.js).
  // Commit it as prisma/data/parish-verifications/<country>/<key>.json (run prettier on it).
  const data = {
    source: {
      key: SOURCE.key,
      countryCode: "US",
      jurisdiction: SOURCE.jurisdiction,
      kind: "diocese",
      listUrl: SOURCE.listUrl,
      termsUrl: SOURCE.termsUrl,
      termsStatus: "ok",
      robotsOk: true,
      adapter: SOURCE.adapter,
      notes: SOURCE_NOTES,
      rules: 2,
      readOn: today,
      recordCount: officials.length,
    },
    rows: dataRows,
  };
  writeFileSync(path.join(outDir!, `${sourceKey}.json`), JSON.stringify(data, null, 2) + "\n");
  console.log(
    JSON.stringify({
      ...summary,
      written: dataRows.length,
      skippedWeakZip: skippedWeak,
      // Written but held by the loader until a second source is added by hand.
      needsSecondSource,
    }),
  );
}

void main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
