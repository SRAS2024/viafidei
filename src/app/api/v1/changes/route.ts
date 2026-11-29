import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { changesSince, parseSince } from "@/lib/api-v1/items";
import { isApiType, type ApiType } from "@/lib/api-v1/types";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  since: z.string().max(120).optional(),
  types: z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (!raw) return null;
      const list = raw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      for (const t of list) {
        if (!isApiType(t)) {
          ctx.addIssue({ code: "custom", message: `Unknown type "${t}".` });
          return z.NEVER;
        }
      }
      return list as ApiType[];
    }),
  limit: z.coerce.number().int().min(1).max(1000).optional().default(500),
});

/** What was published, edited or withdrawn since a cursor (docs/api-v1.md §4.9). */
export const GET = v1Route({ policy: "apiRead", cache: "revalidate" }, async ({ url }) => {
  const query = parseWith(QUERY, queryObject(url));
  return ok(
    await changesSince({ since: parseSince(query.since), types: query.types, limit: query.limit }),
  );
});
