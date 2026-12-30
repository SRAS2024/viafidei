import crypto from "node:crypto";
import type { PrismaClient, RefundCode } from "@prisma/client";

import type { AdminPrincipal } from "@/lib/auth";
import { storedAdminSessionId } from "@/lib/auth/admin-session";
import { codeAddressFor } from "@/lib/admin/identity";
import { prisma } from "@/lib/db/client";
import { renderAdminEmail } from "@/lib/email/admin-templates";
import { sendTransactionalEmail } from "@/lib/email/resend";
import { constantTimeEquals } from "@/lib/security/hash";
import { getPurposeKey } from "@/lib/security/keys";
import { rateLimit, type RatePolicy } from "@/lib/security/rate-limit";
import { usd } from "./money";
import { easternWhen } from "./periods";

/**
 * The code a refund needs, on top of being signed in: six digits emailed to the admin's own
 * address, for one gift, in the browser that asked. It lives ten minutes, takes five tries,
 * makes one refund (whose key is this code's id), and ends when another is asked for. Only
 * its keyed digest is kept. It is not the sign-in's code (lib/auth/admin-2fa.ts), nor in its
 * table: neither can stand for the other.
 */

export const REFUND_CODE_MINUTES = 10;
export const REFUND_CODE_TRIES = 5;
export const REFUND_CODE_POLICY: RatePolicy = { windowMs: 15 * 60_000, max: 5 };

export type CodeAdmin = Pick<AdminPrincipal, "id" | "adminSessionId">;

function digest(id: string, donationId: string, code: string): string {
  return crypto
    .createHmac("sha256", getPurposeKey("refund-code"))
    .update(`${id}:${donationId}:${code}`)
    .digest("hex");
}

function sessionOf(admin: CodeAdmin): string | null {
  return admin.adminSessionId ? storedAdminSessionId(admin.adminSessionId) : null;
}

/** Email a fresh code. Any earlier one stops working, also when this one cannot be sent. */
export async function sendRefundCode(
  admin: CodeAdmin,
  gift: { id: string; totalCents: number; createdAt: Date },
  now: Date = new Date(),
): Promise<"sent" | "rate" | "email"> {
  const sessionHash = sessionOf(admin);
  const to = await codeAddressFor(admin.id);
  if (!sessionHash || !to) return "email";
  if (!(await rateLimit(`refund-code:${admin.id}`, REFUND_CODE_POLICY)).ok) return "rate";

  const id = crypto.randomUUID();
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.$transaction([
    prisma.refundCode.deleteMany({
      where: { OR: [{ sessionHash }, { expiresAt: { lt: now } }] },
    }),
    prisma.refundCode.create({
      data: {
        id,
        sessionHash,
        adminId: admin.id,
        donationId: gift.id,
        codeHash: digest(id, gift.id, code),
        expiresAt: new Date(now.getTime() + REFUND_CODE_MINUTES * 60_000),
        createdAt: now,
      },
    }),
  ]);

  const email = renderAdminEmail({
    subject: "Confirm a refund",
    heading: "Confirm a refund",
    intro: `Enter this code in the console to confirm the refund. It works for ${REFUND_CODE_MINUTES} minutes, once.`,
    sections: [
      { title: "Your code", paragraphs: [code] },
      {
        title: "The donation",
        paragraphs: [`${usd(gift.totalCents)}, given ${easternWhen(gift.createdAt, now)} Eastern.`],
      },
    ],
    signoff:
      "If you did not ask to refund a donation, do not enter it, and sign out of the console.",
  });
  const sent = await sendTransactionalEmail({
    to,
    subject: email.subject,
    textBody: email.textBody,
    htmlBody: email.htmlBody,
  });
  return sent.ok && sent.delivery === "sent" ? "sent" : "email";
}

/**
 * The code a typed one matches, or null. Each look counts as a try, in the same statement that
 * finds the code, so tries sent together cannot share one. One already used is still known:
 * its refund is the one being asked about again.
 */
export async function matchRefundCode(
  admin: CodeAdmin,
  donationId: string,
  typed: string,
  now: Date = new Date(),
): Promise<RefundCode | null> {
  const sessionHash = sessionOf(admin);
  if (!sessionHash) return null;
  const live = { sessionHash, donationId, expiresAt: { gt: now } };
  const counted = await prisma.refundCode.updateMany({
    where: { ...live, tries: { lt: REFUND_CODE_TRIES } },
    data: { tries: { increment: 1 } },
  });
  if (counted.count === 0) return null;
  const row = await prisma.refundCode.findFirst({ where: live });
  const code = typed.replace(/[\s-]/g, "");
  if (!row || !/^\d{6}$/.test(code)) return null;
  return constantTimeEquals(digest(row.id, donationId, code), row.codeHash) ? row : null;
}

/** Use a code up: true for the first to ask, and never again. */
export async function spendRefundCode(
  db: Pick<PrismaClient, "refundCode">,
  id: string,
  now: Date = new Date(),
): Promise<boolean> {
  const used = await db.refundCode.updateMany({
    where: { id, usedAt: null },
    data: { usedAt: now },
  });
  return used.count === 1;
}
