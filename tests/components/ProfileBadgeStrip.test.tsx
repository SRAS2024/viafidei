/**
 * @vitest-environment jsdom
 */
/**
 * The badges on /profile. A member without one was told, in English whatever their language,
 * to "Complete a sacrament or consecration goal", which no page has offered for a long time.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ProfileBadgeStrip } from "@/components/profile/ProfileBadgeStrip";

afterEach(() => cleanup());

const OWN = { id: "m1", title: "Lukas lesen", templateSlug: null };

describe("ProfileBadgeStrip", () => {
  it("names the badges earned, in the reader's language, and leads to the milestones", () => {
    render(
      <ProfileBadgeStrip
        label="Meilensteine"
        locale="de"
        badges={[
          { id: "m2", title: "Taufe", templateSlug: "sacrament-baptism" },
          OWN,
          { id: "m3", title: "Firmung", templateSlug: "sacrament-confirmation" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Meilensteine: Taufe, Firmung" })).toHaveAttribute(
      "href",
      "/profile/milestones",
    );
  });

  it("promises nothing to a member who has none", () => {
    const { container } = render(
      <ProfileBadgeStrip label="Meilensteine" locale="de" badges={[OWN]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
