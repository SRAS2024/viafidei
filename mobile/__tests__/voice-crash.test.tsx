/**
 * The page that stands in when something fails while it is drawn (ErrorBoundary, app/_layout.tsx):
 * the screen reader is put on its heading, which says what happened, once, in the language of the
 * app, and again when Retry fails again.
 */
import type { ErrorBoundaryProps } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import type { ComponentType, JSX } from "react";
import { Platform } from "react-native";

import { forgetTheLanguage } from "@/a11y/language";
import { Screen } from "@/components";
import { translate } from "@/i18n";
import { useSettings } from "@/store/settings";
import * as Root from "../app/_layout";
import { ScreenReader } from "../modules/screen-reader";

import { heardAll, listen, passing, press, quiet } from "./support/app";

type Layout = { default: ComponentType; ErrorBoundary: ComponentType<ErrorBoundaryProps> };
const root: Layout = Root as never;

// The phone is Spanish, and nobody has chosen another language in the app.
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageTag: "es-MX", languageCode: "es" }],
}));
jest.mock("@/api/index", () => ({
  getApiClient: () => ({ cached: async () => null, get: () => new Promise(() => undefined) }),
  getAccountApi: () => ({ me: async () => null }),
  getSession: () => ({ signedIn: async () => false, accessToken: async () => null }),
  setOnSignedOut: () => undefined,
  accountErrorKey: () => "site:auth.error.generic",
}));

let broken = true;
const failing = (Page: ComponentType): (() => JSX.Element) =>
  function Failing() {
    if (broken) throw new Error("It could not be drawn.");
    return <Page />;
  };
const Landing = failing(() => <Screen title="Via Fidei">{null}</Screen>);
const open = async (layout: Layout) => {
  await renderRouter({ _layout: layout as never, landing: Landing }, { initialUrl: "/landing" });
  await passing(5000);
};
const WHAT_HAPPENED = translate("es", "error.generic");

describe.each(["ios", "android"] as const)("on %s", (os) => {
  const was = Platform.OS;
  beforeEach(async () => {
    broken = true;
    listen();
    forgetTheLanguage();
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    // What React, and expo-router's guards without their pages, write about it.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    await act(async () => useSettings.setState({ locale: null }));
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  it("its heading says what happened, once, and again when Retry fails again", async () => {
    await open(root);
    expect(heardAll()).toEqual(["focus:error-title"]);
    expect(screen.getByRole("header").props.accessibilityLabel).toBe(WHAT_HAPPENED);
    quiet();
    await press("error-retry");
    await passing(5000);
    expect(heardAll()).toEqual(["focus:error-title"]);
    quiet();
    broken = false;
    await press("error-retry");
    await passing(5000);
    expect(heardAll()).toEqual(["focus:screen-title"]);
  });

  it("says it in the app's language also when nothing was drawn before", async () => {
    jest.spyOn(ScreenReader!, "phoneLanguage").mockReturnValue("en-US");
    const told = jest.spyOn(ScreenReader!, "setLanguage");
    await open({ ...root, default: failing(root.default) });
    expect(screen.getByTestId("error-title").props.accessibilityLabel).toBe(WHAT_HAPPENED);
    expect(told.mock.lastCall).toEqual(os === "ios" ? ["es-ES"] : undefined);
  });
});
