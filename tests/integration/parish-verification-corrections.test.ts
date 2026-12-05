// Integration: the deploy loader's corrections pass against a real Postgres. A website
// correction hides the website (no longer confirmed) and leaves the address key alone; a
// name correction changes the title column and the payload together; both are snapshotted,
// and nothing changes when the live row no longer holds the value the file was read from.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";

const require = createRequire(import.meta.url);
const loader = require(join(process.cwd(), "scripts", "apply-parish-verifications.js")) as {
  applyParishVerifications: (
    prisma: unknown,
    opts: { dir: string; log?: (line: string) => void },
  ) => Promise<unknown>;
};

const PREFIX = "000-corr-";
const ids = ["site", "name"].map((k) => `${PREFIX}${k}`);

async function clean() {
  await prisma.parishFieldVerification.deleteMany({ where: { contentId: { in: ids } } });
  await prisma.publishedContentVersion.deleteMany({ where: { publishedContentId: { in: ids } } });
  await prisma.publishedContent.deleteMany({ where: { id: { in: ids } } });
}

beforeEach(async () => {
  await clean();
  await prisma.publishedContent.create({
    data: {
      id: ids[0]!,
      checklistItemId: "integration-corrections-site",
      contentType: "PARISH",
      slug: "integration-holy-rosary",
      title: "Holy Rosary Catholic Church",
      addressKey: "408 south chester st 21231 md",
      payload: {
        title: "Holy Rosary Catholic Church",
        address: "408 South Chester Street",
        postalCode: "21231",
        website: "http://holyrosarypl.org/en/",
        addressKey: "408 south chester st 21231 md",
        verifiedFields: ["address", "postalCode", "website"],
      },
      authorityLevel: "DIOCESAN",
      isPublished: true,
      publishedAt: new Date(),
    },
  });
  await prisma.parishFieldVerification.create({
    data: {
      contentId: ids[0]!,
      field: "website",
      value: "http://holyrosarypl.org/en/",
      verdict: "confirmed",
      sourceKind: "diocese",
      sourceUrl: "https://www.archbalt.org/find-a-parish/",
      checkedAt: new Date("2026-11-29T12:00:00Z"),
      method: "scrape",
    },
  });
  await prisma.publishedContent.create({
    data: {
      id: ids[1]!,
      checklistItemId: "integration-corrections-name",
      contentType: "PARISH",
      slug: "integration-cabrini",
      title: "National Shrine of Saint Francis Xavier Cabrini",
      payload: {
        title: "National Shrine of Saint Francis Xavier Cabrini",
        summary: "National Shrine of Saint Francis Xavier Cabrini is a shrine.",
      },
      authorityLevel: "DIOCESAN",
      isPublished: true,
      publishedAt: new Date(),
    },
  });
});
afterAll(clean);

function dirWith(corrections: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), "pv-corrections-"));
  mkdirSync(join(dir, "corrections"));
  writeFileSync(join(dir, "corrections", "c.json"), JSON.stringify({ corrections }));
  return dir;
}

const CORRECTIONS = [
  {
    id: ids[0],
    slug: "integration-holy-rosary",
    reason: "taken-over domain",
    live: { website: "http://holyrosarypl.org/en/" },
    restore: {},
    unverify: ["website"],
  },
  {
    id: ids[1],
    slug: "integration-cabrini",
    reason: "the saint is Frances",
    live: {
      title: "National Shrine of Saint Francis Xavier Cabrini",
      summary: "National Shrine of Saint Francis Xavier Cabrini is a shrine.",
    },
    restore: {
      title: "National Shrine of Saint Frances Xavier Cabrini",
      summary: "National Shrine of Saint Frances Xavier Cabrini is a shrine.",
    },
    unverify: [],
  },
];

describe("corrections (real DB)", () => {
  it("hides a taken-over website and fixes a name, snapshotted, once", async () => {
    await loader.applyParishVerifications(prisma, {
      dir: dirWith(CORRECTIONS),
      log: () => undefined,
    });
    const site = await prisma.publishedContent.findUniqueOrThrow({ where: { id: ids[0]! } });
    const p = site.payload as Record<string, unknown>;
    expect(p.verifiedFields).toEqual(["address", "postalCode"]);
    expect(p.website).toBe("http://holyrosarypl.org/en/"); // kept, not shown
    expect(site.addressKey).toBe("408 south chester st 21231 md"); // the address is untouched
    expect(p.addressKey).toBe("408 south chester st 21231 md");
    const name = await prisma.publishedContent.findUniqueOrThrow({ where: { id: ids[1]! } });
    expect(name.title).toBe("National Shrine of Saint Frances Xavier Cabrini");
    expect((name.payload as Record<string, unknown>).title).toBe(
      "National Shrine of Saint Frances Xavier Cabrini",
    );
    expect(name.slug).toBe("integration-cabrini");
    expect(
      await prisma.publishedContentVersion.count({ where: { publishedContentId: { in: ids } } }),
    ).toBe(2);
    // A second deploy changes nothing.
    await loader.applyParishVerifications(prisma, {
      dir: dirWith(CORRECTIONS),
      log: () => undefined,
    });
    expect(
      await prisma.publishedContentVersion.count({ where: { publishedContentId: { in: ids } } }),
    ).toBe(2);
  });
});
