/**
 * Verifying a member's email address, as the website and the apps both do it (owner,
 * 2026-12-05): the email sent at sign-up and on "Resend" carries a "Verify email" button
 * (the link) and a six-digit code. The link works without signing in; the code is typed
 * by the signed-in member. Verification never blocks signing in or using the site.
 *
 * One implementation for every entrance, so the limits and answers are the same on the
 * website (/api/auth/verify-email, /code, /resend) and in the apps (/api/v1/auth/
 * verify-email, /resend-verification, /verify-email-link; docs/api-v1.md §7.6). A
 * "connection" is the address Railway's edge saw (getEdgeClientIp), an IPv6 /64 counted as
 * one (signInNetwork), as for sign-in:
 *  - the code: every request per connection; per account (a quarter-hour's and a day's)
 *    only real tries, on top of each code's own five tries (tokens.ts verifyEmailCode);
 *  - the link: per connection;
 *  - "Resend": per account (five an hour, ten a day, website and apps together), per mailbox
 *    (a day's, with the apps' automatic emails, however many accounts name it), per
 *    connection (an hour's) and for the whole service (a day's). A press that one of them
 *    refuses uses up nothing, so nobody who keeps pressing spends what others need.
 *
 * "Resend" is also how a member gets the first email when none came by itself: on a day
 * when the apps' automatic emails are used up, the account is made without one
 * (app-registration.ts takeAppWelcomeAllowance). Its allowance is its own, so the member
 * has the email with one press, then or any day after.
 */
// Through the package indexes, as the routes always did (the route tests stub them there).
import {
  consumeEmailVerificationToken,
  issueEmailVerificationToken,
  verifyEmailCode,
  type ConsumeEmailVerificationResult,
  type VerifyEmailCodeResult,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sendEmailVerificationEmail } from "@/lib/email";
import { logger } from "@/lib/observability";
import {
  rateLimit,
  RATE_POLICIES,
  releaseRateLimit,
  type RatePolicyName,
} from "@/lib/security/rate-limit";
import { takePlaces } from "@/lib/security/rate-limit-group";

import { verificationMailbox } from "./app-registration";
import { signInNetwork } from "./login-guard";

/** Takes one from each bucket (all of them, so none is left untouched by a refusal). */
async function takeAll(
  buckets: Array<{ key: string; policy: RatePolicyName }>,
  who: { ip: string; userId?: string },
): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }> {
  let retryAt = 0;
  for (const bucket of buckets) {
    const limit = await rateLimit(bucket.key, RATE_POLICIES[bucket.policy], {
      ipAddress: who.ip,
      ...(who.userId ? { userId: who.userId } : {}),
    });
    if (!limit.ok) retryAt = Math.max(retryAt, limit.resetAt);
  }
  if (retryAt === 0) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)) };
}

export type EmailCodeOutcome = VerifyEmailCodeResult;

/**
 * The signed-in member's six-digit code, from the website or an app. `ip` is the address
 * Railway's edge saw (getEdgeClientIp). Every request takes from its connection's limit; a
 * real try (six digits, with a live code left) also takes from the account's quarter-hour
 * and day, just before the try itself (tokens.ts verifyEmailCode `beforeTry`).
 */
export async function submitEmailCode(
  userId: string,
  code: unknown,
  ip: string,
): Promise<EmailCodeOutcome> {
  const connection = await takeAll(
    [{ key: `email-code-net:${signInNetwork(ip)}`, policy: "emailCodeNetwork" }],
    { ip, userId },
  );
  if (!connection.ok) {
    logger.warn("auth.email_code.rate_limited", { userId, scope: "connection" });
    return { ok: false, reason: "rate_limited", retryAfterSeconds: connection.retryAfterSeconds };
  }
  const result = await verifyEmailCode(userId, code, new Date(), () =>
    takeAll(
      [
        { key: `email-code:${userId}`, policy: "emailCodeAccount" },
        { key: `email-code-day:${userId}`, policy: "emailCodeAccountDaily" },
      ],
      { ip, userId },
    ),
  );
  if (result.ok) {
    logger.info("auth.email_code.verified", { userId, alreadyVerified: result.alreadyVerified });
  } else if (result.reason === "rate_limited") {
    logger.warn("auth.email_code.rate_limited", { userId, scope: "account" });
  } else if (result.reason === "too_many_tries") {
    logger.warn("auth.email_code.refused", { userId, reason: result.reason });
  } else {
    logger.info("auth.email_code.refused", { userId, reason: result.reason });
  }
  return result;
}

export type EmailLinkOutcome =
  | ConsumeEmailVerificationResult
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number };

