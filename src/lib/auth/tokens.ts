import crypto from "node:crypto";
import { prisma } from "../db/client";
import { isRowGone } from "../db/errors";
import { ensureAccountEmailTables } from "../startup/ensure-email-tables";
import {
  EMAIL_CODE_MAX_TRIES,
  emailCodeHash,
  emailCodeHashesMatch,
  generateEmailCode,
  normalizeEmailCode,
} from "./email-code";
import { clearSignInFailures } from "./login-guard";
import { hashPassword, verifyPassword } from "./password";

// Password reset tokens are short-lived by design — a 15-minute window is
// long enough for the user to switch tabs, find the email, and click the
// link, but short enough that an intercepted reset email is no longer a
// valid attack vector by the time it reaches anyone else.
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

function generateRawToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export type IssuedToken = { token: string; expiresAt: Date };

/**
 * Re-export the SHA-256 hash so other modules can identify a token by its
 * hash without ever storing the raw value.
 */
export function hashRawToken(rawToken: string): string {
  return hashToken(rawToken);
}

/**
 * Process-wide once-per-boot guard for the table-create fallback.
 * `ensureAccountEmailTables` is itself idempotent (every statement is
 * `IF NOT EXISTS` or guarded by a pg_constraint check) so calling it
 * twice is safe — but checking the existence with `pg_tables` on every
 * token write would be wasteful, so we cache the in-process flag and
 * skip the SQL on subsequent calls within the same process.
 */
let tablesEnsuredInThisProcess = false;
async function ensureTablesOnce(): Promise<void> {
  if (tablesEnsuredInThisProcess) return;
  await ensureAccountEmailTables();
  tablesEnsuredInThisProcess = true;
}

/**
 * Run a Prisma write that targets one of the token tables, transparently
 * creating the missing schema and retrying once if the first attempt
 * throws "relation does not exist". This is the request-time safety net
 * for the case where neither `prisma migrate deploy` nor the
 * instrumentation-level safety net created the tables — which can
 * happen on hosting that bypasses scripts/start.sh.
 *
 * The retry never loops more than once. If the second attempt still
 * throws, we re-throw so the caller's structured log line carries the
 * real error (likely a permission issue: the runtime DB role lacks
 * CREATE TABLE).
 */
async function withTableSelfHeal<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? "");
    if (!/relation .* does not exist/i.test(message)) throw error;
    // Self-heal: create the missing table(s) and retry exactly once.
    // ensureAccountEmailTables runs every IF-NOT-EXISTS statement so
    // even if only one of the two token tables was missing this is
    // safe.
    await ensureAccountEmailTables();
    tablesEnsuredInThisProcess = true;
    return operation();
  }
}

export async function issuePasswordResetToken(userId: string): Promise<IssuedToken> {
  const token = generateRawToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
  await ensureTablesOnce().catch(() => {
    // Don't throw here — the actual create below will throw with a
    // more useful error if the schema is broken AND we cannot
    // create it. Swallowing here means a permission error doesn't
    // mask itself with the unrelated "ensure failed" message.
  });
  await withTableSelfHeal(() =>
    prisma.passwordResetToken.create({
      data: { userId, tokenHash, expiresAt },
    }),
  );
  return { token, expiresAt };
}

/**
 * A reset link counts as waiting in the member's inbox only while at least this much of
 * its life is left: time to open the email and choose a new password.
 */
export const RESET_LINK_MIN_LIFE_MS = 5 * 60 * 1000;

/**
 * Whether the account has a reset link in its inbox that still works, and will for a
 * while: unused, and RESET_LINK_MIN_LIFE_MS or more from expiring. A link whose email
 * never went out is withdrawn (withdrawPasswordResetToken), so every link counted here
 * was sent. Answers false when the database cannot say, so a request is never held on a
 * guess (src/lib/auth/password-reset-request.ts).
 */
