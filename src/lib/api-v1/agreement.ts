/**
 * The Via Fidei Agreement in the app API (docs/api-v1.md §7.5): the current version for
 * the Agreement screen, the member's standing with it, and the gate on account writes.
 */
import type { AppSession, User } from "@prisma/client";

import {
  AgreementAcceptanceError,
  agreementStatusFor,
  lastAcceptance,
  type AgreementPlatform,
} from "@/lib/legal/acceptance";
import { AGREEMENT_PATH, currentAgreement, agreementDocument } from "@/lib/legal/agreement";
import type { AgreementChange } from "@/lib/legal/changes";
import {
  agreementKeyPoints,
  WEBSITE_ONLY_PART_IDS,
  type AgreementAudience,
} from "@/lib/legal/key-points";
import { agreementOutline } from "@/lib/legal/markdown";
import { PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/pages";
import { linkParts } from "@/lib/i18n/link-text";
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
 *
 * `changes` is every version so far with its summary (agreementChanges), in the language of
 * the text: an app picks from it what changed since the version its member agreed to. The
 * newest one's summary alone (`changeSummary`) said nothing of a material version that a
 * small one followed, to a member who had yet to agree to it.
 *
 * `screen` holds both screens there are: the two boxes of the apps 1.2 to 1.3.1, which take
 * every one of those words from here, so none may go; and, in `screen.terms`, the one
 * control "I Agree with Terms & Conditions" of the website and the apps from 1.4. An
 * acceptance is sent the same way from either, with both consents true: section 2 of the
 * Agreement says the one box gives them both.
 */
export function presentAgreement(
  locale: Locale,
  changes: readonly AgreementChange[],
  opts: { includeBody?: boolean; audience?: AgreementAudience } = {},
) {
  const current = currentAgreement(locale);
  const t = createTranslator(locale);
  const audience = opts.audience ?? "web";
  const outline = agreementOutline(agreementDocument(current.locale));
  const control = linkParts(t("terms.check"));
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
    changes,
    url: absoluteUrl(AGREEMENT_PATH),
    privacyUrl: absoluteUrl(PRIVACY_PATH),
    // The Terms & Conditions page: the opening, Part 1 and Part 3. /privacy is Part 2.
    termsUrl: absoluteUrl(TERMS_PATH),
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
      terms: {
        title: t("terms.title"),
        privacyTitle: t("terms.privacyTitle"),
        // The box's whole name, and the same sentence around its link.
        checkbox: control.whole,
        checkboxParts: { before: control.before, link: control.link, after: control.after },
        missing: t("terms.missing"),
        updatedTitle: t("terms.updatedTitle"),
        changesHeading: t("terms.changesHeading"),
        submit: t("common.continue"),
        accepted: t("terms.accepted"),
      },
    },
    sections: audience === "app" ? appOutline(outline, t("agreement.websiteOnlyNote")) : outline,
    ...(opts.includeBody === false ? {} : { body: current.body }),
  };
}

export function appPlatform(session: AppSession): AgreementPlatform {
  return session.platform === "android" ? "android" : "ios";
}

/**
 * What /me says about the Agreement for this device's platform. A material version ends
 * every earlier acceptance, so `accepted` is then null; `lastAccepted` still names the last
 * version the member agreed to, from which the app tells everything that changed since.
 */
export async function agreementForMe(user: User, session: AppSession) {
  const status = await agreementStatusFor(user.id, appPlatform(session));
  return {
    required: status.required,
    version: status.version,
    sha256: status.sha256,
    accepted: status.accepted,
    // One that still holds is of a later version than any that does not.
    lastAccepted: status.accepted ?? (await lastAcceptance(user.id)),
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
    return new V1Error("unprocessable", "Both consents must be true.", {
      reason: "consent_missing",
    });
  }
  return new V1Error("unavailable", "Try again in a moment.", { reason: "agreement_unavailable" });
}
