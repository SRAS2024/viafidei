import { agreementForMe, agreementRefusal, appPlatform } from "@/lib/api-v1/agreement";
import { AGREEMENT_ACCEPT_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, requireAuth, v1Route } from "@/lib/api-v1/http";
import {
  AgreementAcceptanceError,
  agreementStatusFor,
  checkAcceptance,
  isAcceptanceOnRecord,
  prepareAgreementAcceptance,
  recordAgreementAcceptance,
} from "@/lib/legal/acceptance";
import { logger } from "@/lib/observability";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The signed-in member accepts the current Agreement in the app (docs/api-v1.md §7.5).
 * `version` and `sha256` must be the current ones (else 409 `agreement_outdated`), and
 * both consents true. Answers with the member's new standing, as /me reports it. Sent
 * again after its answer was lost, it answers the same and records nothing more.
 */
export const POST = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user, session } = requireAuth(ctx);
  const body = await readBody(ctx, AGREEMENT_ACCEPT_BODY);
  try {
    checkAcceptance(body);
    const platform = appPlatform(session);
    const standing = await agreementStatusFor(user.id, platform).catch(() => null);
    if (!isAcceptanceOnRecord(standing, platform)) {
      await prepareAgreementAcceptance();
      await recordAgreementAcceptance({
        userId: user.id,
        version: body.version,
        sha256: body.sha256,
        shownLocale: body.shownLocale ?? null,
        locale: ctx.locale,
        consents: body.consents,
        method: "app-signin",
        platform,
        appVersion: body.appVersion ?? null,
        ip: ctx.ip,
      });
    }
  } catch (error) {
    if (error instanceof AgreementAcceptanceError) throw agreementRefusal(error);
    throw error;
  }
  logger.info("legal.agreement.accepted", { userId: user.id, platform: session.platform });
  return ok({ agreement: await agreementForMe(user, session) });
});