/** The "Verify email" link, opened on the website or handed to an app (no sign-in needed). */
export async function openVerificationLink(token: string, ip: string): Promise<EmailLinkOutcome> {
  const limit = await takeAll(
    [{ key: `verify-link:${signInNetwork(ip)}`, policy: "emailVerificationLink" }],
    { ip },
  );
  if (!limit.ok) {
    return { ok: false, reason: "rate_limited", retryAfterSeconds: limit.retryAfterSeconds };
  }
  const result = await consumeEmailVerificationToken(token);
  if (result.ok) {
    logger.info("auth.email_verification.success", {
      userId: result.userId,
      alreadyVerified: result.alreadyVerified,
    });
  }
  return result;
}

export type ResendOutcome =
  | { ok: true; email: string }
  | { ok: false; reason: "already_verified" | "not_found" }
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number }
  /** The email did not go out: the token could not be written, or the sender refused it. */
  | { ok: false; reason: "token_failed" | "delivery_failed" | "not_configured" };

/** "Resend" for the whole service, website and apps together, a day. */
const RESEND_SERVICE_KEY = "verify-email-issue-site-day";

/** Whose limit refused a Resend, for the operator's log. */
function resendScope(refusedBy: RatePolicyName): "account" | "mailbox" | "connection" | "service" {
  if (refusedBy === "emailVerificationSiteDaily") return "service";
  if (refusedBy === "emailVerificationMailboxDaily") return "mailbox";
  return refusedBy === "emailVerificationNetwork" ? "connection" : "account";
}

/**
 * A new verification email (a new link and code; the earlier ones keep working for their
 * own 24 hours) for the signed-in member, in the language saved on the account: five an
 * hour and ten a day per account and the mailbox's day, then the connection's hour, then the
 * whole service's day. Only a press that all of them let through counts, and one whose email
 * did not go out leaves its place in the service's day to somebody else (the others keep
 * theirs, so a failing send cannot be asked for without end).
 */
export async function resendVerificationEmail(
  userId: string,
  context: { ip: string; requestId?: string },
): Promise<ResendOutcome> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      language: true,
      emailVerifiedAt: true,
    },
  });
  if (!user) return { ok: false, reason: "not_found" };
  if (user.emailVerifiedAt) return { ok: false, reason: "already_verified" };

  const who = { ipAddress: context.ip, userId };
  const places = await takePlaces([
    [
      { key: `verify-email-issue:${userId}`, policy: "emailVerification", context: who },
      { key: `verify-email-issue-day:${userId}`, policy: "emailVerificationDaily", context: who },
      verificationMailbox(user.email),
    ],
    [
      {
        key: `verify-email-issue-net:${signInNetwork(context.ip)}`,
        policy: "emailVerificationNetwork",
        context: who,
      },
    ],
    [{ key: RESEND_SERVICE_KEY, policy: "emailVerificationSiteDaily" }],
  ]);
  if (!places.ok) {
    const scope = resendScope(places.refusedBy);
    // The service's day holds back everybody, so it is logged as an error for the operator
    // to see; a member's, a mailbox's or a connection's own limit is only a warning.
    (scope === "service" ? logger.error : logger.warn)("auth.email_verification.rate_limited", {
      userId,
      requestId: context.requestId,
      scope,
    });
    return { ok: false, reason: "rate_limited", retryAfterSeconds: places.retryAfterSeconds };
  }
  let wentOut = false;
  try {
    const outcome = await sendVerification(user, context.requestId);
    wentOut = outcome.ok;
    return outcome;
  } finally {
    if (!wentOut) await releaseRateLimit(RESEND_SERVICE_KEY);
  }
}

/** Makes the new link and code and sends them. */
async function sendVerification(
  user: Parameters<typeof sendEmailVerificationEmail>[0]["user"],
  requestId: string | undefined,
): Promise<
  | { ok: true; email: string }
  | { ok: false; reason: "token_failed" | "delivery_failed" | "not_configured" }
> {
  const userId = user.id;
  let issued: Awaited<ReturnType<typeof issueEmailVerificationToken>>;
  try {
    issued = await issueEmailVerificationToken(userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    logger.error("auth.email_verification.token_creation_failed", {
      userId,
      requestId,
      kind: /relation .* does not exist/i.test(message)
        ? "database_table_missing"
        : /column .* does not exist/i.test(message)
          ? "database_column_missing"
          : "token_creation_failed",
      message,
    });
    return { ok: false, reason: "token_failed" };
  }
  logger.info("auth.email_verification.requested", {
    userId,
    requestId,
    expiresAt: issued.expiresAt.toISOString(),
  });
  const sent = await sendEmailVerificationEmail({
    user,
    token: issued.token,
    code: issued.code,
    expiresAt: issued.expiresAt,
  });
  if (!sent.ok) {
    logger.error("auth.email_verification.email_failed", {
      userId,
      requestId,
      reason: sent.reason,
      errorName: sent.errorName,
      errorMessage: sent.errorMessage,
    });
    return { ok: false, reason: "delivery_failed" };
  }
  if (sent.delivery === "skipped") {
    logger.error("auth.email_verification.email_skipped", {
      userId,
      requestId,
      reason: "not_configured",
    });
    return { ok: false, reason: "not_configured" };
  }
  return { ok: true, email: user.email };
}
