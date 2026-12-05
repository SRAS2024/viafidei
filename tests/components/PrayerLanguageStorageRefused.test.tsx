/**
 * @vitest-environment jsdom
 *
 * Its own file: once storage refuses a choice the page keeps it in memory for the rest
 * of its life, and every test in a file shares that page.
 */
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { PrayerLanguageToggle } from "@/components/ui/PrayerLanguageToggle";
import type { PrayerVariant } from "@/lib/content-shared/prayer-language";

const EN: PrayerVariant = { code: "en", label: "English", text: "Hail Mary...", preserve: false };
const LA: PrayerVariant = { code: "la", label: "Latin", text: "Ave Maria...", preserve: true };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// sessionStorage can still be read when it refuses a write (a full store): the chip
// read back the choice before the refused one, so a press changed nothing.
it("follows a chip press when the tab's storage reads but refuses to keep it", () => {
  window.sessionStorage.setItem("vf_prayer_lang", "la");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  render(<PrayerLanguageToggle variants={[EN, LA]} />);
  expect(screen.getByText("Ave Maria...")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Latin" }));
  expect(screen.getByText("Hail Mary...")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Latin" })).toHaveAttribute("aria-pressed", "false");

  fireEvent.click(screen.getByRole("button", { name: "Latin" }));
  expect(screen.getByText("Ave Maria...")).toBeInTheDocument();
});
