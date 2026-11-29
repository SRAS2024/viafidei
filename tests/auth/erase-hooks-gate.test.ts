import fs from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const eraseAtDesk = vi.fn();
vi.mock("@/lib/support/outbox", () => ({
  eraseSupportConversations: (...args: unknown[]) => eraseAtDesk(...args),
}));

import { eraseSupportConversations } from "@/lib/auth/erase-hooks";

/**
 * Merge-order gate. Settings, the public /account-deletion page (Google Play's deletion
 * URL) and docs/api-v1.md §7.4 tell members that deleting their account erases their
 * Via Fidei support conversations. Support conversations are stored (src/lib/support,
 * the SupportOutbox model, Averentium's desk), so the account-deletion hook must hand
 * the member to the support lane's eraser and report what it answered.
 */
const root = path.resolve(__dirname, "../..");

function supportStorageExists(): boolean {
  if (fs.existsSync(path.join(root, "src/lib/support"))) return true;
  const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
  return /^model\s+Support\w*\s*\{/m.test(schema);
}

describe("account deletion erases support conversations", () => {
  beforeEach(() => {
    eraseAtDesk.mockReset();
  });

  it("support conversations are stored, so the hook cannot be a no-op", () => {
    expect(supportStorageExists()).toBe(true);
    const source = fs.readFileSync(path.join(root, "src/lib/auth/erase-hooks.ts"), "utf8");
    expect(source).not.toMatch(/return "none";/);
    expect(source).toMatch(/from "@\/lib\/support\/outbox"/);
  });

  it.each(["erased", "queued", "failed"] as const)(
    "hands the member to the support desk eraser and reports %s",
    async (outcome) => {
      eraseAtDesk.mockResolvedValue({ outcome, ...(outcome === "erased" ? { erased: 2 } : {}) });
      expect(await eraseSupportConversations("user-42")).toBe(outcome);
      expect(eraseAtDesk).toHaveBeenCalledTimes(1);
      expect(eraseAtDesk).toHaveBeenCalledWith("user-42");
    },
  );
});
