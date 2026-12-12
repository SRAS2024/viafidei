import { z } from "zod";

import { ok, parseWith, queryObject, v1Route, zSlug } from "@/lib/api-v1/http";
import { buildPlaylist } from "@/lib/api-v1/pray-along";
import { prisma } from "@/lib/db";
import { rateOrDefault } from "@/lib/pray-along/rate";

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
    voice: z.enum(["female", "male"]).optional(),
    rate: z
      .enum(["1", "1.25", "1.5"])
      .optional()
      .transform((r) => (r === undefined ? undefined : (Number(r) as 1 | 1.25 | 1.5))),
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
 * speed as parameters, never cookies. With a member's bearer token, a voice or speed the
 * request leaves out is the member's saved one. Without one it is the same for everybody who
 * presses play on the same prayer together, so it is shared for less than the 2.5 seconds
 * after which a player waiting for a clip asks again.
 */
export const GET = v1Route(
  { policy: "prayAlong", cache: "none", sharedSeconds: 2 },
  async ({ url, locale, auth }) => {
    const query = parseWith(QUERY, queryObject(url));
    const saved =
      auth && (query.voice === undefined || query.rate === undefined)
        ? await prisma.profile
            .findUnique({
              where: { userId: auth.user.id },
              select: { audioVoice: true, audioRate: true },
            })
            .catch(() => null)
        : null;
    const voice = query.voice ?? (saved?.audioVoice === "male" ? "male" : "female");
    const rate = query.rate ?? rateOrDefault(saved?.audioRate);
    return ok(
      await buildPlaylist({
        kind: query.kind,
        slug: query.slug,
        day: query.day,
        set: query.set ?? null,
        chosen: query.chosen ?? null,
        locale,
        voice,
        rate,
      }),
    );
  },
);
