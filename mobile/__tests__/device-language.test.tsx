import { act, render, screen } from "@testing-library/react-native";
import { AppState, Platform, Text, type AppStateStatus } from "react-native";

import { useT } from "@/i18n";
import { useSettings } from "@/store/settings";

let mockTags = ["en-US"];
jest.mock("expo-localization", () => ({
  ...jest.requireActual<object>("expo-localization"),
  getLocales: () => mockTags.map((languageTag) => ({ languageTag })),
}));

function Word() {
  return <Text>{useT()("tabs.calendar")}</Text>;
}

describe("the phone's language, changed while the app is open (Android keeps it running)", () => {
  const system = Platform.OS;
  afterEach(() => {
    Platform.OS = system;
    jest.restoreAllMocks();
  });

  it("is the app's when it comes back to the front, but never over a chosen one", async () => {
    Platform.OS = "android";
    const heard: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      heard.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    const back = () => act(async () => heard.forEach((tell) => tell("active")));
    await render(
      <>
        <Word />
        <Word />
      </>,
    );
    expect(screen.getAllByText("Calendar")).toHaveLength(2);
    // One listener, however many words are drawn.
    expect(heard).toHaveLength(1);
    mockTags = ["de-DE", "en-US"];
    await back();
    expect(screen.getAllByText("Kalender")).toHaveLength(2);
    await act(async () => useSettings.setState({ locale: "en" }));
    mockTags = ["it-IT"];
    await back();
    expect(screen.getAllByText("Calendar")).toHaveLength(2);
    await act(async () => useSettings.setState({ locale: null }));
    expect(screen.getAllByText("Calendario")).toHaveLength(2);
  });
});
