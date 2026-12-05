import { after } from "next/server";

import { checkAuthTokenStorage } from "@/lib/security/auth-storage";
import { privateKeyPart, rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { logger } from "@/lib/observability";
import { sendPasswordResetEmail } from "@/lib/email";

// Through the package index, as the route always did (tests stub it there).
import {
  findUserByEmail,
  hasWorkingPasswordResetLink,
  issuePasswordResetToken,
  withdrawPasswordResetToken,
  type IssuedToken,
} from "@/lib/auth";
import { isKnownDeviceForUser, type SignInDevice } from "./login-guard";

/**
 * "Forgot password" for the website form and the apps alike (POST
 * /api/auth/forgot-password and POST /api/v1/auth/forgot-password): look the address
 * up and, only when it is an account's, issue a reset token and send the email link
 * (to the website's reset page) off the response path, so both cases answer in the
 * same time with the same body.
 */
export type RecoveryUser = NonNullable<Awaited<ReturnType<typeof findUserByEmail>>>;

/**
 * Start `task` immediately and let the response go out without waiting for
 * it.
 *
 * WHY: the recovery work (token write + a network round-trip to Resend) only
 * happens when the address matches an account. Awaiting it before responding
 * would make the "account exists" path hundreds of milliseconds slower than
 * the "no account" path — a timing oracle that re-creates exactly the
 * enumeration this endpoint is supposed to close, no matter how identical
 * the bodies are. Off the response path, both cases cost one indexed lookup.
 *
 * `after()` hands the still-running promise to the Next.js runtime so the
 * request context stays alive until it settles. Outside a request scope
 * (unit tests, direct invocation) `after` throws; the promise is already
 * running by then, so the catch is only about not re-throwing.
 */
export function runDetached(task: () => Promise<void>): void {
  const running = task().catch(() => {
    // Every branch inside the task logs its own outcome; this exists so a
    // throw can never surface as an unhandled rejection.
  });
  try {
    after(() => running);
  } catch {
    // No Next request scope — the detached promise still runs to completion
    // on the event loop.
  }
}

/**
 * Classify a Prisma failure for the operator log. Deliberately never
 * reaches the client: "your database is missing a table" tells an
 * unauthenticated caller more about the deployment than they should know.
 */
function classifyFlowError(message: string): string {
  if (/relation .* does not exist/i.test(message)) return "database_table_missing";
  if (/column .* does not exist/i.test(message)) return "database_column_missing";
  return "flow_error";
}

/**
 * Whether this account may be sent another reset email now. The per-connection limit in
 * the routes alone let anyone send a member dozens of genuine reset emails an hour from
 * many connections, each also a new token row, and spend the sending allowance that admin
 * sign-in codes share; so reset emails to one account, from every connection together,
 * take from RATE_POLICIES.passwordResetAddress (3 in 15 minutes, a link's life). Counted
 * here, off the response path and only for real accounts, so it never changes the answer.
 *
 * Holding a request must never keep a member from a link: someone else asking again and
 * again would otherwise use up the allowance while the member's own links expire. So a
 * request is held only while a link that still works is already in the member's inbox
 * (hasWorkingPasswordResetLink: unused, with at least 5 minutes left; a link whose email
 * never went out is withdrawn); and a browser or app install that has signed in to the
 * account before is the member's own, so it may always ask (it is not counted).
 */
async function mayEmailAccount(user: RecoveryUser, device?: SignInDevice): Promise<boolean> {
  if (device && (await isKnownDeviceForUser(user.id, device))) return true;
  const linkWaiting = await hasWorkingPasswordResetLink(user.id);
  const allowance = await rateLimit(
    `forgot-address:${privateKeyPart(user.email)}`,
    RATE_POLICIES.passwordResetAddress,
    { userId: user.id },
  );
  return allowance.ok || !linkWaiting;
}

/**
 * Issue the token and send the email. Runs off the response path, so its
 * only output is structured logs — which stay as detailed as they were
 * before, because the operator still needs to diagnose an unverified sender
 * domain or a missing table from /admin/email.
 */
export async function deliverPasswordReset(
  user: RecoveryUser,
  requestId: string | undefined,
  device?: SignInDevice,
) {
  if (!(await mayEmailAccount(user, device))) {
    // A link that still works is already in the member's inbox; nothing more is issued
    // or sent.
    logger.warn("auth.password_reset.address_limited", { userId: user.id, requestId });
    return;
  }
  // Fail closed rather than repairing the schema mid-request: an auth route
  // must not run DDL (see @/lib/security/auth-storage). If the token table
  // is genuinely missing, the deploy is broken and the operator log — plus
  // the startup validator that should already have refused to boot — is the
  // right place for that to show up.
  const storage = await checkAuthTokenStorage();
  if (!storage.ok) {
    logger.error("auth.password_reset.storage_unavailable", {
      userId: user.id,
      requestId,
      reason: storage.reason,
      ...(storage.reason === "missing_tables"
        ? { missing: storage.missing }
        : { detail: storage.detail }),
    });
    return;
  }

  let issued: IssuedToken | null = null;
  try {
    issued = await issuePasswordResetToken(user.id);
    logger.info("auth.password_reset.requested", {
      userId: user.id,
      requestId,
      // Never log the raw token — only the expiration.
      expiresAt: issued.expiresAt.toISOString(),
    });
    const delivery = await sendPasswordResetEmail({
      user,
      token: issued.token,
      expiresAt: issued.expiresAt,
    });
    if (!delivery.ok) {
      // The link never reached the inbox, so it must not count as waiting there
      // (mayEmailAccount): the next request sends a new one.
      await withdrawPasswordResetToken(issued.token);
      // Resend rejected the send. The structured fields (errorName /
      // errorMessage — never the API key, never the email body) are what
      // the admin diagnostic renders.
      logger.error("auth.password_reset.email_undelivered", {
        userId: user.id,
        requestId,
        reason: delivery.reason,
        errorName: delivery.errorName,
        errorMessage: delivery.errorMessage,
        statusCode: delivery.statusCode,
      });
      return;
    }
    if (delivery.delivery === "skipped") {
      // No Resend API key: nothing was sent. Logged at error level so the
      // operator notices that password recovery is silently inert.
      logger.error("auth.password_reset.email_skipped", {
        userId: user.id,
        requestId,
        reason: "not_configured",
      });
      return;
    }
    logger.info("auth.password_reset.sent", {
      userId: user.id,
      requestId,
      delivery: delivery.delivery,
    });
  } catch (error) {
    // A token issued before the failure never reached the inbox either.
    if (issued) await withdrawPasswordResetToken(issued.token);
    const message = error instanceof Error ? error.message : "unknown_error";
    logger.error("auth.password_reset.flow_failed", {
      userId: user.id,
      requestId,
      kind: classifyFlowError(message),
      message,
    });
  }
}

/**
 * Look the address up and start the email when it is an account's. Never throws and
 * never says which: the caller answers the same either way. `device` is the browser
 * asking (the website form) or the app install (the apps' `device.installId`), when
 * there is one: one that has signed in to the account before is never held.
 */
export async function startPasswordReset(
  email: string,
  requestId?: string,
  device?: SignInDevice,
): Promise<void> {
  let user: RecoveryUser | null = null;
  try {
    user = await findUserByEmail(email);
  } catch (error) {
    // A lookup failure must not become a distinguishable response either —
    // otherwise a caller could probe the database's health through it.
    logger.error("auth.password_reset.lookup_failed", {
      requestId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
  const found = user;
  if (found) {
    runDetached(() => deliverPasswordReset(found, requestId, device));
  } else {
    // The address itself is not logged: an unauthenticated caller should not be
    // able to fill the operator's log with addresses they are probing.
    logger.info("auth.password_reset.no_account", { requestId });
  }
}
