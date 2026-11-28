import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { eraseSupportConversations } from "@/lib/auth/erase-hooks";

/**
 * Merge-order gate. Settings, the public /account-deletion page (Google Play's deletion
 * URL) and docs/api-v1.md §7.4 tell members that deleting their account erases their
 * Via Fidei support conversations. Today there is no support storage, so that holds.
 * The moment support conversations can be stored (src/lib/support, or a Support* model),
 * this fails until eraseSupportConversations really erases them.
 */
const root = path.resolve(__dirname, "../..");

function supportStorageExists(): boolean {
  if (fs.existsSync(path.join(root, "src/lib/support"))) return true;
  const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
  return /^model\s+Support\w*\s*\{/m.test(schema);
}

describe("account deletion erases support conversations", () => {
  it("is wired before any support conversation can be stored", async () => {
    if (!supportStorageExists()) {
      expect(await eraseSupportConversations("user-without-support")).toBe("none");
      return;
    }
    // Support storage exists: the hook must no longer be the no-op.
    const source = fs.readFileSync(path.join(root, "src/lib/auth/erase-hooks.ts"), "utf8");
    expect(source).not.toMatch(/return "none";/);
  });
});
