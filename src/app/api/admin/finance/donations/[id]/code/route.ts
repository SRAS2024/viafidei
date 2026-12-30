import type { NextRequest } from "next/server";

import { openAdminForm } from "@/lib/admin/form-routes";
import { prisma } from "@/lib/db/client";
import { recordFinance } from "@/lib/finance/audit";
import { findGift } from "@/lib/finance/donations";
import { isWaiting, refundable } from "@/lib/finance/refund";
import { sendRefundCode } from "@/lib/finance/refund-code";
import { outcomePath } from "@/lib/finance/words";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/** "Email me a code": the first step of refunding a donation. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const opened = await openAdminForm(req, "finance.refund");
  if (!opened.ok) return opened.response;
  const { admin } = opened.call;
  const gift = await findGift((await params).id);
  if (!gift) return redirectTo(req, "/admin/finance/donations");
  if (gift.refunds.some(isWaiting)) return redirectTo(req, outcomePath(gift.id, "unknown"));
  if (refundable(gift) === 0) return redirectTo(req, outcomePath(gift.id, "not_refundable"));

  const sent = await sendRefundCode(admin, gift);
  if (sent !== "sent") return redirectTo(req, outcomePath(gift.id, sent));
  await recordFinance(prisma, admin, { action: "refund.code_sent", donationId: gift.id });
  return redirectTo(req, outcomePath(gift.id, "code_sent"));
}
