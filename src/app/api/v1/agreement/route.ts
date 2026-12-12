import { agreementAudience, agreementLocale, presentAgreement } from "@/lib/api-v1/agreement";
import { CACHE, ok, v1Route, VARY_APP_CLIENT } from "@/lib/api-v1/http";
import { AGREEMENT_GOVERNING_LOCALE, currentAgreement } from "@/lib/legal/agreement";
import { agreementChanges } from "@/lib/legal/changes";

export const dynamic = "force-dynamic";

/**
 * The current Via Fidei Agreement (docs/api-v1.md §7.5): version, effective date, the
 * SHA-256 an acceptance must name, the text shown in `?locale=` (English until a
 * reviewed translation exists; English governs), its outline, what each version so far
 * changed, and the screen's words.
 * Asked by an app (its X-Client header), the key points leave out the one about gifts and
 * the outline marks Part 3 (Giving) as applying only on the website; the answer names
 * X-Client in Vary, as it differs by it.
 */
export const GET = v1Route({ policy: "apiRead", cache: "content" }, async (ctx) => {
  const locale = agreementLocale(ctx);
  const sectionsOnly = ctx.url.searchParams.get("body") === "none";
  // In the language of the text: English where a language has no text of its own.
  const { changes, complete } = await agreementChanges(
    currentAgreement(locale).translated ? locale : AGREEMENT_GOVERNING_LOCALE,
  );
  return ok(
    presentAgreement(locale, changes, {
      includeBody: !sectionsOnly,
      audience: agreementAudience(ctx),
    }),
    {
      headers: {
        vary: VARY_APP_CLIENT,
        // Without the earlier versions the answer is good for this screen, not for a cache.
        ...(complete ? {} : { "cache-control": CACHE.none }),
      },
    },
  );
});
