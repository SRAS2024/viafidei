#!/usr/bin/env tsx
/**
 * Duplicate candidates for the owner — a REPORT; it changes nothing (owner item 10).
 *
 *   tsx scripts/parishes/duplicate-candidates.ts --out=<dir> [--production]
 *
 * For every published parish whose address is confirmed against an official source, lists
 * the unverified published rows within ~300 m, each judged by
 * src/lib/parish-verification/duplicates.ts ("likely the same church" only when the name,
 * the kind and the rite agree within 250 m), with how many members hold the other row as
 * a favorite or as their parish. Reads in one READ ONLY transaction (production through
 * scripts/desktop-app/railway-public-db-url.mjs, in-process; the URL is never printed).
 * Writes <dir>/duplicate-candidates.json and .md. Any retirement the owner approves ships
 * as reviewed data, never from this script.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

import { judgePair, type CandidateRow } from "../../src/lib/parish-verification/duplicates";

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? null;
const outDir = arg("out");
if (!outDir) throw new Error("--out=<dir> is required");
mkdirSync(outDir, { recursive: true });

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

type PairRow = {
  v_id: string;
  v_slug: string;
  v_title: string;
  v_kind: string | null;
  v_lat: number | null;
  v_lon: number | null;
  o_id: string;
  o_slug: string;
  o_title: string;
  o_kind: string | null;
  o_lat: number | null;
  o_lon: number | null;
  o_favorites: number;
  o_my_parish: number;
};

async function main() {
  const prisma = new PrismaClient(
    process.argv.includes("--production")
      ? { datasources: { db: { url: productionUrl() } } }
      : undefined,
  );
  let pairs: PairRow[];
  let keyPairs: PairRow[] = [];
  try {
    pairs = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
        return tx.$queryRawUnsafe<PairRow[]>(`
        SELECT v."id" AS v_id, v."slug" AS v_slug, v."title" AS v_title, v."subtype" AS v_kind,
               v."latitude" AS v_lat, v."longitude" AS v_lon,
               o."id" AS o_id, o."slug" AS o_slug, o."title" AS o_title, o."subtype" AS o_kind,
               o."latitude" AS o_lat, o."longitude" AS o_lon,
               (SELECT count(*)::int FROM "UserSavedContent" s
                 WHERE s."contentType" = 'PARISH' AND (s."contentId" = o."id" OR s."contentSlug" = o."slug")) AS o_favorites,
               (SELECT count(*)::int FROM "Profile" p WHERE p."myParishId" = o."id") AS o_my_parish
          FROM "PublishedContent" v
          JOIN "PublishedContent" o
            ON o."contentType" = 'PARISH' AND o."isPublished" AND o."id" <> v."id"
           AND NOT coalesce(o."payload"->'verifiedFields' ?| array['address','postalCode','location','phone','email','diocese','massTimes','confessionTimes'], false)
           AND o."latitude" BETWEEN v."latitude" - 0.003 AND v."latitude" + 0.003
           AND o."longitude" BETWEEN v."longitude" - 0.004 AND v."longitude" + 0.004
         WHERE v."contentType" = 'PARISH' AND v."isPublished"
           AND v."payload"->'verifiedFields' ? 'address'
         ORDER BY v."slug", o."slug"`);
      },
      { timeout: 60_000 },
    );
    // Pairs address maintenance compares: the same address key, the later row against the
    // earlier. "Worker would remove" = only a likely-same pair.
    keyPairs = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
        return tx.$queryRawUnsafe<PairRow[]>(`
        SELECT v."id" AS v_id, v."slug" AS v_slug, v."title" AS v_title, v."subtype" AS v_kind,
               v."latitude" AS v_lat, v."longitude" AS v_lon,
               o."id" AS o_id, o."slug" AS o_slug, o."title" AS o_title, o."subtype" AS o_kind,
               o."latitude" AS o_lat, o."longitude" AS o_lon,
               (SELECT count(*)::int FROM "UserSavedContent" s
                 WHERE s."contentType" = 'PARISH' AND (s."contentId" = o."id" OR s."contentSlug" = o."slug")) AS o_favorites,
               (SELECT count(*)::int FROM "Profile" p WHERE p."myParishId" = o."id") AS o_my_parish
          FROM "PublishedContent" v
          JOIN "PublishedContent" o
            ON o."contentType" = 'PARISH' AND o."isPublished" AND o."id" > v."id"
           AND o."addressKey" = v."addressKey"
           AND NOT coalesce(o."payload"->'verifiedFields' ?| array['address','postalCode','location','phone','email','diocese','massTimes','confessionTimes'], false)
         WHERE v."contentType" = 'PARISH' AND v."isPublished" AND coalesce(v."addressKey", '') <> ''
         ORDER BY v."slug", o."slug"`);
      },
      { timeout: 120_000 },
    );
  } finally {
    await prisma.$disconnect();
  }
  const rows = pairs.map((p) => {
    const v: CandidateRow = {
      id: p.v_id,
      slug: p.v_slug,
      title: p.v_title,
      designation: p.v_kind,
      latitude: p.v_lat,
      longitude: p.v_lon,
    };
    const o: CandidateRow = {
      id: p.o_id,
      slug: p.o_slug,
      title: p.o_title,
      designation: p.o_kind,
      latitude: p.o_lat,
      longitude: p.o_lon,
    };
    return {
      verified: v,
      other: o,
      favorites: p.o_favorites,
      myParish: p.o_my_parish,
      ...judgePair(v, o),
    };
  });
  const likely = rows.filter((r) => r.verdict === "likely-same-church");
  const keyed = keyPairs.map((p) => {
    const v: CandidateRow = {
      id: p.v_id,
      slug: p.v_slug,
      title: p.v_title,
      designation: p.v_kind,
      latitude: p.v_lat,
      longitude: p.v_lon,
    };
    const o: CandidateRow = {
      id: p.o_id,
      slug: p.o_slug,
      title: p.o_title,
      designation: p.o_kind,
      latitude: p.o_lat,
      longitude: p.o_lon,
    };
    const j = judgePair(v, o);
    return {
      verified: v,
      other: o,
      favorites: p.o_favorites,
      myParish: p.o_my_parish,
      workerWouldRemove: j.verdict === "likely-same-church",
      ...j,
    };
  });
  writeFileSync(
    path.join(outDir!, "duplicate-candidates.json"),
    JSON.stringify({ nearVerified: rows, sameAddressKey: keyed }, null, 2) + "\n",
  );
  const line = (r: (typeof rows)[number]) =>
    `| ${r.verified.title} (/parishes/${r.verified.slug}) | ${r.other.title} (/parishes/${r.other.slug}) | ${r.distanceM ?? "?"} m | ${r.reasons.join("; ") || "name, kind and rite agree"} | ${r.favorites} | ${r.myParish} |`;
  const head =
    "| Verified parish | Other listing | Apart | Why | Favorites | My parish |\n|---|---|---|---|---|---|";
  writeFileSync(
    path.join(outDir!, "duplicate-candidates.md"),
    [
      "# Duplicate candidates (report only; nothing was changed)",
      "",
      `${rows.length} unverified listings lie within ~300 m of a verified parish. ${likely.length} look like the same church (same name, kind and rite within 250 m); the rest look like different churches and should stay.`,
      "",
      "## Likely the same church (for the owner to approve or reject)",
      "",
      head,
      ...likely.map(line),
      "",
      "## Probably a different church (keep)",
      "",
      head,
      ...rows.filter((r) => r.verdict !== "likely-same-church").map(line),
      "",
      "## Same address key (what address maintenance compares)",
      "",
      "| Earlier listing | Later listing | Apart | Why | Favorites | My parish | Worker would remove |",
      "|---|---|---|---|---|---|---|",
      ...keyed.map(
        (r) =>
          `${line(r)} ${r.workerWouldRemove ? "yes (likely the same church)" : "no (left live)"} |`,
      ),
      "",
    ].join("\n"),
  );
  console.log(
    JSON.stringify({
      pairs: rows.length,
      likelySame: likely.length,
      sameAddressKey: keyed.length,
      workerWouldRemove: keyed.filter((x) => x.workerWouldRemove).length,
    }),
  );
}

void main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
