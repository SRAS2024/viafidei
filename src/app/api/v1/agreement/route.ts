import { agreementLocale, presentAgreement } from "@/lib/api-v1/agreement";
import { ok, v1Route } from "@/lib/api-v1/http";

export const dynamic = "force-dynamic";

/**
 * The current Via Fidei Agreement (docs/api-v1.md §7.5): version, effective date, the
 * SHA-256 an acceptance must name, the text shown in `?locale=` (English until a
 * reviewed translation exists; English governs), its outline and the screen's words.
 */
export const GET = v1Route({ policy: "apiRead", cache: "content" }, async (ctx) => {
  const locale = agreementLocale(ctx);
  const sectionsOnly = ctx.url.searchParams.get("body") === "none";
  return ok(presentAgreement(locale, { includeBody: !sectionsOnly }));
});
