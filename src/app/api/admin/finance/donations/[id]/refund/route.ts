import type { NextRequest } from "next/server";

import { field, openAdminForm } from "@/lib/admin/form-routes";
import { writeAudit } from "@/lib/audit";
import { checkRefund, isRefundReason, refundGift } from "@/lib/finance/refund";
import { type OutcomeCode, outcomePath } from "@/lib/finance/words";
import { parseAmountToCents } from "@/lib/give/fee";
import { getClientIpOrNull, getUserAgent, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/**
 * Refund a donation, or with `intent` "check" ask Stripe about the refund that is waiting. The
 * donation's page says how it went. Both are safe to send twice (lib/finance/refund.ts).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const opened = await openAdminForm(req, "finance.refund");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { id } = await params;

  const checking = field(form, "intent") === "check";
  const reason = field(form, "reason");
  const part = field(form, "amount") === "part";
  const dollars = field(form, "dollars");
  const back = (code: OutcomeCode) => {
    // What was typed comes back with whatever there is to correct; the code never does.
    const keep = { reason, amount: part ? "part" : "", dollars: part ? dollars : "" };
    const again = ["reason", "amount", "confirm", "code"].includes(code);
    return redirectTo(req, outcomePath(id, code, again ? keep : {}));
  };

  let state;
  if (checking) {
    state = await checkRefund(id, admin);
  } else {
    if (!isRefundReason(reason)) return back("reason");
    const amountCents = part ? parseAmountToCents(dollars) : null;
    if (part && !amountCents) return back("amount");
    if (field(form, "confirm") !== "1") return back("confirm");
    const code = field(form, "code");
    state = await refundGift({ donationId: id, amountCents, reason, code }, admin);
  }
  if (state === "not_found") return redirectTo(req, "/admin/finance/donations");
  // The finance audit log has the whole of it; this one keeps where it was asked from.
  await writeAudit({
    action: checking ? "finance.refund.check" : "finance.refund",
    entityType: "Donation",
    entityId: id,
    actorUsername: admin.username,
    ipAddress: getClientIpOrNull(req) ?? undefined,
    userAgent: getUserAgent(req) ?? undefined,
    newValue: { outcome: state },
  });
  return back(state);
}
