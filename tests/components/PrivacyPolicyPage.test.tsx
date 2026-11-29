/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// Stub the i18n server side translator so this component renders without
// next/headers.
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({
    t: (key: string) => key,
    locale: "en",
    dict: {},
  }),
}));

import PrivacyPolicyPage from "@/app/privacy/page";

describe("Privacy policy page", () => {
  it("renders publicly with the Via Fidei layout", async () => {
    const ui = await PrivacyPolicyPage({ searchParams: Promise.resolve({}) });
    render(ui);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    // The page is Part 2 of the Via Fidei Agreement, with its own sections as headings.
    expect(screen.getByText("Via Fidei")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Privacy Policy");
    expect(
      screen.getByRole("heading", { level: 2, name: "Part 2. Privacy Policy" }),
    ).toHaveAttribute("id", "privacy-policy");
    expect(
      screen.getByRole("heading", { level: 3, name: "37. How long we keep information" }),
    ).toHaveAttribute("id", "section-37");
    // Only Part 2: the Terms of Use are on /agreement.
    expect(screen.queryByRole("heading", { name: "Part 1. Terms of Use" })).toBeNull();
    expect(screen.getByRole("link", { name: "agreement.readWhole" })).toHaveAttribute(
      "href",
      "/agreement",
    );
  });

  it("has the masthead's mark only, and the shared left-aligned reading header", async () => {
    const ui = await PrivacyPolicyPage({ searchParams: Promise.resolve({}) });
    const { container } = render(ui);
    expect(container.querySelector("svg, img")).toBeNull();
    const header = container.querySelector(".vf-detail-header")!;
    expect(header.tagName).toBe("HEADER");
    expect(header).not.toHaveClass("text-center");
    expect(header.querySelector("h1")).toHaveClass("vf-detail-title");
  });
});
