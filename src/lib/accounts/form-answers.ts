import type { NextRequest } from "next/server";

import { writeAudit } from "@/lib/audit";
import type { AdminPrincipal } from "@/lib/auth";
import { getClientIpOrNull, getUserAgent, redirectTo } from "@/lib/security/request";
import type { AccountDone, AccountForm, AccountProblem } from "./outcomes";

/**
 * What the routes behind an account's page share (/api/admin/accounts/[userId]/…). Each is a
 * plain form post answered with a redirect to the page, by a code from ./outcomes.ts.
 */

export type MemberRouteContext = { params: Promise<{ userId: string }> };

export function memberPath(userId: string): string {
  return `/admin/accounts/${encodeURIComponent(userId)}`;
}

export function answerDone(req: NextRequest, userId: string, code: AccountDone): Response {
  return redirectTo(req, `${memberPath(userId)}?done=${code}`);
}

/** `at` names the form, which says it beside its field; without one the page says it first. */
export function answerProblem(
  req: NextRequest,
  userId: string,
  code: AccountProblem,
  at?: AccountForm,
): Response {
  if (code === "missing") return redirectTo(req, "/admin/accounts?problem=missing");
  return redirectTo(req, `${memberPath(userId)}?problem=${code}${at ? `&at=${at}` : ""}`);
}

/**
 * The audit trail's row, beside the one in the moderation log. By the account's id alone, and
 * never the note: a deletion does not have to find it here too.
 */
export async function auditMemberAction(
  req: NextRequest,
  admin: AdminPrincipal,
  event: { action: string; userId: string; details?: Record<string, unknown> },
): Promise<void> {
  await writeAudit({
    action: event.action,
    entityType: "User",
    entityId: event.userId,
    actorUsername: admin.username,
    ipAddress: getClientIpOrNull(req) ?? undefined,
    userAgent: getUserAgent(req) ?? undefined,
    newValue: event.details,
  });
}
