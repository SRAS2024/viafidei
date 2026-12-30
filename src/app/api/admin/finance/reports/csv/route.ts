import type { NextRequest } from "next/server";

import { prisma } from "@/lib/db/client";
import { recordFinance } from "@/lib/finance/audit";
import { csvFile } from "@/lib/finance/csv";
import { totalsRows } from "@/lib/finance/export";
import { monthsOf, yearsOf } from "@/lib/finance/totals";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/** Donations by month of one year (`?year=2026`), or by year, as a CSV file. */
export async function GET(req: NextRequest) {
  const gate = await gateAdminApiCall(req, { permission: "finance.report" });
  if (!gate.ok) {
    return gate.response.status === 401 ? redirectTo(req, "/admin/login") : gate.response;
  }
  const asked = req.nextUrl.searchParams.get("year");
  const years = await yearsOf();
  const year = years.find((row) => row.key === asked);
  if (asked !== null && !year) return redirectTo(req, "/admin/finance/reports");

  const file = year ? `via-fidei-${year.key}-by-month.csv` : "via-fidei-by-year.csv";
  const periods = year ? await monthsOf(year.year) : years;
  await recordFinance(prisma, gate.admin, { action: "export.report", detail: { file } });
  return csvFile(file, totalsRows(periods));
}
