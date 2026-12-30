import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { foundSentence, mixedRow } from "@/components/admin/support/shell/model";
import { answerSupport } from "@/lib/support/http";
import { searchTickets, searchWords } from "@/lib/support/lists";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tickets by name, email address, subject or number, Spam included: `{ q }`. A POST although it
 * changes nothing, so that a name or an address typed here is in no URL; it is in no log and no
 * audit row either. `message` is what is said aloud.
 */
export async function POST(req: NextRequest) {
  const gate = await gateAdminApiCall(req, { permission: "support.read" });
  if (!gate.ok) return gate.response;
  return answerSupport(req, gate.admin, async (call) => {
    if (!(await call.under("supportSearch"))) return call.failed("rate");
    const words = searchWords((await call.fields())?.["q"]);
    if (words === null) return call.failed("search_words");
    const { rows, more } = await searchTickets(words);
    const now = new Date();
    return Response.json(
      {
        ok: true,
        message: foundSentence(rows.length, more),
        tickets: rows.map((row) => mixedRow(row, now)),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
