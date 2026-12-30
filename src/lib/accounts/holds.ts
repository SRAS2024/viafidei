import type { Prisma } from "@prisma/client";

import {
  recordMemberAction,
  type HoldReason,
  type MemberActor,
} from "@/lib/accounts/member-actions";
import { endSignInsWithin } from "@/lib/auth/account";
import { AccountGoneError, withMember } from "@/lib/db/member";

/**
 * Putting an account on hold, lifting the hold, signing a member out, and a note.
 *
 * While `User.heldAt` is set, no sign-in of the account works. Holding ends every sign-in
 * there is, and the hold itself is asked again wherever one is made or used: both log ins
 * (api/auth/login, api/v1/auth/login), the website's session (auth/web-session.ts), an app's
 * access token and its refresh (auth/app-session.ts). So a log in that was on its way at that
 * moment opens nothing either. Nothing the member saved is touched, and somebody who writes to
 * support can still have the account deleted or be sent what it holds.
 *
 * Each of these and its row in the log are one transaction that holds the member's row: neither
 * is ever there alone, and of two presses at once the second finds what the first did.
 */

type Held = { heldAt: Date | null };

async function onMember<T>(
  userId: string,
  work: (tx: Prisma.TransactionClient, member: Held) => Promise<T>,
): Promise<T | "missing"> {
  try {
    return await withMember(
      userId,
      async (tx) => {
        const member = await tx.user.findFirst({
          where: { id: userId, role: "USER" },
          select: { heldAt: true },
        });
        return member ? work(tx, member) : "missing";
      },
      { oneAtATime: true },
    );
  } catch (error) {
    if (error instanceof AccountGoneError) return "missing";
    throw error;
  }
}

export function holdMember(input: {
  userId: string;
  reason: HoldReason;
  note: string;
  by: MemberActor;
  now?: Date;
}): Promise<"held" | "already" | "missing"> {
  const { userId, reason, note, by, now = new Date() } = input;
  return onMember(userId, async (tx, member) => {
    if (member.heldAt) return "already";
    await tx.user.update({ where: { id: userId }, data: { heldAt: now } });
    await endSignInsWithin(tx, userId);
    await recordMemberAction(tx, { userId, kind: "held", reason, note, by, at: now });
    return "held";
  });
}

export function liftMemberHold(input: {
  userId: string;
  note: string;
  by: MemberActor;
  now?: Date;
}): Promise<"lifted" | "not_held" | "missing"> {
  const { userId, note, by, now = new Date() } = input;
  return onMember(userId, async (tx, member) => {
    if (!member.heldAt) return "not_held";
    await tx.user.update({ where: { id: userId }, data: { heldAt: null } });
    // A log in that raced with the hold left a sign-in that opened nothing: it must not come
    // alive now.
    await endSignInsWithin(tx, userId);
    await recordMemberAction(tx, { userId, kind: "lifted", note, by, at: now });
    return "lifted";
  });
}

/** Ends every sign-in of the account; the member can log in again at once. */
export function signMemberOut(input: {
  userId: string;
  note: string;
  by: MemberActor;
}): Promise<"signed_out" | "none" | "missing"> {
  const { userId, note, by } = input;
  return onMember(userId, async (tx) => {
    if ((await endSignInsWithin(tx, userId)) === 0) return "none";
    await recordMemberAction(tx, { userId, kind: "signed-out", note, by });
    return "signed_out";
  });
}

/** One sign-in: a website session's row, or an app's. */
export type MemberSessionRef = { place: "website" | "app"; id: string };

/** Ends one sign-in. "gone" when it had already ended. */
export function endMemberSession(input: {
  userId: string;
  session: MemberSessionRef;
  note: string;
  by: MemberActor;
}): Promise<"ended" | "gone" | "missing"> {
  const { userId, session, note, by } = input;
  const where = { id: session.id, userId };
  return onMember(userId, async (tx) => {
    let device: string | null | undefined;
    if (session.place === "website") {
      const row = await tx.session.findFirst({ where, select: { deviceLabel: true } });
      if (row) device = row.deviceLabel ?? "A browser";
      await tx.session.deleteMany({ where });
    } else {
      device = (await tx.appSession.findFirst({ where, select: { deviceName: true } }))?.deviceName;
      await tx.appSession.deleteMany({ where });
    }
    if (!device) return "gone";
    await recordMemberAction(tx, { userId, kind: "session-ended", note: `${device}. ${note}`, by });
    return "ended";
  });
}

export function noteOnMember(input: {
  userId: string;
  note: string;
  by: MemberActor;
}): Promise<"noted" | "missing"> {
  const { userId, note, by } = input;
  return onMember(userId, async (tx) => {
    await recordMemberAction(tx, { userId, kind: "note", note, by });
    return "noted" as const;
  });
}
