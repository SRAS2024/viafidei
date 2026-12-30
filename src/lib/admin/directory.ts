import crypto from "node:crypto";
import { Prisma, type AdminAccessToken, type AdminUser } from "@prisma/client";

import { revokeAdminSessionsFor } from "../auth/admin-session";
import { hashPassword, verifyPassword } from "../auth/password";
import { prisma } from "../db/client";
import { activeForLabel } from "./active-for";
import { adminUserName, isSuperAdminName, normaliseAdminEmail } from "./identity";
import { ADMIN_LIMIT, MAX_NAME, MIN_ADMIN_PASSWORD_LENGTH } from "./directory-rules";
import { isAssignableRole, type AssignableRole } from "./permissions";

/**
 * The people the Super Admin adds: at most ADMIN_LIMIT, Admins and Support Admins together.
 *
 * Everybody here signs in with their email address, a password they chose from an emailed
 * link, and a six-digit code sent to that address. The Super Admin never learns a password
 * and never sees a link. Disabling, deleting, or changing somebody's role, address or
 * password ends every session they have, in the same transaction as the change.
 *
 * Every write that could pass the limit or give two people one address runs under one
 * advisory lock, so two requests at the same moment cannot both be let through.
 */

export const LINK_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_EMAIL = 254;
const MAX_PASSWORD = 256;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** Any fixed number: it names this directory's lock to Postgres. */
const DIRECTORY_LOCK = 200_200_200;

/**
 * Every refusal, by the short code a form posted without JavaScript is sent back with. The
 * sentence is never put in the address, where a link could make the console say anything.
 */
export const DIRECTORY_REFUSALS = {
  full: `You already have ${ADMIN_LIMIT} admins, the most allowed: Admins and Support Admins count together. Delete one before adding another.`,
  super_email: "That is the Super Admin’s own address. Use another one.",
  taken: "That email address already belongs to another admin.",
  email: "Enter a working email address; sign-in codes and links go there.",
  first: `A first name is 1 to ${MAX_NAME} characters.`,
  last: `A last name is 1 to ${MAX_NAME} characters.`,
  role: "Choose a role: Admin or Support Admin.",
  same_role: "They already have that role. Nothing was changed.",
  missing: "There is no such admin.",
  disabled: "They are disabled, so no link can be sent. Turn their sign-in back on first.",
  nothing: "Nothing was changed.",
  link: "That link has expired or has already been used. Use “Forgot password” on the sign-in page to have a new one emailed to you.",
  confirm_email: "That is not the email address this link was sent to.",
  weak: `That password is not accepted. Use at least ${MIN_ADMIN_PASSWORD_LENGTH} characters and avoid common ones; a long ordinary phrase is best.`,
  current: "Your current password is not right.",
  same_password: "Choose a password different from the current one.",
  mail: "The email did not go out. Use “Resend invitation” or “Email a password reset link” on their page to try again.",
  form: "That form could not be read. Fill it in again.",
  failed: "That did not go through. Nothing was changed. Try again in a moment.",
} as const;

export type DirectoryRefusal = keyof typeof DIRECTORY_REFUSALS;

export type DirectoryResult<T> = { ok: true; value: T } | { ok: false; code: DirectoryRefusal };

const refuse = (code: DirectoryRefusal) => ({ ok: false as const, code });

export function refusalSentence(code: string | undefined): string | null {
  if (code === undefined || !Object.hasOwn(DIRECTORY_REFUSALS, code)) return null;
  return DIRECTORY_REFUSALS[code as DirectoryRefusal];
}

type Tx = Prisma.TransactionClient;

