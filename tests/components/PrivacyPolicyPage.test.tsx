/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { createTranslator } from "@/lib/i18n/translator";

// Stub the i18n server side translator so this component renders without
// next/headers.
// The versions before this one have a test of their own (tests/legal/earlier-versions-page).
vi.mock("@/lib/legal/earlier-versions", () => ({ earlierAgreementVersions: async () => [] }));
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({
    t: (key: string) => createTranslator("en")(key),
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
    // Only Part 2: the Terms of Use are on /terms, one link away.
    expect(screen.queryByRole("heading", { name: "Part 1. Terms of Use" })).toBeNull();
    expect(screen.getByRole("link", { name: "Terms & Conditions" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });

  it("lands #38-deleting-your-account on section 38's heading, and keeps #section-38", async () => {
    const ui = await PrivacyPolicyPage({ searchParams: Promise.resolve({}) });
    const { container } = render(ui);
    const heading = screen.getByRole("heading", { level: 3, name: "38. Deleting your account" });
    expect(heading).toHaveAttribute("id", "section-38");
    const alias = container.querySelector("#\\33 8-deleting-your-account")!;
    expect(alias).not.toBeNull();
    expect(document.getElementById("38-deleting-your-account")).toBe(alias);
    // Just before the heading, empty and hidden, so the page scrolls to the same place and
    // VoiceOver lands on the heading.
    expect(alias.nextElementSibling).toBe(heading);
    expect(alias).toHaveAttribute("aria-hidden", "true");
    expect(alias.textContent).toBe("");
    expect(alias).toHaveClass("vf-agreement-anchor");
    // Every id on the page is still unique.
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    // §38 names the apps' exact path to delete an account.
    expect(heading.parentElement!.textContent).toContain(
      "in the app (Profile, then Account management, then Delete account)",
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
