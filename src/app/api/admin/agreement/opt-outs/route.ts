import { type NextRequest } from "next/server";
import { z } from "zod";

import { writeAudit } from "@/lib/audit";
import { recordArbitrationOptOut } from "@/lib/legal/opt-out";
import { logger } from "@/lib/observability";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { getClientIpOrNull, getUserAgent, redirectTo } from "@/lib/security/request";

const PAGE = "/admin/agreement";

const formSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  // A date input: YYYY-MM-DD, the day the opt-out email was received.
  receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ticketRef: z.string().trim().max(80).optional(),
});

/**
 * Records an arbitration opt-out from the support ticket it came in on (Agreement
 * section 21(l)). A plain form post from /admin/agreement; the page then says what was
 * recorded. The email address goes into a keyed fingerprint only, and never into the
 * address bar or the audit log.
 */
export async function POST(req: NextRequest) {
  const gate = await gateAdminApiCall(req);
  if (!gate.ok) return redirectTo(req, "/admin/login");
  const { admin } = gate;

  const form = await req.formData().catch(() => null);
  const parsed = formSchema.safeParse({
    email: form?.get("email"),
    receivedOn: form?.get("receivedOn"),
    ticketRef: (form?.get("ticketRef") as string | null) || undefined,
  });
  if (!parsed.success) return redirectTo(req, `${PAGE}?optout=invalid#opt-outs`);
  const receivedAt = new Date(`${parsed.data.receivedOn}T12:00:00.000Z`);
  if (Number.isNaN(receivedAt.getTime()) || receivedAt.getTime() > Date.now() + 86_400_000) {
    return redirectTo(req, `${PAGE}?optout=invalid#opt-outs`);
  }

  try {
    const recorded = await recordArbitrationOptOut({
      email: parsed.data.email,
      receivedAt,
      ticketRef: parsed.data.ticketRef ?? null,
      recordedBy: admin.username,
    });
    await writeAudit({
      action: "admin.agreement.opt_out.record",
      entityType: "LegalOptOut",
      entityId: recorded.id,
      newValue: {
        matchedAccount: Boolean(recorded.userId),
        inTime: recorded.inTime,
        ticketRef: parsed.data.ticketRef ?? null,
      } as never,
      actorUsername: admin.username,
      ipAddress: getClientIpOrNull(req),
      userAgent: getUserAgent(req),
    });
    return redirectTo(req, `${PAGE}?optout=${encodeURIComponent(recorded.id)}#opt-outs`);
  } catch (error) {
    logger.error("legal.opt_out.record_failed", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return redirectTo(req, `${PAGE}?optout=failed#opt-outs`);
  }
}
