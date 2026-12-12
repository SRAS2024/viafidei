/**
 * @vitest-environment jsdom
 */
/**
 * A member whose login in this browser has ended (logged out of every device from another
 * one, the password changed or the account deleted in an app) presses something on a page
 * still open here. "Please try again" is wrong there, for it can never work: every control
 * that keeps its change in the account says what happened and leads to the log-in in a new
 * tab, which comes back to this page. A fault of the server's is said as before.
 */
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const optimizeProfileImage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/media/image-optimizer", () => ({ optimizeProfileImage }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

import { FavoritesBrowser } from "@/app/profile/favorites/FavoritesBrowser";
import { GoalJournalPanel } from "@/app/profile/goals/GoalJournalPanel";
import { goalJournalLabels } from "@/app/profile/goals/labels";
import { JournalFavoriteButton } from "@/app/profile/journal/JournalFavoriteButton";
import { AudioVoicePicker } from "@/app/profile/settings/AudioVoicePicker";
import { ChangePasswordForm } from "@/app/profile/settings/ChangePasswordForm";
import { DeleteAccountForm } from "@/app/profile/settings/DeleteAccountForm";
import { RitePicker } from "@/app/profile/settings/RitePicker";
import { keptInBrowserLabels, loggedOutLabels } from "@/components/profile/logged-out-labels";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import { SaveButton } from "@/components/profile/SaveButton";
import { UnverifiedEmailNotice } from "@/components/profile/UnverifiedEmailNotice";
import { createTranslator } from "@/lib/i18n/translator";

const t = createTranslator("es");
const loggedOut = loggedOutLabels(t);
const kept = keptInBrowserLabels(t);

/** What each control says when it is the server that failed. */
const FAILED = "No se pudo.";

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
/** A press that asks first, then the answer in the dialog. */
const confirmIn = (name: string) =>
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const churches = [
  {
    label: "Iglesias",
    options: [
      { value: "roman", label: "Romana" },
      { value: "maronite", label: "Maronita" },
    ],
  },
];

const passwordLabels = {
  heading: "Cambiar contraseña",
  current: "Actual",
  newPassword: "Nueva",
  confirm: "Otra vez",
  requirements: "Doce letras",
  submit: "Cambiar",
  changed: "Cambiada",
  wrongCurrent: "No es la actual",
  weak: "Débil",
  mismatch: "No son iguales",
  rateLimited: "Demasiadas",
  error: FAILED,
  ...loggedOut,
};

const deleteLabels = {
  heading: "Eliminar cuenta",
  body: "Para siempre",
  password: "Contraseña",
  submit: "Eliminar",
  confirmTitle: "¿Eliminar?",
  confirmBody: "No se puede deshacer",
  confirm: "Sí, eliminar",
  cancel: "Cancelar",
  wrongPassword: "No es tu contraseña",
  rateLimited: "Demasiadas",
  error: FAILED,
  ...loggedOut,
};

function changePassword() {
  type("Actual", "a password of old");
  type("Nueva", "Correct-Horse-9-Battery");
  type("Otra vez", "Correct-Horse-9-Battery");
  press("Cambiar");
}

function deleteAccount() {
  type("Contraseña", "a password of old");
  press("Eliminar");
  confirmIn("Sí, eliminar");
}

type Control = {
  shown: ReactElement;
  use: () => void;
  /** Where the result is spoken: an alert inserted with it, or a status waiting for it. */
  role?: "alert" | "status";
  /** What is said instead of `loggedOut.signedOut`. */
  said?: string;
};

