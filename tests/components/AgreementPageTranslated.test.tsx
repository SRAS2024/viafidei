/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

let locale = "es";
// The versions before this one have a test of their own (tests/legal/earlier-versions-page).
vi.mock("@/lib/legal/earlier-versions", () => ({ earlierAgreementVersions: async () => [] }));
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({ t: (key: string) => key, locale, dict: {} }),
}));

import AgreementRoute from "@/app/agreement/page";

async function renderAgreement(text?: string) {
  const ui = await AgreementRoute({ searchParams: Promise.resolve(text ? { text } : {}) });
  return render(ui);
}

describe("/agreement in the reader's language", () => {
  beforeEach(() => {
    locale = "es";
  });

  it("shows the Spanish text, marked as Spanish, with the same anchors and a link to the English", async () => {
    const { container } = await renderAgreement();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Acuerdo de Via Fidei");
    expect(container.querySelector('div[lang="es"]')).not.toBeNull();
    const part = screen.getByRole("heading", { level: 2, name: "Parte 1. Condiciones de uso" });
    expect(part.id).toBe("terms-of-use");
    expect(screen.getByRole("heading", { level: 3, name: /^21\. Acuerdo de arbitraje/ }).id).toBe(
      "section-21",
    );
    // The English heading's anchor lands on the Spanish section too.
    const s38 = screen.getByRole("heading", { level: 3, name: /^38\. / });
    expect(s38.id).toBe("section-38");
    expect(document.getElementById("38-deleting-your-account")!.nextElementSibling).toBe(s38);
    expect(s38.parentElement!.textContent).toContain(
      "en la aplicación (Perfil, luego Gestión de la cuenta, luego Eliminar la cuenta)",
    );
    const english = screen.getByRole("link", { name: "agreement.readEnglish" });
    expect(english.getAttribute("href")).toBe("/agreement?text=en");
    expect(english.getAttribute("hreflang")).toBe("en");
    expect(screen.getByText(/Prevalece la versión en inglés de este Acuerdo/)).toBeTruthy();
  });

  it("shows the governing English on ?text=en, with a link back to the translation", async () => {
    const { container } = await renderAgreement("en");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Via Fidei Agreement");
    expect(screen.getByRole("heading", { level: 1 }).getAttribute("lang")).toBe("en");
    expect(container.querySelector('div[lang="en"]')).not.toBeNull();
    expect(
      screen.getByRole("link", { name: "agreement.readTranslation" }).getAttribute("href"),
    ).toBe("/agreement");
  });

  it("shows English without a translation note to an English reader", async () => {
    locale = "en";
    await renderAgreement();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Via Fidei Agreement");
    expect(screen.queryByRole("link", { name: "agreement.readEnglish" })).toBeNull();
    expect(screen.queryByRole("link", { name: "agreement.readTranslation" })).toBeNull();
  });
});