async function inDirectory<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(${DIRECTORY_LOCK}::bigint)`);
    return work(tx);
  });
}

function nameProblem(value: string): boolean {
  return value.length === 0 || value.length > MAX_NAME;
}

export function adminEmailProblem(email: string): boolean {
  return email.length > MAX_EMAIL || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email);
}

/** Long enough beats complicated; only the passwords everybody tries first are turned away. */
const COMMON =
  /^(?:(.)\1+|(?:password|passwort|qwerty|letmein|welcome|admin|viafidei|123456)+[\W\d]*)$/i;

export function adminPasswordProblem(password: string, email?: string | null): boolean {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD) return true;
  if (COMMON.test(password.replace(/\s+/g, ""))) return true;
  return Boolean(email) && password.toLowerCase().includes(email!.toLowerCase());
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

export type AdminUserWithInvite = AdminUser & {
  accessTokens: Pick<AdminAccessToken, "kind" | "expiresAt" | "usedAt">[];
};

const withLiveInvite = {
  accessTokens: {
    where: { kind: "INVITE", usedAt: null },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { kind: true, expiresAt: true, usedAt: true },
  },
} satisfies Prisma.AdminUserInclude;

export async function listAdmins(): Promise<AdminUserWithInvite[]> {
  return prisma.adminUser.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    include: withLiveInvite,
  });
}

export async function findAdmin(id: string): Promise<AdminUserWithInvite | null> {
  if (!/^[a-z0-9]{8,64}$/i.test(id)) return null;
  return prisma.adminUser.findUnique({ where: { id }, include: withLiveInvite });
}

/** Everybody an admin id may name in history, deleted people included: id to name. */
export async function adminNames(ids: readonly string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>([["super", "Super Admin"]]);
  const wanted = [...new Set(ids)].filter((id) => id !== "super");
  if (wanted.length === 0) return names;
  const rows = await prisma.adminUser.findMany({ where: { id: { in: wanted } } });
  for (const row of rows) names.set(row.id, adminUserName(row));
  return names;
}

/** Written once both steps of a sign-in are done. Best effort: it decides nothing. */
export async function recordAdminSignIn(id: string | null, now: Date = new Date()): Promise<void> {
  if (!id || id === "super") return;
  await prisma.adminUser.update({ where: { id }, data: { lastSignInAt: now } }).catch(() => null);
}

export type AdminStatus =
  | { kind: "active" }
  | { kind: "invited"; expiresAt: Date }
  | { kind: "invite_expired" }
  | { kind: "disabled" };

export function adminStatus(user: AdminUserWithInvite, now: Date): AdminStatus {
  if (user.disabledAt) return { kind: "disabled" };
  if (user.passwordHash) return { kind: "active" };
  const invite = user.accessTokens[0];
  if (invite && invite.expiresAt.getTime() > now.getTime()) {
    return { kind: "invited", expiresAt: invite.expiresAt };
  }
  return { kind: "invite_expired" };
}

export function activeForText(user: Pick<AdminUser, "createdAt" | "passwordHash">, now: Date) {
  return user.passwordHash ? activeForLabel(user.createdAt, now) : "Not yet";
}

/* ------------------------------------------------------------------ */
/* Adding and changing people                                          */
/* ------------------------------------------------------------------ */

export type AdminDetails = { firstName: string; lastName: string; email: string };

function detailsProblem(input: AdminDetails): DirectoryRefusal | null {
  if (nameProblem(input.firstName)) return "first";
  if (nameProblem(input.lastName)) return "last";
  if (adminEmailProblem(input.email)) return "email";
  if (isSuperAdminName(input.email)) return "super_email";
  return null;
}

function clean(input: AdminDetails): AdminDetails {
  return {
    firstName: input.firstName.normalize("NFC").replace(/\s+/g, " ").trim(),
    lastName: input.lastName.normalize("NFC").replace(/\s+/g, " ").trim(),
    email: normaliseAdminEmail(input.email),
  };
}

/** The link's secret, once: only its SHA-256 is stored. */
export type IssuedLink = { user: AdminUser; token: string; kind: "INVITE" | "RESET" };

function digest(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/** A fresh link; every earlier one stops working. */
async function mintLink(tx: Tx, user: AdminUser, now: Date): Promise<IssuedLink> {
  const token = crypto.randomBytes(32).toString("base64url");
  const kind = user.passwordHash ? "RESET" : "INVITE";
  await tx.adminAccessToken.deleteMany({ where: { adminId: user.id } });
  await tx.adminAccessToken.create({
    data: {
      adminId: user.id,
      kind,
      tokenHash: digest(token),
      expiresAt: new Date(now.getTime() + LINK_TTL_MS),
      createdAt: now,
    },
  });
  return { user, token, kind };
}

export async function addAdmin(
  input: AdminDetails & { role: unknown; createdBy: string },
  now: Date = new Date(),
): Promise<DirectoryResult<IssuedLink>> {
  const details = clean(input);
  const problem = detailsProblem(details);
  if (problem) return refuse(problem);
  const role = input.role;
  if (!isAssignableRole(role)) return refuse("role");
  return inDirectory(async (tx) => {
    if ((await tx.adminUser.count({ where: { deletedAt: null } })) >= ADMIN_LIMIT) {
      return refuse("full");
    }
    if (await tx.adminUser.findUnique({ where: { email: details.email } })) return refuse("taken");
    const user = await tx.adminUser.create({
      data: { ...details, role, createdBy: input.createdBy, createdAt: now },
    });
    return { ok: true, value: await mintLink(tx, user, now) };
  });
}

/** The row, while it is not deleted. */
async function live(tx: Tx, id: string): Promise<AdminUser | null> {
  return tx.adminUser.findFirst({ where: { id, deletedAt: null } });
}

/** An address change also replaces an unused invitation, which went to the old address. */
export async function updateAdmin(
  id: string,
  input: AdminDetails,
  now: Date = new Date(),
): Promise<DirectoryResult<{ before: AdminUser; user: AdminUser; link: IssuedLink | null }>> {
  const details = clean(input);
  const problem = detailsProblem(details);
  if (problem) return refuse(problem);
  return inDirectory(async (tx) => {
    const before = await live(tx, id);
    if (!before) return refuse("missing");
    const moved = before.email !== details.email;
    if (!moved && before.firstName === details.firstName && before.lastName === details.lastName) {
      return refuse("nothing");
    }
    if (moved && (await tx.adminUser.findUnique({ where: { email: details.email } }))) {
      return refuse("taken");
    }
    const user = await tx.adminUser.update({ where: { id }, data: details });
    let link: IssuedLink | null = null;
    if (moved) {
      await revokeAdminSessionsFor(id, "admin_email_changed", { client: tx, now });
      await tx.adminAccessToken.deleteMany({ where: { adminId: id } });
      if (!user.passwordHash && !user.disabledAt) link = await mintLink(tx, user, now);
    }
    return { ok: true, value: { before, user, link } };
  });
}

export async function changeAdminRole(
  id: string,
  role: unknown,
  now: Date = new Date(),
): Promise<DirectoryResult<{ before: AdminUser; user: AdminUser }>> {
  if (!isAssignableRole(role)) return refuse("role");
  return inDirectory(async (tx) => {
    const before = await live(tx, id);
    if (!before) return refuse("missing");
    if (before.role === role) return refuse("same_role");
    const user = await tx.adminUser.update({ where: { id }, data: { role } });
    await revokeAdminSessionsFor(id, "admin_role_changed", { client: tx, now });
    return { ok: true, value: { before, user } };
  });
}

export async function setAdminDisabled(
  id: string,
  disabled: boolean,
  now: Date = new Date(),
): Promise<DirectoryResult<AdminUser>> {
  return inDirectory(async (tx) => {
    const before = await live(tx, id);
    if (!before) return refuse("missing");
    if (Boolean(before.disabledAt) === disabled) return refuse("nothing");
    const user = await tx.adminUser.update({
      where: { id },
      data: { disabledAt: disabled ? now : null },
    });
    if (disabled) {
      await tx.adminAccessToken.deleteMany({ where: { adminId: id } });
      await revokeAdminSessionsFor(id, "admin_disabled", { client: tx, now });
    }
    return { ok: true, value: user };
  });
}

/**
 * Soft: the name stays on what they worked on. The address is freed, and the password is
 * gone, so nothing about the row can sign in again.
 */
export async function deleteAdmin(
  id: string,
  now: Date = new Date(),
): Promise<DirectoryResult<AdminUser>> {
  return inDirectory(async (tx) => {
    const before = await live(tx, id);
    if (!before) return refuse("missing");
    const user = await tx.adminUser.update({
      where: { id },
      data: { deletedAt: now, email: null, formerEmail: before.email, passwordHash: null },
    });
    await tx.adminAccessToken.deleteMany({ where: { adminId: id } });
    await tx.adminSupportAvailability.deleteMany({ where: { adminId: id } });
    await revokeAdminSessionsFor(id, "admin_deleted", { client: tx, now });
    return { ok: true, value: user };
  });
}

/** Resend an invitation, or send a reset link to somebody who has a password. */
export async function issueAdminLink(
  id: string,
  now: Date = new Date(),
): Promise<DirectoryResult<IssuedLink>> {
  return inDirectory(async (tx) => {
    const user = await live(tx, id);
    if (!user) return refuse("missing");
    if (user.disabledAt) return refuse("disabled");
    return { ok: true, value: await mintLink(tx, user, now) };
  });
}

/**
 * A reset asked for on the sign-in page, by whoever typed the address. Null when nothing is
 * to be sent. An invitation still good is left alone: anybody can type an address, and
 * replacing the link would break the one the invitee was sent.
 */
export async function requestAdminReset(
  typed: string,
  now: Date = new Date(),
): Promise<IssuedLink | null> {
  const email = normaliseAdminEmail(typed);
  if (adminEmailProblem(email) || isSuperAdminName(typed)) return null;
  return inDirectory(async (tx) => {
    const user = await tx.adminUser.findUnique({ where: { email }, include: withLiveInvite });
    if (!user || user.deletedAt || user.disabledAt) return null;
    if (!user.passwordHash && (user.accessTokens[0]?.expiresAt.getTime() ?? 0) > now.getTime()) {
      return null;
    }
    return mintLink(tx, user, now);
  });
}

/* ------------------------------------------------------------------ */
/* Using a link, and one's own password                                */
/* ------------------------------------------------------------------ */

/** Whose a link is, while it works. */
export async function findByLink(token: string, now: Date = new Date()): Promise<AdminUser | null> {
  if (!TOKEN.test(token)) return null;
  const row = await prisma.adminAccessToken.findUnique({
    where: { tokenHash: digest(token) },
    include: { admin: true },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() <= now.getTime()) return null;
  return row.admin.deletedAt || row.admin.disabledAt ? null : row.admin;
}

/**
 * Set the password a link is for. The address is typed again as a check that whoever opened
 * the link knows it; the page never shows it. Every session of theirs ends.
 */
export async function acceptLink(
  input: { token: string; email: string; password: string },
  now: Date = new Date(),
): Promise<DirectoryResult<{ user: AdminUser; first: boolean }>> {
  const holder = await findByLink(input.token, now);
  if (!holder) return refuse("link");
  if (normaliseAdminEmail(input.email) !== holder.email) return refuse("confirm_email");
  if (adminPasswordProblem(input.password, holder.email)) return refuse("weak");
  const passwordHash = await hashPassword(input.password);
  return prisma
    .$transaction(async (tx) => {
      // Spending the link is the lock: of two requests with one link, only one finds it unused.
      const spent = await tx.adminAccessToken.updateMany({
        where: { tokenHash: digest(input.token), usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (spent.count !== 1) return refuse("link");
      const changed = await tx.adminUser.updateMany({
        where: { id: holder.id, email: holder.email, deletedAt: null, disabledAt: null },
        data: { passwordHash, passwordChangedAt: now, acceptedAt: holder.acceptedAt ?? now },
      });
      // Disabled, deleted or moved to another address since the link was read: undo the spend.
      if (changed.count !== 1) throw new LinkLost();
      await revokeAdminSessionsFor(holder.id, "admin_password_changed", { client: tx, now });
      const user = await tx.adminUser.findUniqueOrThrow({ where: { id: holder.id } });
      return { ok: true as const, value: { user, first: holder.passwordHash === null } };
    })
    .catch((error: unknown) => {
      if (error instanceof LinkLost) return refuse("link");
      throw error;
    });
}

class LinkLost extends Error {}

/** Change one's own password. Every session ends; the caller opens this browser's again. */
export async function changeOwnPassword(
  id: string,
  input: { current: string; next: string },
  now: Date = new Date(),
): Promise<DirectoryResult<AdminUser>> {
  const user = await prisma.adminUser.findFirst({ where: { id, deletedAt: null } });
  if (!user?.passwordHash) return refuse("missing");
  if (!(await verifyPassword(user.passwordHash, input.current))) return refuse("current");
  if (input.next === input.current) return refuse("same_password");
  if (adminPasswordProblem(input.next, user.email)) return refuse("weak");
  const passwordHash = await hashPassword(input.next);
  return prisma.$transaction(async (tx) => {
    const changed = await tx.adminUser.updateMany({
      where: { id, passwordHash: user.passwordHash, disabledAt: null, deletedAt: null },
      data: { passwordHash, passwordChangedAt: now },
    });
    if (changed.count !== 1) return refuse("failed");
    await tx.adminAccessToken.deleteMany({ where: { adminId: id } });
    return { ok: true, value: await tx.adminUser.findUniqueOrThrow({ where: { id } }) };
  });
}

export type { AssignableRole };
