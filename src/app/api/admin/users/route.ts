import { type NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { wholeNumberParam } from "@/lib/http/query";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { MAX_PAGE_NUMBER } from "@/lib/content-shared/list-page";
import { listAdminUsers } from "@/lib/data/admin-users";

export async function GET(req: NextRequest) {
  // Read-only, but still through the central gate: CSRF is a no-op on a safe
  // method while banned-device and admin-session enforcement still apply.
  const gate = await gateAdminApiCall(req, { permission: "accounts.read" });
  if (!gate.ok) return gate.response;

  const url = new URL(req.url);
  const search = url.searchParams.get("q") ?? undefined;
  const page = wholeNumberParam(url.searchParams.get("page"), {
    fallback: 1,
    min: 1,
    max: MAX_PAGE_NUMBER,
  });
  const pageSize = wholeNumberParam(url.searchParams.get("pageSize"), {
    fallback: 20,
    min: 1,
    max: 100,
  });

  try {
    const result = await listAdminUsers({ search, page, pageSize });
    return jsonOk({
      users: result.rows.map((u) => ({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        language: u.language,
        createdAt: u.createdAt.toISOString(),
        emailVerified: u.emailVerified,
        role: u.role,
      })),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      pageCount: result.pageCount,
    });
  } catch {
    return jsonError("server_error");
  }
}