export async function hasWorkingPasswordResetLink(
  userId: string,
  now: Date = new Date(),
): Promise<boolean> {
  try {
    const link = await prisma.passwordResetToken.findFirst({
      where: {
        userId,
        usedAt: null,
        expiresAt: { gt: new Date(now.getTime() + RESET_LINK_MIN_LIFE_MS) },
      },
      select: { id: true },
    });
    return Boolean(link);
  } catch {
    return false;
  }
}

/**
 * Withdraws a reset token whose email never went out (the email service refused it, or
 * the send failed), so it is never mistaken for a link waiting in the member's inbox.
 * Best-effort: the token also ends with its 15 minutes.
 */
export async function withdrawPasswordResetToken(rawToken: string): Promise<void> {
  try {
    await prisma.passwordResetToken.deleteMany({ where: { tokenHash: hashToken(rawToken) } });
  } catch {
    // Nothing more to do: it expires on its own.
  }
}

/** `held`: an admin has the account on hold, so the new password opens nothing yet. */
export type ConsumePasswordResetResult =
  | { ok: true; userId: string; held?: true }
  | { ok: false; reason: "not_found" | "expired" | "used" };

export async function consumePasswordResetToken(
  rawToken: string,
  newPassword: string,
): Promise<ConsumePasswordResetResult> {
  const tokenHash = hashToken(rawToken);
  await ensureTablesOnce().catch(() => {});
  const record = await withTableSelfHeal(() =>
    prisma.passwordResetToken.findUnique({ where: { tokenHash } }),
  );
  if (!record) return { ok: false, reason: "not_found" };
  if (record.usedAt) return { ok: false, reason: "used" };
  if (record.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };

  const passwordHash = await hashPassword(newPassword);
  // Atomically: rotate the password hash, mark this token consumed,
  // invalidate all reset tokens (so a previously issued one cannot be
  // replayed by a different actor), and revoke every session for the user:
  // website sign-ins (Session rows), app sign-ins (AppSession rows), and the
  // pre-change cookies, which the new credential version ends.
  let account: { email?: unknown; heldAt?: Date | null } | undefined;
  try {
    const [updated] = await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, credentialVersion: generateRawToken() },
        select: { email: true, heldAt: true },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null, id: { not: record.id } },
        data: { usedAt: new Date() },
      }),
      prisma.session.deleteMany({ where: { userId: record.userId } }),
      prisma.appSession.deleteMany({ where: { userId: record.userId } }),
    ]);
    account = updated;
  } catch (error) {
    // The account was deleted in that moment, and its links with it.
    if (isRowGone(error)) return { ok: false, reason: "not_found" };
    throw error;
  }
  // Proof of the mailbox ends any hold on the account after many wrong passwords
  // (login-guard.ts), so a member kept out by someone else's guessing gets back in.
  if (typeof account?.email === "string") await clearSignInFailures(account.email);
  return { ok: true, userId: record.userId, ...(account?.heldAt ? { held: true } : {}) };
}

/** A verification link's token and the six-digit code sent with it (src/lib/auth/email-code.ts). */
export type IssuedEmailVerification = IssuedToken & { code: string };

/**
 * A new verification link and its six-digit code, both for 24 hours, on one row. Only the
 * token's SHA-256 and the code's keyed HMAC are stored; the raw values go into the email
 * and nowhere else.
 */
export async function issueEmailVerificationToken(
  userId: string,
): Promise<IssuedEmailVerification> {
  const token = generateRawToken();
  const tokenHash = hashToken(token);
  const code = generateEmailCode();
  const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
  await ensureTablesOnce().catch(() => {});
  await withTableSelfHeal(() =>
    prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        codeHash: emailCodeHash(tokenHash, code),
        codeAttempts: 0,
      },
    }),
  );
  return { token, code, expiresAt };
}

/**
 * Marks the account's address verified (keeping the first verification's time) and ends
 * every link and code still out for it: one verification is all an account needs, so a
 * later email's link or code has nothing left to do. Answers whether the address was
 * already verified before this call.
 */
