/**
 * The admin API's lists of media and of the log: how many rows an address asks for, read as
 * the database can use it. `?take=1e30` and `?take=Infinity` were a server error.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const listRecentMedia = vi.fn();
const listAuditLogs = vi.fn();
vi.mock("@/lib/data/media", () => ({
  listRecentMedia: (...args: unknown[]) => listRecentMedia(...args),
  createMediaAsset: vi.fn(),
}));
vi.mock("@/lib/data/audit-log", () => ({
  listAuditLogs: (...args: unknown[]) => listAuditLogs(...args),
}));
vi.mock("@/lib/audit", () => ({ writeAudit: vi.fn() }));
vi.mock("@/lib/security/admin-gate", () => ({
  gateAdminApiCall: async () => ({ ok: true, admin: { username: "admin" } }),
}));

import { GET as auditGet } from "@/app/api/admin/audit/route";
import { GET as mediaGet } from "@/app/api/admin/media/route";

beforeEach(() => {
  listRecentMedia.mockReset().mockResolvedValue([]);
  listAuditLogs.mockReset().mockResolvedValue({ items: [], nextCursor: null });
});

describe.each([
  ["media", mediaGet, () => listRecentMedia.mock.lastCall![0], 60],
  ["audit", auditGet, () => listAuditLogs.mock.lastCall![0].take, 50],
])("GET /api/admin/%s", (name, GET, taken, usual) => {
  it.each([
    ["", usual],
    ["?take=many", usual],
    ["?take=25", 25],
    ["?take=2.5", 2],
    ["?take=-3", 1],
    ["?take=1e30", 200],
    ["?take=Infinity", 200],
  ])("%s", async (query, take) => {
    const req = new Request(`http://localhost/api/admin/${name}${query}`);
    expect((await GET(req as unknown as NextRequest)).status).toBe(200);
    expect(taken()).toBe(take);
  });
});
