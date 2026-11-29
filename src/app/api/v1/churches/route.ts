import { listChurches } from "@/lib/api-v1/churches";
import { ok, v1Route } from "@/lib/api-v1/http";

export const dynamic = "force-dynamic";

/** Every Church `church=` accepts, with whether its calendar is computed (docs/api-v1.md §4.12). */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async ({ locale }) =>
  ok(listChurches(locale)),
);
