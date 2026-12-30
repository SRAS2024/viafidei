import crypto from "node:crypto";
import type { AdminUser } from "@prisma/client";

import { hashPassword, verifyAdminPassword, verifyPassword } from "../auth/password";
import { prisma } from "../db/client";
import { logger } from "../observability/logger";
import { constantTimeEquals } from "../security/hash";
import { getPurposeKey } from "../security/keys";
import { isAssignableRole, type AdminRole } from "./permissions";

/**
 * Who an administrator is: the Super Admin (the environment credential, never stored) or a
 * person the Super Admin added (an AdminUser row).
 *
 * The one place a typed address and password are checked, and the one place a session is
 * matched back to somebody who may still use it. Adding and changing people is directory.ts.
 */

/** The Super Admin's id everywhere an admin is named by id. Never an AdminUser row. */
export const SUPER_ADMIN_ID = "super";

/** How sign-in audit rows name an admin. "admin" is what the Super Admin's always said. */
export function auditIdFor(adminId: string | null | undefined): string {
  return !adminId || adminId === SUPER_ADMIN_ID ? "admin" : adminId;
}

export type AdminIdentity = {
  id: string;
  /** Where the sign-in code goes. Null for a Super Admin with no ADMIN_EMAIL. */
  email: string | null;
  name: string;
  role: AdminRole;
  /** The name written on the session and in the audit trail. */
  username: string;
  /** Changes when the credential does; a session opened with another one is over. */
  credentialTag: string | null;
};

export function normaliseAdminEmail(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase();
}

function configured(name: "ADMIN_EMAIL" | "ADMIN_USERNAME"): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

/** The name the Super Admin's sessions and audit rows carry, however they signed in. */
export function superAdminUsername(): string | null {
  return configured("ADMIN_USERNAME") ?? configured("ADMIN_EMAIL");
}

export function superAdminEmail(): string | null {
  return configured("ADMIN_EMAIL");
}

/** Whether a typed address or name is the Super Admin's (constant time on each). */
export function isSuperAdminName(typed: string): boolean {
  const email = configured("ADMIN_EMAIL");
  const username = configured("ADMIN_USERNAME");
  const byEmail =
    email !== null && constantTimeEquals(normaliseAdminEmail(typed), normaliseAdminEmail(email));
  const byUsername = username !== null && constantTimeEquals(typed.trim(), username);
  return byEmail || byUsername;
}

function tag(...parts: string[]): string | null {
  try {
    return crypto
      .createHmac("sha256", getPurposeKey("session"))
      .update(`admin-credential:${JSON.stringify(parts)}`)
      .digest("hex");
  } catch {
    // No key material in production. A session cannot be opened without it either.
    return null;
  }
}

export function superAdminIdentity(): AdminIdentity {
  return {
    id: SUPER_ADMIN_ID,
    email: superAdminEmail(),
    name: "Super Admin",
    role: "SUPER_ADMIN",
    username: superAdminUsername() ?? "admin",
    credentialTag: tag(
      "super",
      configured("ADMIN_EMAIL") ?? "",
      configured("ADMIN_USERNAME") ?? "",
      process.env.ADMIN_PASSWORD ?? "",
    ),
  };
}

export function adminUserName(user: Pick<AdminUser, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

/** The person a row is, while they may sign in: a password chosen, not disabled or deleted. */
export function identityOf(user: AdminUser): AdminIdentity | null {
  if (user.deletedAt || user.disabledAt || !user.passwordHash || !user.email) return null;
  if (!isAssignableRole(user.role)) return null;
  return {
    id: user.id,
    email: user.email,
    name: adminUserName(user),
    role: user.role,
    username: user.email,
    credentialTag: tag("admin", user.id, user.passwordHash),
  };
}

/** Compared against when no row matches, so an unknown address costs what a known one does. */
let dummyHash: Promise<string> | null = null;
function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(crypto.randomBytes(32).toString("base64url"));
  return dummyHash;
}

export async function verifySuperAdmin(typed: string, password: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  // Missing configuration turns the Super Admin's sign-in off rather than accepting anything.
  if (!expected || !superAdminUsername()) return false;
  // Both run before they are combined, so a wrong name and a wrong password cost the same.
  const nameOk = isSuperAdminName(typed);
  const passwordOk = await verifyAdminPassword(expected, password);
  return nameOk && passwordOk;
}

/**
 * Check a typed address and password. Null for every kind of refusal: a wrong password, an
 * unknown address, a disabled or deleted admin and an invitation not yet accepted all look
 * the same and take the same work.
 */
export async function authenticateAdmin(
  typed: string,
  password: string,
): Promise<AdminIdentity | null> {
  const isSuper = isSuperAdminName(typed);
  let user: AdminUser | null = null;
  if (!isSuper) {
    try {
      user =
        (await prisma.adminUser.findUnique({ where: { email: normaliseAdminEmail(typed) } })) ??
        null;
    } catch (error) {
      logger.error("admin.identity.lookup_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  const [superOk, ownOk] = await Promise.all([
    verifySuperAdmin(typed, password),
    dummyPasswordHash().then((dummy) => verifyPassword(user?.passwordHash ?? dummy, password)),
  ]);
  if (superOk) return superAdminIdentity();
  return user && ownOk ? identityOf(user) : null;
}

export type SessionIdentity =
  | { ok: true; identity: AdminIdentity }
  /** `changed`: the person or their credential is no longer the one the session was for. */
  | { ok: false; reason: "changed" | "indeterminate" };

/**
 * Whose a session is, read afresh for every request, so a disabled, deleted or re-roled
 * admin is stopped on the next click whatever their cookie says.
 */
export async function identityForSession(session: {
  adminId?: string | null;
  adminUsername: string;
  credentialTag?: string | null;
}): Promise<SessionIdentity> {
  const adminId = session.adminId ?? SUPER_ADMIN_ID;
  if (adminId === SUPER_ADMIN_ID) {
    const identity = superAdminIdentity();
    const expected = superAdminUsername();
    // The name is compared even without a tag: a row opened by the release before this one
    // carries no tag, and one that names somebody else is never the Super Admin's.
    if (expected && session.adminUsername && !constantTimeEquals(session.adminUsername, expected)) {
      return { ok: false, reason: "changed" };
    }
    if (session.credentialTag && session.credentialTag !== identity.credentialTag) {
      return { ok: false, reason: "changed" };
    }
    return { ok: true, identity };
  }

  let user: AdminUser | null;
  try {
    user = (await prisma.adminUser.findUnique({ where: { id: adminId } })) ?? null;
  } catch (error) {
    logger.error("admin.identity.session_lookup_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, reason: "indeterminate" };
  }
  const identity = user ? identityOf(user) : null;
  if (!identity || !session.credentialTag || session.credentialTag !== identity.credentialTag) {
    return { ok: false, reason: "changed" };
  }
  return { ok: true, identity };
}

/**
 * Where the sign-in code of a password-verified session goes: always the address on file for
 * the person signing in, never one from the request. Null when there is none, or when they
 * may no longer sign in.
 */
export async function codeAddressFor(adminId: string | null | undefined): Promise<string | null> {
  if (!adminId || adminId === SUPER_ADMIN_ID) return superAdminEmail();
  try {
    const user = await prisma.adminUser.findUnique({ where: { id: adminId } });
    return user ? (identityOf(user)?.email ?? null) : null;
  } catch {
    return null;
  }
}
