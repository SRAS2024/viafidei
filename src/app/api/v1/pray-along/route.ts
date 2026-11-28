import { z } from "zod";

import { ok, parseWith, queryObject, v1Route, zSlug } from "@/lib/api-v1/http";
import { buildPlaylist } from "@/lib/api-v1/pray-along";

export const dynamic = "force-dynamic";

const QUERY = z
  .object({
    kind: z.enum(["prayer", "novena", "rosary", "guide"]),
    slug: zSlug.optional(),
    day: z.coerce.number().int().min(1).max(60).optional(),
    set: z.enum(["joyful", "sorrowful", "glorious", "luminous"]).optional(),
    chosen: z
      .string()
      .regex(/^[a-z]{2,3}$/, "A language code such as la or el.")
      .optional(),
    voice: z.enum(["female", "male"]).optional().default("female"),
    rate: z
      .enum(["1", "1.25", "1.5"])
      .optional()
      .default("1")
      .transform((r) => Number(r) as 1 | 1.25 | 1.5),
  })
  .superRefine((q, ctx) => {
    if (q.kind !== "rosary" && !q.slug) {
      ctx.addIssue({ code: "custom", path: ["slug"], message: "slug is required for this kind." });
    }
    if (q.kind === "novena" && q.day === undefined) {
      ctx.addIssue({ code: "custom", path: ["day"], message: "day is required for a novena." });
    }
  });

/**
 * The pray-along playlist for the apps (docs/api-v1.md §4.11): language, voice and
 * speed as parameters, never cookies. Part 2 adds a bearer token for a member's saved
 * voice and speed.
 */
export const GET = v1Route({ policy: "prayAlong", cache: "none" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  return ok(
    await buildPlaylist({
      kind: query.kind,
      slug: query.slug,
      day: query.day,
      set: query.set ?? null,
      chosen: query.chosen ?? null,
      locale,
      voice: query.voice,
      rate: query.rate,
    }),
  );
});
