import { NextResponse, type NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import {
  AgreementAcceptanceError,
  agreementStatusFor,
  checkAcceptance,
  prepareAgreementAcceptance,
  recordAgreementAcceptance,
} from "@/lib/legal/acceptance";
import { AGREEMENT_SHA_FIELD, AGREEMENT_VERSION_FIELD, consentsFromForm } from "@/lib/legal/fields";
import { getLocale } from "@/lib/i18n/server";
import { logger } from "@/lib/observability";
import { getClientIpOrNull, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A signed-in member agrees to the current Terms & Conditions on the website (the
 * acceptance page at /agreement/accept). The form posts here; with JavaScript the page asks
 * for JSON so it can say "You agreed to the Terms & Conditions." before moving on. Its one
 * box stands for both consents the record keeps (consentsFromForm, Agreement section 2).
 */
export async function POST(req: NextRequest) {
  const wantsJson = (req.headers.get("accept") ?? "").includes("application/json");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    form = new FormData();
  }
  const next = safeNextPath(form.get("next")) ?? "/profile";
  const fail = (code: string, status: number) =>
    wantsJson
      ? NextResponse.json({ error: code }, { status })
      : redirectTo(req, `/agreement/accept?error=${code}&next=${encodeURIComponent(next)}`);

  const user = await requireUser().catch(() => null);
  if (!user) {
    return wantsJson
      ? NextResponse.json({ error: "signed_out" }, { status: 401 })
      : redirectTo(req, `/login?next=${encodeURIComponent(`/agreement/accept?next=${next}`)}`);
  }
  const given = {
    version: form.get(AGREEMENT_VERSION_FIELD),
    sha256: form.get(AGREEMENT_SHA_FIELD),
    consents: consentsFromForm((field) => form.get(field)),
  };
  try {
    checkAcceptance(given);
    // The page is shown only while an acceptance is needed, so one that is on record already
    // is this one: its answer was lost on the way, or Continue was pressed twice.
    const standing = await agreementStatusFor(user.id, "web").catch(() => null);
    if (!standing || standing.required) {
      await prepareAgreementAcceptance();
      await recordAgreementAcceptance({
        ...given,
        userId: user.id,
        locale: await getLocale(),
        method: "web-signin",
        platform: "web",
        ip: getClientIpOrNull(req),
      });
    }
  } catch (error) {
    if (error instanceof AgreementAcceptanceError) {
      if (error.reason === "agreement_outdated") return fail("outdated", 409);
      if (error.reason === "consent_missing") return fail("missing", 422);
    }
    logger.error("legal.agreement.accept_failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return fail("failed", 500);
  }
  logger.info("legal.agreement.accepted", { userId: user.id, platform: "web" });
  return wantsJson ? NextResponse.json({ ok: true, next }) : redirectTo(req, next);
}
