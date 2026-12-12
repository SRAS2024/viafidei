/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const route = vi.hoisted(() => ({ path: "/prayers" }));

vi.mock("next/navigation", () => ({
  usePathname: () => route.path,
}));

import { HeaderMobileMenu } from "@/components/layout/HeaderMobileMenu";
import { NavSection } from "@/components/layout/NavSection";

const LABELS = {
  open: "Open menu",
  close: "Close menu",
  menu: "Mobile navigation",
};

const NAV = [
  { href: "/", label: "Home" },
  { href: "/prayers", label: "Prayers" },
  { href: "/saints", label: "Saints" },
];

afterEach(() => {
  vi.restoreAllMocks();
  route.path = "/prayers";
});

describe("HeaderMobileMenu", () => {
  it("renders the toggle button with the open label and aria-controls when closed", () => {
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    const toggle = screen.getByRole("button", { name: LABELS.open });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "vf-mobile-menu");
    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).not.toBeInTheDocument();
  });

  it("opens on click, flips aria-expanded, and reveals the navigation panel", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    const toggle = screen.getByRole("button", { name: LABELS.open });
    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName(LABELS.close);
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeInTheDocument();
  });

  it("renders one link per navItem with the matching href", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    const nav = screen.getByRole("navigation", { name: "Mobile navigation" });
    const links = within(nav).getAllByRole("link");
    // exactly one link per nav entry (no extras when signInItem=null and no auth actions)
    expect(links).toHaveLength(NAV.length);
    expect(links[0]).toHaveAttribute("href", "/");
    expect(links[1]).toHaveAttribute("href", "/prayers");
    expect(links[2]).toHaveAttribute("href", "/saints");
  });

  it("marks the active route with aria-current=page", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    const prayersLink = screen.getByRole("link", { name: "Prayers" });
    expect(prayersLink).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });

  it("closes when Escape is pressed", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    const toggle = screen.getByRole("button", { name: LABELS.open });
    await user.click(toggle);
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("shows the sign-in link below the divider when supplied", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={{ href: "/login", label: "Log in" }}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("shows the settings link when showSettings is true", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
        showSettings
        settingsLabel="Settings"
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/profile/settings",
    );
  });

  it("renders form-button actions as submit buttons inside their own POST form", async () => {
    const user = userEvent.setup();
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
        authedActions={[{ type: "form-button", action: "/api/auth/logout", label: "Log out" }]}
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    const signOut = screen.getByRole("button", { name: "Log out" });
    expect(signOut.tagName).toBe("BUTTON");
    expect(signOut).toHaveAttribute("type", "submit");
    const form = signOut.closest("form");
    expect(form).toHaveAttribute("action", "/api/auth/logout");
    expect(form).toHaveAttribute("method", "post");
  });

  describe("grouped tabs (sub-tabs expand inline, mirroring desktop)", () => {
    const GROUPED = [
      { href: "/", label: "Home" },
      { href: "/prayers", label: "Prayers" },
      {
        href: "/saints",
        label: "Saints",
        items: [
          { href: "/our-lady", label: "Our Lady" },
          { href: "/doctors", label: "Doctors of the Church" },
          { href: "/popes", label: "Popes" },
        ],
      },
    ];

    it("renders a submenu toggle for grouped tabs and hides sub-tabs until expanded", async () => {
      const user = userEvent.setup();
      render(
        <HeaderMobileMenu
          navItems={GROUPED}
          signInItem={null}
          openLabel={LABELS.open}
          closeLabel={LABELS.close}
          menuLabel={LABELS.menu}
        />,
      );
      await user.click(screen.getByRole("button", { name: LABELS.open }));
      // The grouped tab is a toggle button (tap expands; it does not navigate).
      const toggle = screen.getByRole("button", { name: "Saints" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      // Collapsed initially: neither the sub-tabs nor the overview link show.
      expect(screen.queryByRole("link", { name: "Our Lady" })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Saints" })).not.toBeInTheDocument();

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      // Expands to the section's own page first, then its sub-tabs.
      expect(screen.getByRole("link", { name: "Saints" })).toHaveAttribute("href", "/saints");
      expect(screen.getByRole("link", { name: "Our Lady" })).toHaveAttribute("href", "/our-lady");
      expect(screen.getByRole("link", { name: "Popes" })).toHaveAttribute("href", "/popes");
    });

    it("auto-expands the group that contains the active route", async () => {
      // usePathname is mocked to "/prayers"; point a group at it instead.
      const user = userEvent.setup();
      const nav = [
        { href: "/", label: "Home" },
        {
          href: "/saints",
          label: "Saints",
          items: [{ href: "/prayers", label: "Daily Prayers" }],
        },
      ];
      render(
        <HeaderMobileMenu
          navItems={nav}
          signInItem={null}
          openLabel={LABELS.open}
          closeLabel={LABELS.close}
          menuLabel={LABELS.menu}
        />,
      );
      await user.click(screen.getByRole("button", { name: LABELS.open }));
      // The active sub-route's group starts expanded, so the sub-link is visible.
      const sub = screen.getByRole("link", { name: "Daily Prayers" });
      expect(sub).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("button", { name: "Saints" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });
  });

  it("calls only the page itself the current page; a page under it is in its section", async () => {
    const user = userEvent.setup();
    route.path = "/prayers/our-father";
    render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={null}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    expect(screen.getByRole("link", { name: "Prayers" })).toHaveAttribute("aria-current", "true");
  });

  it("lights and opens the group a page claims for itself, where its address cannot say", () => {
    route.path = "/liturgy-history/ad-gentes";
    render(
      <>
        <HeaderMobileMenu
          navItems={[
            { href: "/", label: "Home" },
            {
              href: "/history",
              label: "History",
              items: [{ href: "/church-documents", label: "Church Documents" }],
            },
          ]}
          signInItem={null}
          openLabel={LABELS.open}
          closeLabel={LABELS.close}
          menuLabel={LABELS.menu}
        />
        <NavSection href="/church-documents" />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: LABELS.open }));
    expect(screen.getByRole("button", { name: "History" })).toHaveClass(
      "vf-mobile-menu-link-active",
    );
    expect(screen.getByRole("link", { name: "Church Documents" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  describe("closing", () => {
    function opened(extra: Partial<Parameters<typeof HeaderMobileMenu>[0]> = {}) {
      const view = render(
        <>
          <HeaderMobileMenu
            navItems={NAV}
            signInItem={null}
            openLabel={LABELS.open}
            closeLabel={LABELS.close}
            menuLabel={LABELS.menu}
            {...extra}
          />
          <button type="button">Outside</button>
        </>,
      );
      fireEvent.click(screen.getByRole("button", { name: LABELS.open }));
      return view;
    }
    const menu = () => screen.queryByRole("navigation", { name: "Mobile navigation" });

    it("closes when focus moves out of it, so a keyboard never lands behind it", () => {
      opened();
      fireEvent.blur(screen.getByRole("link", { name: "Saints" }), {
        relatedTarget: screen.getByRole("button", { name: "Outside" }),
      });
      expect(menu()).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: LABELS.open })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });

    it("stays open when a press inside it moves focus to nothing, as in Safari", () => {
      opened();
      fireEvent.blur(screen.getByRole("link", { name: "Saints" }), { relatedTarget: null });
      expect(menu()).toBeInTheDocument();
    });

    it("stays open while focus moves within it", () => {
      opened();
      fireEvent.blur(screen.getByRole("link", { name: "Saints" }), {
        relatedTarget: screen.getByRole("link", { name: "Home" }),
      });
      expect(menu()).toBeInTheDocument();
    });

    it("closes on logging out, and leaves focus on the toggle", () => {
      opened({ authedActions: [{ type: "form-button", action: () => {}, label: "Log out" }] });
      const form = screen.getByRole("button", { name: "Log out" }).closest("form")!;
      fireEvent.submit(form);
      expect(menu()).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: LABELS.open })).toHaveFocus();
    });

    it("closes when the route changes by any means, such as a redirect or Back", () => {
      const view = opened();
      expect(menu()).toBeInTheDocument();
      route.path = "/saints";
      view.rerender(
        <>
          <HeaderMobileMenu
            navItems={NAV}
            signInItem={null}
            openLabel={LABELS.open}
            closeLabel={LABELS.close}
            menuLabel={LABELS.menu}
          />
          <button type="button">Outside</button>
        </>,
      );
      expect(menu()).not.toBeInTheDocument();
    });

    it("opens on the group the reader has since moved to, not the first one", () => {
      const nav = [
        { href: "/", label: "Home" },
        { href: "/a", label: "A", items: [{ href: "/a/1", label: "A one" }] },
        { href: "/b", label: "B", items: [{ href: "/b/1", label: "B one" }] },
      ];
      route.path = "/a";
      const view = render(
        <HeaderMobileMenu
          navItems={nav}
          signInItem={null}
          openLabel="Open"
          closeLabel="Close"
          menuLabel={LABELS.menu}
        />,
      );
      route.path = "/b/1";
      view.rerender(
        <HeaderMobileMenu
          navItems={nav}
          signInItem={null}
          openLabel="Open"
          closeLabel="Close"
          menuLabel={LABELS.menu}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Open" }));
      expect(screen.getByRole("link", { name: "B one" })).toHaveAttribute("aria-current", "page");
    });
  });

  it("has no obvious accessibility violations in the open state", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <HeaderMobileMenu
        navItems={NAV}
        signInItem={{ href: "/login", label: "Log in" }}
        openLabel={LABELS.open}
        closeLabel={LABELS.close}
        menuLabel={LABELS.menu}
      />,
    );
    await user.click(screen.getByRole("button", { name: LABELS.open }));
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});