const CONTROLS: Record<string, Control> = {
  "Save, on a prayer or a saint": {
    shown: (
      <SaveButton
        kind="prayers"
        entityId="our-father"
        initiallySaved={false}
        labels={{ save: "Guardar", saved: "Guardado", failed: FAILED, ...loggedOut }}
      />
    ),
    use: () => press("Guardar"),
  },
  "Remove a saved one, on its page": {
    shown: (
      <SaveButton
        kind="prayers"
        entityId="hail-mary"
        initiallySaved
        labels={{ saved: "Guardado", remove: "Quitar", removeFailed: FAILED, ...loggedOut }}
      />
    ),
    use: () => {
      press("Guardado");
      confirmIn("Quitar");
    },
  },
  "Remove, on the Favorites page": {
    shown: (
      <FavoritesBrowser
        items={[
          {
            id: "1",
            contentType: "PRAYER",
            kind: "prayers",
            slug: "the-memorare",
            title: "The Memorare",
            href: "/prayers/the-memorare",
            typeLabel: "Oración",
            savedAt: "2026-01-02T00:00:00.000Z",
          },
        ]}
        labels={{
          filter: "Filtrar favoritos",
          trigger: "Filtrar",
          remove: "Quitar",
          cancel: "Cancelar",
          removeTitle: "¿Quitar?",
          removeBody: "{name}",
          removeFailed: FAILED,
          counts: { one: "{count} favorito", other: "{count} favoritos" },
          locale: "es",
          empty: "Nada",
          emptyFilter: "Nada de esto",
          ...loggedOut,
        }}
      />
    ),
    use: () => {
      press(/^Quitar/);
      confirmIn("Quitar");
    },
  },
  "Favorite, on a journal entry": {
    shown: (
      <JournalFavoriteButton
        entryId="e1"
        isFavorite={false}
        favoriteLabel="Favorita"
        locale="es"
        failedLabel={FAILED}
        loggedOut={loggedOut}
      />
    ),
    use: () => press("Favorita"),
  },
  "The pray-along voice": {
    shown: (
      <AudioVoicePicker
        initialVoice="FEMALE"
        labels={{
          heading: "Voz",
          female: "Femenina",
          male: "Masculina",
          saved: "Guardado",
          failed: FAILED,
          ...loggedOut,
        }}
      />
    ),
    use: () => press("Masculina"),
    role: "status",
  },
  "Change password": { shown: <ChangePasswordForm labels={passwordLabels} />, use: changePassword },
  "Delete account": { shown: <DeleteAccountForm labels={deleteLabels} />, use: deleteAccount },
  "Send the verification email again": {
    shown: (
      <UnverifiedEmailNotice
        labels={{
          notice: "Sin verificar",
          enterCode: "Escribir el código",
          resend: "Reenviar",
          sent: "Enviado",
          rateLimited: "Demasiadas",
          deliveryFailed: "No salió",
          error: FAILED,
          ...loggedOut,
        }}
      />
    ),
    use: () => press("Reenviar"),
  },
  "The Church, in Settings": {
    shown: (
      <RitePicker
        initialRite="roman"
        groups={churches}
        label="Iglesia"
        savedLabel="Guardado"
        failedLabel={FAILED}
        loggedOut={kept}
      />
    ),
    use: () => type("Iglesia", "maronite"),
    role: "status",
    said: kept.signedOut,
  },
};

const PAGE = "/prayers/our-father?lang=es";
const answer = (status: number, body: object = { ok: false }) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(body, { status })),
  );

/** What was pressed goes out (a menu waits until it has been still) and its answer is read. */
async function use(control: Pick<Control, "shown" | "use">) {
  render(control.shown);
  control.use();
  await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
}

/** The one place with words in it, of those that a screen reader speaks by themselves. */
const spoken = (role: "alert" | "status") =>
  screen.getAllByRole(role).filter((place) => place.textContent !== "");

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", PAGE);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe.each(Object.entries(CONTROLS))("%s", (_, control) => {
  const { role = "alert", said = loggedOut.signedOut } = control;

  it.each([
    ["nobody is logged in here any more", 401],
    ["somebody else is", 403],
  ])("leads to the log-in when %s", async (_why, status) => {
    answer(status);
    await use(control);
    const [place, ...others] = spoken(role);
    expect(others).toEqual([]);
    expect(place).toHaveTextContent(`${said} ${loggedOut.logInNewTab}`);
    expect(place).not.toHaveTextContent(FAILED);
    const link = within(place!).getByRole("link", { name: loggedOut.logInNewTab });
    expect(link).toHaveAttribute("href", "/login?next=/prayers/our-father%3Flang%3Des");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("says that it failed when the server did", async () => {
    answer(500);
    await use(control);
    expect(spoken(role).map((place) => place.textContent)).toEqual([FAILED]);
    expect(screen.queryByRole("link", { name: loggedOut.logInNewTab })).toBeNull();
  });
});

describe("a password that is not the member's", () => {
  it("is still said of the field it was typed in, not as a login that has ended", async () => {
    answer(401, { ok: false, error: "unauthorized", message: "wrong_password" });
    await use({ shown: <ChangePasswordForm labels={passwordLabels} />, use: changePassword });
    expect(spoken("alert").map((place) => place.textContent)).toEqual(["No es la actual"]);
    expect(screen.getByLabelText("Actual")).toBeInvalid();
    cleanup();
    await use({ shown: <DeleteAccountForm labels={deleteLabels} />, use: deleteAccount });
    expect(spoken("alert").map((place) => place.textContent)).toEqual(["No es tu contraseña"]);
    expect(screen.getByLabelText("Contraseña")).toBeInvalid();
  });

  // A screen reader would say "invalid" of a password that may well be right.
  it("is not what the field is marked for when the reason is another", async () => {
    for (const status of [401, 429, 500]) {
      answer(status);
      await use({ shown: <DeleteAccountForm labels={deleteLabels} />, use: deleteAccount });
      expect(screen.getByLabelText("Contraseña")).not.toBeInvalid();
      cleanup();
    }
  });
});

