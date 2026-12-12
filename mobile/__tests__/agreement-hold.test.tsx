import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { onAgreementPrompt, resetAgreementPrompt } from "@/account/agreementPrompt";
import type { AccountApi } from "@/api/account";
import { ApiError } from "@/api/errors";
import { ItemActions } from "@/components";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { setAccountApi, syncFavorites } from "@/sync/account";

jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

const USER = { id: "u1", email: "emma@example.org", firstName: "Emma", lastName: "Dawson" };
const HELD = new ApiError("forbidden", 403, { reason: "agreement_required" });

function fakeApi(opts: { held: () => boolean }) {
  const kept: { type: string; slug: string }[] = [];
  const put = jest.fn(async (type: string, slug: string) => {
    if (opts.held()) throw HELD;
    kept.push({ type, slug });
    return {};
  });
  const api = {
    putFavorite: put,
    deleteFavorite: jest.fn(async () => ({})),
    favorites: jest.fn(async () =>
      kept.map((k) => ({
        favoriteId: `f-${k.slug}`,
        savedAt: "2026-12-04T12:00:00Z",
        item: { id: "p1", type: k.type, slug: k.slug, title: "Hail Mary" },
      })),
    ),
    settings: jest.fn(async () => null),
    patchSettings: jest.fn(async () => null),
  };
  return { api: api as unknown as AccountApi, put };
}

beforeEach(async () => {
  resetAgreementPrompt();
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  await act(async () => {
    useAccount.setState({
      user: USER as never,
      agreementRequired: false,
      syncedUserId: "u1",
      settingsUserId: "u1",
    });
    useFavorites.setState({ items: [], pending: [], synced: [] });
  });
});
afterEach(() => onAgreementPrompt(null));

describe("403 agreement_required: what waited is sent once the Agreement is accepted", () => {
  it("a held favorite pauses the sync and opens nothing, and is sent once accepted", async () => {
    let held = true;
    const { api, put } = fakeApi({ held: () => held });
    setAccountApi(api);
    const shown: string[] = [];
    onAgreementPrompt((why) => shown.push(why));
    await act(async () => {
      useFavorites
        .getState()
        .toggle({ id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" });
    });
    await act(async () => syncFavorites());
    // It is known now, and the app asks at a calm moment (agreement-comes.test.tsx): this was
    // sent by itself, whatever the member is doing.
    expect(useAccount.getState().agreementRequired).toBe(true);
    expect(shown).toEqual([]);
    // Still waiting on the phone, not lost.
    expect(useFavorites.getState().pending).toEqual([
      { op: "put", type: "prayer", slug: "hail-mary" },
    ]);
    // While held nothing more is sent.
    await act(async () => syncFavorites());
    expect(put).toHaveBeenCalledTimes(1);
    // Accepted (src/account acceptAgreement clears the hold, then syncs): the favorite goes.
    held = false;
    await act(async () => useAccount.getState().setAgreementRequired(false));
    await act(async () => syncFavorites());
    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenLastCalledWith("prayer", "hail-mary");
    expect(useFavorites.getState().pending).toEqual([]);
  });

  it("saving a favorite while held shows the Agreement, as the website's save button does", async () => {
    await act(async () => useAccount.getState().setAgreementRequired(true));
    const shown: string[] = [];
    onAgreementPrompt((why) => shown.push(why));
    await render(
      <ItemActions
        item={{ id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" }}
        path="/prayers/hail-mary"
      />,
    );
    await act(async () => fireEvent.press(screen.getByRole("togglebutton", { name: "Favorite" })));
    expect(useFavorites.getState().items[0]).toMatchObject({ slug: "hail-mary" });
    expect(shown).toEqual(["favorite"]);
  });

  it("signed out, a favorite never asks for the Agreement", async () => {
    await act(async () => useAccount.setState({ user: null, agreementRequired: false }));
    const shown: string[] = [];
    onAgreementPrompt((why) => shown.push(why));
    await render(
      <ItemActions
        item={{ id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" }}
        path="/prayers/hail-mary"
      />,
    );
    await act(async () => fireEvent.press(screen.getByRole("togglebutton", { name: "Favorite" })));
    expect(shown).toEqual([]);
  });
});
