import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerSupport } from "@/lib/support/http";
import { supportReturnPath } from "@/lib/support/list-names";
import { setAvailability } from "@/lib/support/routing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * This admin's own Availability switch: `{ available: true | false }`. A plain form also sends
 * `return`, the Support page it was on.
 */
export async function POST(req: NextRequest) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerSupport(req, gate.admin, async (call) => {
    if (!(await call.under("supportWrite"))) return call.failed("rate");
    const fields = await call.fields();
    call.back = supportReturnPath(fields?.["return"]);
    const wanted = fields?.["available"];
    if (wanted !== "true" && wanted !== "false") return call.failed("invalid");
    const available = await setAvailability(call.actor, wanted === "true");
    await call.record("support.availability", call.actor.id, { available });
    return call.done(available ? "available" : "unavailable", { data: { available } });
  });
}
