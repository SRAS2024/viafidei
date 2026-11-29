import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { presentParishSummaries } from "@/lib/api-v1/present/parish";
import { listParishesNear } from "@/lib/data/published";

export const dynamic = "force-dynamic";

const KM_PER_MILE = 1.609344;

const QUERY = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(1).max(800).optional().default(80),
  limit: z.coerce.number().int().min(1).max(50).optional().default(25),
});

/** The ladder the website's locator widens by: asked, then 240 km, 800 km, anywhere. */
const WIDER_KM: ReadonlyArray<number | null> = [240, 800, null];

/**
 * The parishes nearest a point (docs/api-v1.md §4.8). Rate-limited tighter than other
 * reads; the coordinates are never logged with an identity, and the answer is private.
 */
export const GET = v1Route({ policy: "apiNear", cache: "personal" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  const ladder = [query.radiusKm, ...WIDER_KM.filter((r) => r === null || r > query.radiusKm)];
  for (const radiusKm of ladder) {
    const items = await listParishesNear({
      latitude: query.lat,
      longitude: query.lon,
      radiusMiles: radiusKm === null ? null : radiusKm / KM_PER_MILE,
      take: query.limit,
    });
    if (items.length > 0) {
      return ok({
        items: await presentParishSummaries(items, locale),
        total: items.length,
        requestedRadiusKm: query.radiusKm,
        radiusKm,
        widened: radiusKm !== query.radiusKm,
      });
    }
  }
  return ok({
    items: [],
    total: 0,
    requestedRadiusKm: query.radiusKm,
    radiusKm: query.radiusKm,
    widened: false,
  });
});
