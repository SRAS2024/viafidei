/**
 * What an admin searched for goes into the results' address sealed, so a member's name or
 * email address is in no URL (src/lib/admin/search-token.ts).
 */
import { describe, expect, it } from "vitest";

import { openSearch, sealSearch } from "@/lib/admin/search-token";

describe("a sealed search", () => {
  it.each(["emma dawson", "Đặng Thị Ánh", "이영희 lee@example.com"])(
    "comes back as it was typed: %s",
    (words) => {
      const token = sealSearch(words);
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(openSearch(token)).toBe(words);
    },
  );

  it("shows nothing of what was typed, not even that two searches were the same", () => {
    const token = sealSearch("emma@example.com");
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toContain("emma");
    expect(sealSearch("emma@example.com")).not.toBe(token);
  });

  it("opens nothing that was changed, made up, or is no token at all", () => {
    const token = sealSearch("emma");
    const bytes = Buffer.from(token, "base64url");
    for (let i = 0; i < bytes.length; i += 1) {
      const changed = Buffer.from(bytes);
      changed[i]! ^= 1;
      expect(openSearch(changed.toString("base64url"))).toBeNull();
    }
    for (const other of ["", "emma", "x".repeat(2000), undefined, null, 7, ["a", "b"]]) {
      expect(openSearch(other)).toBeNull();
    }
  });
});
