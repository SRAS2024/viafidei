/**
 * The server stores the current Agreement version's rows when it starts
 * (docs/legal/implementation.md §2), so the next version can tell how far back an
 * acceptance still counts even if no one accepted this one. A failure there never stops
 * the other startup tasks.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ensureAgreementVersionStored = vi.fn();
const seedChecklistFirst = vi.fn();
const info = vi.fn();
const warn = vi.fn();
const prisma = { $queryRaw: vi.fn(async () => [{ "?column?": 1 }]) };

vi.mock("@/lib/db/client", () => ({ prisma }));
vi.mock("@/lib/db/tables", () => ({ checkRequiredTables: async () => undefined }));
vi.mock("@/lib/startup/ensure-email-tables", () => ({
  ensureAccountEmailTables: async () => undefined,
}));
vi.mock("@/lib/checklist/seed", () => ({
  seedChecklistFirst: (...a: unknown[]) => seedChecklistFirst(...a),
}));
vi.mock("@/lib/legal/acceptance", () => ({
  ensureAgreementVersionStored: (...a: unknown[]) => ensureAgreementVersionStored(...a),
}));
vi.mock("@/lib/observability/logger", () => ({
  logger: {
    info: (...a: unknown[]) => info(...a),
    warn: (...a: unknown[]) => warn(...a),
    error: vi.fn(),
  },
}));

import { AGREEMENT_VERSION } from "@/lib/legal/agreement";

async function start() {
  vi.resetModules();
  const { runStartupTasks } = await import("@/lib/startup/auto-seed");
  await runStartupTasks();
}

beforeEach(() => {
  vi.clearAllMocks();
  seedChecklistFirst.mockResolvedValue({ sources: 0, checklists: 0 });
});

describe("startup", () => {
  it("stores the current Agreement version's rows", async () => {
    ensureAgreementVersionStored.mockResolvedValue(true);
    await start();
    expect(ensureAgreementVersionStored).toHaveBeenCalledWith(prisma);
    expect(info).toHaveBeenCalledWith("startup.agreement_version_stored", {
      version: AGREEMENT_VERSION,
    });
    expect(seedChecklistFirst).toHaveBeenCalled();
  });

  it("goes on with the other tasks when storing fails", async () => {
    ensureAgreementVersionStored.mockRejectedValue(new Error("db busy"));
    await start();
    expect(warn).toHaveBeenCalledWith("startup.agreement_version_store_failed", {
      version: AGREEMENT_VERSION,
      error: "db busy",
    });
    expect(seedChecklistFirst).toHaveBeenCalled();
  });

  it("says nothing more when a stored row holds other words (already logged as critical)", async () => {
    ensureAgreementVersionStored.mockResolvedValue(false);
    await start();
    expect(info).not.toHaveBeenCalledWith("startup.agreement_version_stored", expect.anything());
    expect(seedChecklistFirst).toHaveBeenCalled();
  });
});
