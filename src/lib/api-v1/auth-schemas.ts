/** Request bodies of the account endpoints (docs/api-v1.md §7). */
import { z } from "zod";

import { APP_PLATFORMS } from "@/lib/auth/app-session";
import { PASSWORD_MAX_LENGTH, personName } from "@/lib/auth/schemas";
import { storableText } from "@/lib/content-shared/plain-text";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

/** The app's version ("1.0.0 (12)"), kept on Agreement acceptances (section 31(k)). */
const zAppVersion = z.preprocess(storableText, z.string().max(40));

export const zDevice = z
  .object({
    name: z.string().max(200).optional(),
    platform: z.enum(APP_PLATFORMS),
    // A random id the app makes once per install and keeps in the Keychain / Keystore
    // (never the hardware's). It lets a member's own install sign in while their
    // account is held after many wrong passwords (src/lib/auth/login-guard.ts).
    installId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{16,128}$/)
      .optional(),
    appVersion: zAppVersion.optional(),
  })
  .strict();

/** An acceptance of the Via Fidei Agreement as the apps send it (docs/api-v1.md §7.5). */
export const zAgreementAcceptance = z
  .object({
    version: z.string().max(20),
    sha256: z.string().regex(/^[0-9a-f]{64}$/, "A lowercase hex SHA-256."),
    /** The language of the text shown; English while no reviewed translation exists. */
    shownLocale: z.enum(SUPPORTED_LOCALES).optional(),
    consents: z.object({ agreement: z.literal(true), faith: z.literal(true) }).strict(),
  })
  .strict();

export const AGREEMENT_ACCEPT_BODY = zAgreementAcceptance
  .extend({ appVersion: zAppVersion.optional() })
  .strict();

export const zEmail = z.string().trim().toLowerCase().email().max(200);
export const zPasswordInput = z.string().min(1).max(PASSWORD_MAX_LENGTH);
const zLanguage = z.enum(SUPPORTED_LOCALES as unknown as [string, ...string[]]);

export const LOGIN_BODY = z
  .object({ email: zEmail, password: zPasswordInput, device: zDevice })
  .strict();

export const REGISTER_BODY = z
  .object({
    email: zEmail,
    password: zPasswordInput,
    firstName: personName,
    lastName: personName,
    language: zLanguage.optional(),
    registrationToken: z.string().min(1).max(200),
    attestation: z
      .object({
        platform: z.enum(APP_PLATFORMS),
        token: z.string().max(20_000).optional(),
        keyId: z.string().max(200).optional(),
      })
      .strict()
      .optional(),
    device: zDevice,
    /** Required: the Agreement screen comes before the account is made. */
    agreement: zAgreementAcceptance,
    // The month and year of birth and, for 13 to 17, the parent's or guardian's agreement
    // (docs/api-v1.md §7.2). Taken as they come, so that a missing or malformed answer is
    // refused by the age check with its own reason (src/lib/auth/age-gate.ts), not as a
    // generic validation failure. Never stored or logged.
    birthMonth: z.unknown().optional(),
    birthYear: z.unknown().optional(),
    parentConsent: z.unknown().optional(),
  })
  .strict();

export const REFRESH_BODY = z.object({ refreshToken: z.string().min(1).max(200) }).strict();
/**
 * `device` is optional, and so is each of its fields: the apps send the same device
 * object as at sign-in, and an install that has signed in to the account before
 * (`installId`) is never held by the quarter-hour's cap on reset emails to an account (an
 * address nobody has verified has a day's allowance besides: RATE_POLICIES.
 * passwordResetUnverified). `{ email }` alone still works.
 */
export const FORGOT_BODY = z
  .object({ email: zEmail, device: zDevice.partial().optional() })
  .strict();
export const PASSWORD_BODY = z
  .object({ currentPassword: zPasswordInput, newPassword: zPasswordInput })
  .strict();
export const CURRENT_PASSWORD_BODY = z.object({ currentPassword: zPasswordInput }).strict();
/**
 * The six-digit code from the verification email (docs/api-v1.md §7.6), as typed: "123456",
 * "123 456" or full-width digits are all read as the same six digits. Anything that is not
 * six digits is refused as `invalid_code` without counting a try.
 */
export const VERIFY_CODE_BODY = z.object({ code: z.string().max(64) }).strict();
/** The token of a "Verify email" link the app was opened with (§7.6). */
export const VERIFY_LINK_BODY = z.object({ token: z.string().min(20).max(256) }).strict();
export const ME_PATCH = z
  .object({ firstName: personName, lastName: personName, language: zLanguage })
  .partial()
  .strict();
