// Integration: "near me" against a real Postgres. The number it gives is the true number within
// the radius however few rows are sent, the parts asked for with `offset` hold each parish once
// and in order, and a further part never widens to another radius.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { GET as appNear } from "@/app/api/v1/parishes/near/route";
import { GET as siteNear } from "@/app/api/parishes/near/route";
import { prisma } from "@/lib/db/client";

// As far from land as the sea goes, so no other parish is near.
const LAT = -48.88;
const LON = -123.39;
const PREFIX = "integration-parishes-near";

async function parish(name: string, latitude: number, longitude: number, isPublished = true) {
  await prisma.publishedContent.create({
    data: {
      checklistItemId: `${PREFIX}-${name}`,
      contentType: "PARISH",
      slug: `${PREFIX}-${name}`,
      title: `Stella Maris ${name}`,
      subtype: "parish",
      payload: { city: "At sea", country: "None" },
      latitude,
      longitude,
      authorityLevel: "DIOCESAN",
      isPublished,
      publishedAt: isPublished ? new Date() : null,
    },
  });
}

const cleanUp = () =>
  prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });

beforeAll(async () => {
  await cleanUp();
  // Sixty within twelve kilometres, seven of them in one building, three a day's walk farther.
  for (let i = 1; i <= 53; i += 1) await parish(`row-${i}`, LAT + 0.02 + i * 0.0015, LON);
  for (let i = 1; i <= 7; i += 1) await parish(`same-${i}`, LAT + 0.05, LON + 0.03);
  for (let i = 1; i <= 3; i += 1) await parish(`far-${i}`, LAT + 0.9 + i / 100, LON);
  await parish("withdrawn", LAT + 0.021, LON, false);
}, 60_000);

afterAll(cleanUp);

interface Near {
  items: Array<{ id: string; distanceKm?: number; distanceMiles?: number }>;
  total: number;
  offset: number;
  hasMore: boolean;
  radiusKm: number | null;
  widened: boolean;
}

async function near(query: string): Promise<Near> {
  const res = await appNear(
    new NextRequest(`http://localhost/api/v1/parishes/near?lat=${LAT}&lon=${LON}${query}`),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as Near;
}

describe("the parishes near a place", () => {
  it("say how many there are in all, whatever is asked for", async () => {
    for (const limit of [1, 25, 50]) {
      const answer = await near(`&radiusKm=20&limit=${limit}`);
      expect(answer.items).toHaveLength(limit);
      expect(answer).toMatchObject({ total: 60, offset: 0, hasMore: true, widened: false });
    }
  });

  it("come a part at a time, each once and the nearest first, until there are no more", async () => {
    const seen: Near["items"] = [];
    let answer = await near("&radiusKm=20&limit=13");
    seen.push(...answer.items);
    while (answer.hasMore) {
      answer = await near(`&radiusKm=20&limit=13&offset=${seen.length}`);
      expect(answer.offset).toBe(seen.length);
      expect(answer.total).toBe(60);
      seen.push(...answer.items);
    }
    expect(seen).toHaveLength(60);
    expect(new Set(seen.map((item) => item.id)).size).toBe(60);
    const distances = seen.map((item) => item.distanceKm!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    // Asked for in other parts, the order is the same, the seven of one building included.
    const inFifties = [
      ...(await near("&radiusKm=20&limit=50")).items,
      ...(await near("&radiusKm=20&limit=50&offset=50")).items,
    ];
    expect(inFifties.map((item) => item.id)).toEqual(seen.map((item) => item.id));
  });

  it("end where they end, without looking farther away", async () => {
    expect(await near("&radiusKm=20&offset=60")).toMatchObject({
      items: [],
      total: 60,
      offset: 60,
      hasMore: false,
      radiusKm: 20,
      widened: false,
    });
  });

  it("count the wider circle when there are none in the one asked for", async () => {
    const first = await near("&radiusKm=1&limit=50");
    expect(first).toMatchObject({ total: 63, hasMore: true, radiusKm: 240, widened: true });
    const rest = await near("&radiusKm=1&limit=50&offset=50");
    expect(rest).toMatchObject({ total: 63, hasMore: false, radiusKm: 240, widened: true });
    expect(rest.items).toHaveLength(13);
  });

  it("are counted as truly for the website's own page", async () => {
    const res = await siteNear(
      new NextRequest(`http://localhost/api/parishes/near?lat=${LAT}&lng=${LON}&radiusMiles=12`),
    );
    const body = (await res.json()) as { items: unknown[]; total: number; widened: boolean };
    expect(body.items).toHaveLength(50);
    expect(body).toMatchObject({ total: 60, widened: false });
  });
});
