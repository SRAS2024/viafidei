/**
 * @vitest-environment jsdom
 */
/**
 * The member's photo on the profile page: what a reader who cannot see it is told. The
 * group's name was "Profile photo" in every language.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const optimizeProfileImage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/media/image-optimizer", () => ({ optimizeProfileImage }));
vi.mock("@/lib/legal/agreement-client", () => ({ sendToAgreementIfRequired: async () => false }));

import { loggedOutLabels } from "@/components/profile/logged-out-labels";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(locale: (typeof SUPPORTED_LOCALES)[number]) {
  const t = createTranslator(locale);
  render(
    <ProfileAvatar
      initials="ED"
      editable
      tooltip={t("profile.avatar.editTooltip")}
      labels={{
        name: t("profile.avatar.name"),
        saving: t("profile.avatar.saving"),
        saved: t("profile.avatar.saved"),
        error: t("profile.avatar.error"),
        unsupported: t("profile.avatar.unsupported"),
        tooLarge: t("profile.avatar.tooLarge"),
        ...loggedOutLabels(t),
      }}
    />,
  );
  return t;
}

describe("the profile photo", () => {
  it.each(SUPPORTED_LOCALES)("is named in the reader's language: %s", (locale) => {
    const t = show(locale);
    const photo = screen.getByRole("group", { name: t("profile.avatar.name") });
    expect(
      within(photo).getByRole("button", { name: t("profile.avatar.editTooltip") }),
    ).toBeInTheDocument();
    if (locale !== "en") expect(t("profile.avatar.name")).not.toBe("Profile photo");
  });

  it("says when a file is no picture, and when the photo is saved", async () => {
    const t = show("es");
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const choose = (name: string) =>
      fireEvent.change(input, { target: { files: [new File(["x"], name)] } });

    optimizeProfileImage.mockResolvedValueOnce(null);
    choose("notes.txt");
    expect(await screen.findByText(t("profile.avatar.unsupported"))).toHaveAttribute(
      "role",
      "status",
    );

    optimizeProfileImage.mockResolvedValueOnce({ dataUrl: "data:image/png;base64,AA==" });
    vi.stubGlobal("fetch", async () => Response.json({ ok: true, profile: {} }));
    choose("emma.png");
    expect(await screen.findByText(t("profile.avatar.saved"))).toHaveAttribute("role", "status");
  });
});
