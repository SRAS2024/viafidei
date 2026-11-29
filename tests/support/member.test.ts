import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticate } = vi.hoisted(() => ({ authenticate: vi.fn() }));
vi.mock("@/lib/auth/app-session", () => ({ authenticateAccessToken: authenticate }));
vi.mock("@/lib/auth", () => ({ requireUser: vi.fn() }));

import { memberFromBearer } from "@/lib/support/member";

const user = {
  id: "user-7",
  firstName: "Emma",
  lastName: " Dawson ",
  email: "emma@example.com",
  language: "es",
};

describe("memberFromBearer (the api lane's app tokens)", () => {
  beforeEach(() => {
    authenticate.mockReset();
  });

  it("is the member the access token belongs to", async () => {
    authenticate.mockResolvedValue({ user, session: { id: "s1" } });
    expect(await memberFromBearer("vfa_token")).toEqual({
      id: "user-7",
      name: "Emma Dawson",
      email: "emma@example.com",
      language: "es",
    });
    expect(authenticate).toHaveBeenCalledWith("vfa_token");
  });

  it("is null (a visitor) for a token that is not, or no longer, valid", async () => {
    authenticate.mockResolvedValue(null);
    expect(await memberFromBearer("vfa_expired")).toBeNull();
  });

  it("is null when the token cannot be checked, so a request still goes as a visitor", async () => {
    authenticate.mockRejectedValue(new Error("database unreachable"));
    expect(await memberFromBearer("vfa_token")).toBeNull();
  });
});
