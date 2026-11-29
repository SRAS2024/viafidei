import { ok, v1Route } from "@/lib/api-v1/http";
import { catalog } from "@/lib/api-v1/sections";

export const dynamic = "force-dynamic";

/** Every section the website offers, with its filters and counts (docs/api-v1.md §4.1). */
export const GET = v1Route({ policy: "apiRead", cache: "content" }, async ({ locale }) =>
  ok(await catalog(locale)),
);
