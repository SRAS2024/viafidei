import { NextResponse, type NextRequest } from "next/server";

import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import {
  AgreementAcceptanceError,
  prepareAgreementAcceptance,
  recordAgreementAcceptance,
} from "@/lib/legal/acceptance";
import { getLocale } from "@/lib/i18n/server";
import { logger } from "@/lib/observability";
import { getClientIpOrNull, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A signed-in member accepts the current Via Fidei Agreement on the website (the
 * acceptance screen at /agreement/accept). The form posts here; with JavaScript the
 * screen asks for JSON so it can say "Agreement accepted." before moving on.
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
  try {
    await prepareAgreementAcceptance();
    await recordAgreementAcceptance({
      userId: user.id,
      version: form.get("agreementVersion"),
      sha256: form.get("agreementSha256"),
      locale: await getLocale(),
      consents: {
        agreement: form.get("agreement") === "on",
        faith: form.get("faithConsent") === "on",
      },
      method: "web-signin",
      platform: "web",
      ip: getClientIpOrNull(req),
    });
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