async function markEmailVerified(userId: string, now: Date): Promise<{ alreadyVerified: boolean }> {
  const [verified] = await prisma.$transaction([
    prisma.user.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    }),
    prisma.emailVerificationToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: now },
    }),
  ]);
  return { alreadyVerified: (verified as { count?: number } | undefined)?.count === 0 };
}

async function isEmailVerified(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { emailVerifiedAt: true },
  });
  return Boolean(user?.emailVerifiedAt);
}

export type ConsumeEmailVerificationResult =
  | { ok: true; userId: string; alreadyVerified: boolean }
  | { ok: false; reason: "not_found" | "expired" | "used" };

/**
 * The "Verify email" link. Works without signing in (the link is the proof). A link that
 * was used, or has run out, for an address that is verified anyway answers ok with
 * `alreadyVerified`: the member's address is verified, which is all they need to hear (a
 * second click, or the link of an email whose code they typed already).
 */
export async function consumeEmailVerificationToken(
  rawToken: string,
  now: Date = new Date(),
): Promise<ConsumeEmailVerificationResult> {
  const tokenHash = hashToken(rawToken);
  await ensureTablesOnce().catch(() => {});
  const record = await withTableSelfHeal(() =>
    prisma.emailVerificationToken.findUnique({ where: { tokenHash } }),
  );
  if (!record) return { ok: false, reason: "not_found" };
  if (record.usedAt || record.expiresAt.getTime() < now.getTime()) {
    if (await isEmailVerified(record.userId)) {
      return { ok: true, userId: record.userId, alreadyVerified: true };
    }
    return { ok: false, reason: record.usedAt ? "used" : "expired" };
  }

  const { alreadyVerified } = await markEmailVerified(record.userId, now);
  return { ok: true, userId: record.userId, alreadyVerified };
}

export type VerifyEmailCodeResult =
  | { ok: true; alreadyVerified: boolean }
  /** No code matched; `triesLeft` (1–4) is how many more tries the live codes still allow. */
  | { ok: false; reason: "invalid_code"; triesLeft: number }
  /** No code is live for the account (all past their 24 hours): ask for a new email. */
  | { ok: false; reason: "expired" }
  /** Every live code has had its five tries: use the link in the email, or ask for a new one. */
  | { ok: false; reason: "too_many_tries" }
  /** The `beforeTry` hook refused a real try (the account's limits): wait. */
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number };

/** Asked just before a real try is taken: the account's own limits (email-verification.ts). */
export type BeforeCodeTry = () => Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }>;

/**
 * Rows looked at, newest first. Resend allows at most ten emails a day per account
 * (RATE_POLICIES.emailVerificationDaily) and five an hour, so even across the edge of two
 * daily windows far fewer than this are ever live at once: every email still within its 24
 * hours is looked at.
 */
const CODE_ROWS_CHECKED = 150;

const triesLeftOf = (rows: ReadonlyArray<{ codeAttempts: number | null }>): number =>
  rows.reduce(
    (most, row) =>
      Math.max(most, EMAIL_CODE_MAX_TRIES - (row.codeAttempts ?? EMAIL_CODE_MAX_TRIES)),
    0,
  );

/**
 * The six-digit code from a verification email, typed by the signed-in member it was sent
 * to (the website's /verify-email page, the apps' POST /api/v1/auth/verify-email). The code
 * of any of the member's verification emails still within its 24 hours works.
 *
 * A real try (six digits, with a live code left to compare them with) first passes
 * `beforeTry` (the account's limits), then is taken from each live code's five BEFORE the
 * comparison, by a conditional update, so requests sent together can never get more than
 * five tries at one code between them. A right code then verifies the address and ends every
 * other link and code; a wrong one keeps its try spent. Text that is not six digits, and a
 * request with no live code to try, is not a try and counts nothing here. Comparison is HMAC
 * to HMAC, in constant time; the code is never logged or returned.
 */