describe("a goal's journal", () => {
  const journal: Pick<Control, "shown" | "use"> = {
    shown: <GoalJournalPanel goalId="g1" open labels={goalJournalLabels(t, "es")} />,
    use: () => {},
  };

  it("leads to the log-in when its entries cannot be read without one", async () => {
    answer(401);
    await use(journal);
    const [place] = spoken("alert");
    expect(place).toHaveTextContent(`${loggedOut.signedOut} ${loggedOut.logInNewTab}`);
    expect(within(place!).getByRole("link")).toHaveAttribute("href", "/login?next=/profile/goals");
  });

  it("says that they could not be read when the server failed", async () => {
    answer(500);
    await use(journal);
    expect(spoken("alert").map((place) => place.textContent)).toEqual([
      t("profile.goals.journal.loadFailed"),
    ]);
  });
});

describe("the profile photo", () => {
  const avatar = (
    <ProfileAvatar
      initials="ED"
      src="/media/emma.jpg"
      editable
      tooltip="Cambiar foto"
      labels={{
        name: "Foto de perfil",
        saving: "Guardando",
        saved: "Guardada",
        error: FAILED,
        unsupported: "No es una foto",
        tooLarge: "Demasiado grande",
        ...loggedOut,
      }}
    />
  );
  const shownPhoto = () => document.querySelector("img")?.getAttribute("src");
  const button = () => screen.getByRole("button", { name: "Cambiar foto" });
  async function choose() {
    optimizeProfileImage.mockResolvedValueOnce({ dataUrl: "data:image/png;base64,AA==" });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["x"], "emma.png")] } });
    });
  }

  it("goes back to the one the account has when the login has ended, and says why", async () => {
    answer(401);
    render(avatar);
    await choose();
    expect(shownPhoto()).toBe("/media/emma.jpg");
    const place = screen.getByRole("alert");
    expect(place).toHaveTextContent(`${loggedOut.signedOut} ${loggedOut.logInNewTab}`);
    expect(within(place).getByRole("link")).toHaveAttribute("target", "_blank");
  });

  it.each([
    ["the server failed", async () => Response.json({ ok: false }, { status: 500 }), FAILED],
    ["it is too large", async () => Response.json({}, { status: 413 }), "Demasiado grande"],
    ["no answer came", async () => Promise.reject(new TypeError("Load failed")), FAILED],
  ])("goes back when %s", async (_why, fetched, said) => {
    vi.stubGlobal("fetch", vi.fn(fetched));
    render(avatar);
    await choose();
    expect(shownPhoto()).toBe("/media/emma.jpg");
    expect(screen.getByRole("status")).toHaveTextContent(said);
  });

  it("goes back before the member leaves to accept the Terms, for Back may show this page", async () => {
    const assign = vi.fn();
    const here = window.location;
    vi.stubGlobal("location", { ...here, pathname: here.pathname, search: here.search, assign });
    answer(403, { ok: false, error: "agreement_required" });
    render(avatar);
    await choose();
    expect(assign).toHaveBeenCalledTimes(1);
    expect(shownPhoto()).toBe("/media/emma.jpg");
    expect(button()).toHaveAttribute("aria-disabled", "false");
  });

  // `disabled` would take the focus of whoever pressed it away, to nowhere.
  it("keeps its button in focus while it is saved, and takes no second press", async () => {
    let give: (res: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (give = resolve))),
    );
    render(avatar);
    button().focus();
    await choose();
    expect(shownPhoto()).toBe("data:image/png;base64,AA==");
    expect(button()).toHaveFocus();
    expect(button()).toBeEnabled();
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Guardando");
    const opened = vi.spyOn(HTMLInputElement.prototype, "click");
    fireEvent.click(button());
    expect(opened).not.toHaveBeenCalled();
    await act(async () => give(Response.json({ ok: true, profile: {} })));
    expect(button()).toHaveAttribute("aria-disabled", "false");
    fireEvent.click(button());
    expect(opened).toHaveBeenCalledTimes(1);
    opened.mockRestore();
  });

  it("says that it is being saved while a large photo is still made smaller", async () => {
    let done: (made: null) => void = () => {};
    optimizeProfileImage.mockReturnValueOnce(new Promise((resolve) => (done = resolve)));
    render(avatar);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["x"], "emma.png")] } });
    });
    expect(screen.getByRole("status")).toHaveTextContent("Guardando");
    await act(async () => done(null));
    expect(screen.getByRole("status")).toHaveTextContent("No es una foto");
  });
});
