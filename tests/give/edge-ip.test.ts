import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { riskKeysFor } from "@/lib/give/risk";
import { getEdgeClientIp } from "@/lib/security/request";

// The Give guard counts the address Railway's edge saw: a script that writes its own
// X-Forwarded-For on every request must not get a fresh allowance each time.

function req(headers: Record<string, string>): NextRequest {
  return new NextRequest(new Request("https://etviafidei.com/api/give/intent", { headers }));
}

describe("the Give guard's view of the visitor's address", () => {
  it("ignores a forged leading X-Forwarded-For entry", () => {
    const honest = req({ "x-forwarded-for": "198.51.100.20" });
    const forged = req({ "x-forwarded-for": "203.0.113.9, 198.51.100.20" });
    const forgedAgain = req({ "x-forwarded-for": "192.0.2.77, 198.51.100.20" });
    expect(getEdgeClientIp(honest)).toBe("198.51.100.20");
    expect(getEdgeClientIp(forged)).toBe("198.51.100.20");
    const keys = (r: NextRequest) => riskKeysFor({ ip: getEdgeClientIp(r), userAgent: "UA" });
    expect(keys(forged)).toEqual(keys(honest));
    expect(keys(forgedAgain)).toEqual(keys(honest));
  });

  it("skips a proxy's own private hops, then falls back to X-Real-IP", () => {
    expect(
      getEdgeClientIp(req({ "x-forwarded-for": "203.0.113.9, 198.51.100.20, 10.0.0.5" })),
    ).toBe("198.51.100.20");
    expect(getEdgeClientIp(req({ "x-forwarded-for": "2001:db8::1, fd00::2, 100.64.0.9" }))).toBe(
      "2001:db8::1",
    );
    expect(getEdgeClientIp(req({ "x-real-ip": "198.51.100.30" }))).toBe("198.51.100.30");
    expect(getEdgeClientIp(req({}))).toBe("0.0.0.0");
  });
});
