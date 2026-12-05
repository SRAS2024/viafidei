/**
 * The Via Fidei Agreement in the app API (docs/api-v1.md §7.5): the current version for
 * the Agreement screen, the member's standing with it, and the gate on account writes.
 */
import type { AppSession, User } from "@prisma/client";

import {
  AgreementAcceptanceError,
  agreementStatusFor,
  type AgreementPlatform,
} from "@/lib/legal/acceptance";
import { AGREEMENT_PATH, currentAgreement, agreementDocument } from "@/lib/legal/agreement";
import {
  agreementKeyPoints,
  WEBSITE_ONLY_PART_IDS,
  type AgreementAudience,
} from "@/lib/legal/key-points";
import { agreementOutline } from "@/lib/legal/markdown";
import { isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

import { appClientPlatform, requireAuth, V1Error, type V1Auth, type V1Context } from "./http";
import { absoluteUrl } from "./types";

/**
 * Who the Agreement screen is for: the apps when the request carries their X-Client marker
 * (docs/api-v1.md §1.1), the website's answer for everyone else.
 */
export function agreementAudience(ctx: Pick<V1Context, "req">): AgreementAudience {
  return appClientPlatform(ctx.req) ? "app" : "web";
}

/** `?locale=` (or `?lang=`, already read into ctx.locale) for the Agreement endpoints. */
export function agreementLocale(ctx: V1Context): Locale {
  const asked = ctx.url.searchParams.get("locale")?.trim().toLowerCase();
  if (!asked) return ctx.locale;
  if (!isSupportedLocale(asked)) {
    throw new V1Error("invalid_request", "locale is not one of the site's languages.", {
      issues: [{ path: "locale", message: "Expected one of en es fr it de pt pl la tl vi ko zh." }],
    });
  }
  return asked;
}

/**
 * The outline for the apps: each part says whether it applies only on the website (Part 3,
 * Giving, which the apps show folded closed under `websiteOnlyNote`). The website's outline
 * is left exactly as it was.
 */
function appOutline(outline: ReturnType<typeof agreementOutline>, note: string) {
  return outline.map((part) => {
    const websiteOnly = WEBSITE_ONLY_PART_IDS.has(part.id);
    return { ...part, websiteOnly, ...(websiteOnly ? { websiteOnlyNote: note } : {}) };
  });
}

/**
 * The current version as the Agreement screen in `locale` shows it. For the apps
 * (`audience: "app"`) the key points leave out the one about gifts and each part of the
 * outline carries `websiteOnly`; the words of the Agreement, its hashes and everything
 * else are the same for both.
 */
export function presentAgreement(
  locale: Locale,
  opts: { includeBody?: boolean; audience?: AgreementAudience } = {},
) {
  const current = currentAgreement(locale);
  const t = createTranslator(locale);
  const audience = opts.audience ?? "web";
  const outline = agreementOutline(agreementDocument(current.locale));
  return {
    version: current.version,
    effectiveDate: current.effectiveDate,
    sha256: current.sha256,
    locale: current.locale,
    requestedLocale: current.requestedLocale,
    translated: current.translated,
    shownSha256: current.shownSha256,
    title: current.title,
    material: current.material,
    changeSummary: current.changeSummary,
    url: absoluteUrl(AGREEMENT_PATH),
    privacyUrl: absoluteUrl("/privacy"),
    // The screen's own words, in the reader's language (implementation.md §4).
    screen: {
      title: t("agreement.title"),
      // The apps never mention giving (owner, 2026-11-28): their lead names only Parts 1-2.
      lead: t(audience === "app" ? "agreement.leadApp" : "agreement.lead"),
      keyPointsHeading: t("agreement.keyPoints"),
      keyPoints: agreementKeyPoints(t, audience),
      read: t("agreement.read"),
      agreementCheckbox: t("agreement.check.agreement"),
      faithCheckbox: t("agreement.check.faith"),
      englishGoverns: t("agreement.englishGoverns"),
      englishShown: current.translated ? null : t("agreement.englishShown"),
      missing: t("agreement.missing"),
      submit: t("agreement.submit"),
      accepted: t("agreement.accepted"),
    },
    sections: audience === "app" ? appOutline(outline, t("agreement.websiteOnlyNote")) : outline,
    ...(opts.includeBody === false ? {} : { body: current.body }),
  };
}

export function appPlatform(session: AppSession): AgreementPlatform {
  return session.platform === "android" ? "android" : "ios";
}

/** What /me says about the Agreement for this device's platform. */
export async function agreementForMe(user: User, session: AppSession) {
  const status = await agreementStatusFor(user.id, appPlatform(session));
  return {
    required: status.required,
    version: status.version,
    sha256: status.sha256,
    accepted: status.accepted,
    acceptedOnThisPlatform: status.acceptedOnPlatform,
    url: absoluteUrl(AGREEMENT_PATH),
  };
}

/**
 * The signed-in member, refused with 403 `agreement_required` until they have accepted
 * the current version in an app of this platform. For account writes only: reading,
 * signing out, removing favorites and deleting the account always work.
 */
export async function requireAgreedAuth(ctx: V1Context): Promise<V1Auth> {
  const auth = requireAuth(ctx);
  const status = await agreementStatusFor(auth.user.id, appPlatform(auth.session));
  if (status.required) {
    throw new V1Error("forbidden", "Accept the current Via Fidei Agreement first.", {
      reason: "agreement_required",
      version: status.version,
      sha256: status.sha256,
      url: absoluteUrl(AGREEMENT_PATH),
    });
  }
  return auth;
}

/** The API's answer to an acceptance that cannot be recorded. */
export function agreementRefusal(error: AgreementAcceptanceError): V1Error {
  if (error.reason === "agreement_outdated") {
    const current = currentAgreement("en");
    return new V1Error("conflict", "The Agreement has a newer version; show it and ask again.", {
      reason: "agreement_outdated",
      version: current.version,
      sha256: current.sha256,
    });
  }
  if (error.reason === "consent_missing") {
    return new V1Error("unprocessable", "Both boxes must be checked.", {
      reason: "consent_missing",
    });
  }
  return new V1Error("unavailable", "Try again in a moment.", { reason: "agreement_unavailable" });
}