export async function verifyEmailCode(
  userId: string,
  input: unknown,
  now: Date = new Date(),
  beforeTry?: BeforeCodeTry,
): Promise<VerifyEmailCodeResult> {
  if (await isEmailVerified(userId)) return { ok: true, alreadyVerified: true };

  const rows = await prisma.emailVerificationToken.findMany({
    where: { userId, usedAt: null, codeHash: { not: null } },
    orderBy: { createdAt: "desc" },
    take: CODE_ROWS_CHECKED,
    select: { id: true, tokenHash: true, codeHash: true, codeAttempts: true, expiresAt: true },
  });
  const live = rows.filter((row) => row.expiresAt.getTime() > now.getTime());
  if (live.length === 0) return { ok: false, reason: "expired" };
  const open = live.filter(
    (row) => (row.codeAttempts ?? EMAIL_CODE_MAX_TRIES) < EMAIL_CODE_MAX_TRIES,
  );
  if (open.length === 0) return { ok: false, reason: "too_many_tries" };

  const code = normalizeEmailCode(input);
  if (!code) return { ok: false, reason: "invalid_code", triesLeft: triesLeftOf(open) };

  if (beforeTry) {
    const allowed = await beforeTry();
    if (!allowed.ok) {
      return { ok: false, reason: "rate_limited", retryAfterSeconds: allowed.retryAfterSeconds };
    }
  }

  const tried: typeof open = [];
  for (const row of open) {
    const taken = await prisma.emailVerificationToken.updateMany({
      where: { id: row.id, usedAt: null, codeAttempts: { lt: EMAIL_CODE_MAX_TRIES } },
      data: { codeAttempts: { increment: 1 } },
    });
    if (taken.count === 1) tried.push(row);
  }
  if (tried.length === 0) {
    // Another request took the last tries, or verified the address, meanwhile.
    if (await isEmailVerified(userId)) return { ok: true, alreadyVerified: true };
    return { ok: false, reason: "too_many_tries" };
  }

  // Every tried code is compared, matched or not, so the time taken does not depend on
  // which one (if any) matched.
  let matched = false;
  for (const row of tried) {
    if (emailCodeHashesMatch(emailCodeHash(row.tokenHash, code), row.codeHash ?? "")) {
      matched = true;
    }
  }
  if (matched) {
    const { alreadyVerified } = await markEmailVerified(userId, now);
    return { ok: true, alreadyVerified };
  }

  const after = await prisma.emailVerificationToken.findMany({
    where: { id: { in: tried.map((row) => row.id) }, usedAt: null },
    select: { codeAttempts: true },
  });
  const triesLeft = triesLeftOf(after);
  if (triesLeft > 0) return { ok: false, reason: "invalid_code", triesLeft };
  // No tries left among these rows: another request may have verified the address (and
  // spent them) meanwhile.
  if (await isEmailVerified(userId)) return { ok: true, alreadyVerified: true };
  return { ok: false, reason: "too_many_tries" };
}

/**
 * What the member's verification emails still within their 24 hours offer: "code" (a link
 * and a code), "link" (a link only: an email from before codes), or "none" (nothing live:
 * every email has run out, or was used). The website's page leads with the right words.
 */
export async function liveVerificationKind(
  userId: string,
  now: Date = new Date(),
): Promise<"code" | "link" | "none"> {
  const rows = await prisma.emailVerificationToken.findMany({
    where: { userId, usedAt: null, expiresAt: { gt: now } },
    select: { codeHash: true },
    take: CODE_ROWS_CHECKED,
  });
  if (rows.some((row) => row.codeHash !== null)) return "code";
  return rows.length > 0 ? "link" : "none";
}

export async function pruneExpiredTokens(now: Date = new Date()): Promise<number> {
  const [reset, verify] = await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  return reset.count + verify.count;
}

export async function verifyCurrentPassword(
  userId: string,
  currentPassword: string,
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) return false;
  return verifyPassword(user.passwordHash, currentPassword);
}
