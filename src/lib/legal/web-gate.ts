import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath } from "@/lib/auth/safe-next";
import { logger } from "@/lib/observability";
import { redirectTo } from "@/lib/security/request";

import { agreementStatusFor, type AgreementStatus } from "./acceptance";
import { AGREEMENT_REQUIRED_ERROR, agreementAcceptPath } from "./accept-path";

export { agreementAcceptPath } from "./accept-path";

/**
 * For a member's own pages (profile, favorites, journal, goals, milestones): a member
 * who has not accepted the current Agreement is sent to the acceptance screen first,
 * then back. Settings is never gated, so deleting the account always works. A database
 * hiccup lets the page through rather than lock the member out.
 *
 * Answers the member's standing (null when it cannot be read), which Profile's notice of a
 * later update is made from.
 */
export async function requireAgreementForPage(
  userId: string | null | undefined,
  here: string,
): Promise<AgreementStatus | null> {
  if (!userId) return null;
  const status = await agreementStatusFor(userId, "web").catch(() => null);
  if (status?.required) redirect(agreementAcceptPath(here));
  return status;
}

function isJsonRequest(req: NextRequest): boolean {
  return (req.headers.get("content-type") ?? "").includes("application/json");
}

/** The page a plain form came from, when it is one of ours; else the given page. */
function formOrigin(req: NextRequest, fallback: string): string {
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const url = new URL(referer);
      if (url.host === req.nextUrl.host) {
        const path = safeNextPath(`${url.pathname}${url.search}`);
        if (path && !path.startsWith("/api/")) return path;
      }
    } catch {
      // not a URL: use the fallback
    }
  }
  return fallback;
}

/**
 * The website's twin of the app API's requireAgreedAuth, for the member writes that
 * keep faith data (favorites, journal, goals, milestones, the profile photo). Section 29
 * and 36 of the Agreement say the explicit consent to keep these items is given at
 * sign-up or at first acceptance, so nothing new is kept before it. Returns null when
 * the write may go ahead; otherwise the answer to send: 403 `agreement_required` to a
 * fetch (the save button then opens the acceptance screen), or, on a route that takes
 * plain HTML forms (`formPage`), a redirect to the acceptance screen. Removing, signing
 * out, the display settings and deleting the account are never gated, as in the apps.
 *
 * Unlike the page gate, this fails closed: if acceptance cannot be read, nothing is
 * stored and the member is asked to try again.
 */
export async function agreementWriteRefusal(
  req: NextRequest,
  userId: string,
  options: { formPage?: string } = {},
): Promise<NextResponse | null> {
  // Only a route that takes plain HTML forms names its page; every other caller is a fetch.
  const formPage = isJsonRequest(req) ? undefined : options.formPage;
  let required: boolean;
  try {
    required = (await agreementStatusFor(userId, "web")).required;
  } catch (error) {
    logger.error("legal.agreement.write_gate_unavailable", {
      userId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    // A plain form cannot show a JSON error; the journal shows "not saved" for ?error.
    if (formPage) return redirectTo(req, `${formPage}?error=not_saved`);
    return NextResponse.json({ ok: false, error: "server_error" }, { status: 503 });
  }
  if (!required) return null;
  if (formPage) return redirectTo(req, agreementAcceptPath(formOrigin(req, formPage)));
  return NextResponse.json(
    {
      ok: false,
      error: AGREEMENT_REQUIRED_ERROR,
      message: "Accept the current Via Fidei Agreement first.",
      url: agreementAcceptPath(null),
    },
    { status: 403 },
  );
}
