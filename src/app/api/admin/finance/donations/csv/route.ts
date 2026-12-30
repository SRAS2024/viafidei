import type { NextRequest } from "next/server";

import { prisma } from "@/lib/db/client";
import { recordFinance } from "@/lib/finance/audit";
import { csvFile } from "@/lib/finance/csv";
import { filterQuery, giftsWhere, readFilter, search } from "@/lib/finance/donations";
import { donationRows } from "@/lib/finance/export";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/** The donations a filter names, as a CSV file. The download is written down before it starts. */
export async function GET(req: NextRequest) {
  const gate = await gateAdminApiCall(req, { permission: "finance.report" });
  if (!gate.ok) {
    return gate.response.status === 401 ? redirectTo(req, "/admin/login") : gate.response;
  }
  const filter = readFilter(Object.fromEntries(req.nextUrl.searchParams));
  const chosen = filterQuery(filter);
  const found = await search(filter);
  // Half a search would make half a file: the page says what is wrong instead.
  if (found.problem) return redirectTo(req, `/admin/finance/donations?${chosen}`);

  const file = `via-fidei-donations${filter.from ? `-from-${filter.from}` : ""}${filter.to ? `-to-${filter.to}` : ""}.csv`;
  await recordFinance(prisma, gate.admin, {
    action: "export.donations",
    // What was searched for can be a donor's name or address, so only that there was one.
    detail: { file, status: filter.status || "any", searched: filter.q !== "" },
  });
  return csvFile(file, donationRows(giftsWhere(filter, found)));
}
