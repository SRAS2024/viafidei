import type { Prisma } from "@prisma/client";

import { prisma } from "../db/client";
import { DEFAULT_LOCALE, isSupportedLocale, type Locale } from "../i18n/locales";
import { encryptAtRest } from "../security/crypto";
import { hashPassword, verifyPassword } from "./password";
import { getSession } from "./session";
import { userForSession } from "./web-session";

export type CreateUserInput = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  language?: string | null;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function resolveCreationLocale(input: string | null | undefined): Locale {
  if (input && isSupportedLocale(input)) return input;
  return DEFAULT_LOCALE;
}

/**
 * Create a User row plus its associated Profile in a single Prisma create.
 * The nested `profile: { create: ... }` runs both inserts in the same
 * implicit transaction, so a Profile that fails to write rolls back the
 * User insert too — there is no half-created user state to clean up later.
 *
 * Caller (the /api/auth/register route) is responsible for translating
 * Prisma errors (missing table, missing column, unique violation, etc.)
 * into the appropriate HTTP response and structured log lines.
 */
export async function createUser(
  input: CreateUserInput,
  opts: {
    /**
     * Runs in the same transaction as the insert: the account and what must exist with
     * it (the Via Fidei Agreement acceptance) are made together or not at all.
     */
    onCreated?: (tx: Prisma.TransactionClient, user: { id: string }) => Promise<unknown>;
  } = {},
) {
  const passwordHash = await hashPassword(input.password);
  const normalizedEmail = normalizeEmail(input.email);
  const language = resolveCreationLocale(input.language);
  const data = {
    firstName: input.firstName,
    lastName: input.lastName,
    email: normalizedEmail,
    passwordHash,
    language,
    emailEncrypted: encryptAtRest(normalizedEmail),
    nameEncrypted: encryptAtRest(`${input.firstName} ${input.lastName}`),
    profile: { create: { languageOverride: language } },
  };
  const onCreated = opts.onCreated;
  if (!onCreated) {
    return prisma.user.create({ data, include: { profile: true } });
  }
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data, include: { profile: true } });
    await onCreated(tx, user);
    return user;
  });
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
}

/**
 * A hash nobody's password matches, checked when the address is not an account's, so
 * an unknown address costs the same Argon2 work as a wrong password and the answer's
 * timing never says which it was.
 */
let decoyHash: Promise<string> | null = null;
function decoy(): Promise<string> {
  decoyHash ??= hashPassword(`decoy-${Math.random()}-${Date.now()}`);
  return decoyHash;
}

export async function authenticate(email: string, password: string) {
  const user = await findUserByEmail(email);
  if (!user || user.role !== "USER") {
    await verifyPassword(await decoy(), password).catch(() => false);
    return null;
  }
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) return null;
  return user;
}

export async function requireUser() {
  const session = await getSession();
  return userForSession(session);
}

/**
 * The same question for code that has a session in hand and needs nothing else of the
 * account: the header, deciding whether to say "signed in" on every page.
 */
export async function sessionCredentialsCurrent(session: {
  userId?: string;
  role?: "USER" | "ADMIN";
  credentialVersion?: string;
  webSessionId?: string;
}): Promise<boolean> {
  if (!session.userId) return false;
  return (await userForSession({ role: "USER", ...session })) !== null;
}
