/**
 * @vitest-environment jsdom
 */
/**
 * The admin chrome's tamper detector reports to /api/internal/security-event, which takes
 * reports only from a signed-in administrator. The sign-in page sits inside the same chrome,
 * so before 2026-12-05 every report sent from it was refused with 401, an error in the
 * browser's console. Nothing is reported from there now; the rest of the admin pages
 * report as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { reportsFromHere, SecurityTamperDetector } from "@/components/SecurityTamperDetector";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

function cspViolation() {
  const event = Object.assign(new Event("securitypolicyviolation"), {
    documentURI: window.location.href,
    violatedDirective: "img-src",
    blockedURI: "https://tracker.example/pixel.gif",
  });
  document.dispatchEvent(event);
}

describe("where the detector reports from", () => {
  it("is every admin page except the sign-in page and its code step", () => {
    expect(reportsFromHere("/admin/login")).toBe(false);
    expect(reportsFromHere("/admin/login/")).toBe(false);
    expect(reportsFromHere("/admin")).toBe(true);
    expect(reportsFromHere("/admin/media")).toBe(true);
    expect(reportsFromHere("/admin/logins-report")).toBe(true);
  });

  it("sends nothing from the sign-in page", () => {
    window.history.pushState({}, "", "/admin/login");
    render(<SecurityTamperDetector />);
    cspViolation();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still reports from a signed-in admin page", () => {
    window.history.pushState({}, "", "/admin/media");
    render(<SecurityTamperDetector />);
    cspViolation();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("/api/internal/security-event");
    expect(JSON.parse(String(init.body))).toMatchObject({
      kind: "client_csp_violation",
      route: "/admin/media",
    });
  });

  it("decides at the moment of the report, as the chrome stays mounted between pages", () => {
    window.history.pushState({}, "", "/admin/login");
    render(<SecurityTamperDetector />);
    cspViolation();
    expect(fetchMock).not.toHaveBeenCalled();
    window.history.pushState({}, "", "/admin");
    cspViolation();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
