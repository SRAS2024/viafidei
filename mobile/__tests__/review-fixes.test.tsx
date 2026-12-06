/**
 * The independent review's fixes before the store submission (2026-12-05): the Liturgy of
 * the Hours only once the website serves it, no store named inside the app, the drawn verb
 * on Pray along's halves and on Downloads' buttons, Android's download sizes, eyebrows read
 * as written, the parish the account refuses said instead of erased. Each fails on b0147375.
 */
import { act, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/errors";
import { targetKey, usePlayer } from "@/audio";
import { Eyebrow, PrayAlongPlayer } from "@/components";
import { HALF_LABEL, HALF_LABEL_MAX } from "@/components/PrayAlongPlayer";
import {
  hourAnswerUsable,
  probeHours,
  remindersInUse,
  resetHoursProbe,
  useHours,
} from "@/hours/availability";
import { APP_DICTIONARIES } from "@/i18n/app";
import { s1en } from "@/i18n/app/parts/s1/en";
import { s2en } from "@/i18n/app/parts/s2/en";
import { s3en } from "@/i18n/app/parts/s3/en";
import { translate, SUPPORTED_LOCALES, type MessageKey } from "@/i18n";
import { downloadClip } from "@/offline/clips";
import { hourReminders } from "@/store/reminders";

const mockGet = jest.fn();
jest.mock("@/api", () => ({
  getApiClient: () => ({ get: mockGet, store: async () => undefined }),
  getAccountApi: () => ({}),
  getSession: () => ({ signedIn: async () => false }),
  setOnSignedOut: () => undefined,
}));
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: () => undefined,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

describe("the Liturgy of the Hours appears only once the website serves it", () => {
  beforeEach(() => {
    mockGet.mockReset();
    resetHoursProbe();
    useHours.setState({ available: false });
  });

  it("an answer counts only when the Hour screen has something to draw", () => {
    expect(hourAnswerUsable(null)).toBe(false);
    expect(hourAnswerUsable({})).toBe(false);
    expect(hourAnswerUsable({ parts: [] })).toBe(false);
    expect(hourAnswerUsable({ parts: [{ heading: "Hymn", body: [] }] })).toBe(false);
    expect(
      hourAnswerUsable({ parts: [{ heading: "Hymn", body: [{ kind: "text", text: "O" }] }] }),
    ).toBe(true);
    expect(hourAnswerUsable({ fullText: { title: "The Liturgy of the Hours" } })).toBe(true);
  });

  it("404 keeps them hidden; a usable 200 shows them; offline leaves what was known", async () => {
    mockGet.mockRejectedValueOnce(new ApiError("not_found", 404));
    expect(await probeHours()).toBe(false);
    // Answered once per run.
    expect(await probeHours()).toBe(false);
    expect(mockGet).toHaveBeenCalledTimes(1);

    resetHoursProbe();
    mockGet.mockResolvedValueOnce({
      data: { fullText: { title: "The Liturgy of the Hours" } },
      source: "network",
      stale: false,
    });
    expect(await probeHours()).toBe(true);

    resetHoursProbe();
    mockGet.mockRejectedValueOnce(new ApiError("offline", 0));
    expect(await probeHours()).toBe(true);
    // No answer: asked again later.
    mockGet.mockRejectedValueOnce(new ApiError("withdrawn", 410));
    expect(await probeHours()).toBe(false);
    expect(mockGet.mock.calls[0]![0]).toBe("/hours/morning");
  });

  it("while hidden, no Hour reminder is scheduled or counted", () => {
    const items = [
      ...hourReminders().map((r) => ({ ...r, enabled: true })),
      {
        id: "r1",
        kind: "rosary" as const,
        enabled: true,
        hour: 20,
        minute: 0,
        repeat: { kind: "daily" as const },
      },
    ];
    expect(remindersInUse(items, false).map((r) => r.id)).toEqual(["r1"]);
    expect(remindersInUse(items, true)).toHaveLength(8);
  });
});

describe("no store is named inside the app (App Review 2.3.10)", () => {
  it("no app string names Google Play, the Play Store or TalkBack, in any language", () => {
    for (const l of SUPPORTED_LOCALES) {
      for (const [k, v] of Object.entries(APP_DICTIONARIES[l])) {
        expect(`${l} ${k}: ${v}`).not.toMatch(/Google Play|Play Store|TalkBack/i);
      }
    }
    expect(translate("en", "profile.shareAppDetail")).toBe("A link to download Via Fidei");
  });

  it("no placeholder for a later update is left in the app", () => {
    for (const l of SUPPORTED_LOCALES) {
      const keys = Object.keys(APP_DICTIONARIES[l]);
      for (const gone of ["profile.soon", "hours.coming", "prayAlong.soon", "profile.audioNote"]) {
        expect(keys).not.toContain(gone);
      }
    }
  });

  it("a phone's words are not said on an iPad: the device, not the phone", () => {
    // 1.1 (DESIGN-1.1 §9.3): the base and every stream's part file. The one word allowed is
    // "your other phones" in account.syncNote, which S2's part overrides as "devices".
    const ALLOWED = new Set(["account.syncNote"]);
    const phoneWords = (dict: Record<string, string>) =>
      Object.entries(dict)
        .filter(([, v]) => /\bphones?\b/i.test(v))
        .map(([k]) => k);
    const en = APP_DICTIONARIES.en as Record<string, string>;
    expect(phoneWords(en).filter((k) => !ALLOWED.has(k))).toEqual([]);
    for (const part of [s1en, s2en, s3en] as Record<string, string>[]) {
      expect(phoneWords(part)).toEqual([]);
    }
  });
});

describe("Pray along's two halves show the verb alone", () => {
  const target = { kind: "prayer" as const, slug: "hail-mary" };

  it("1.2: the page's boxes are the website's round icons, each spoken whole, with the title", async () => {
    await act(async () =>
      usePlayer.setState({ key: targetKey(target), state: "playing", title: "Hail Mary" }),
    );
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PrayAlongPlayer target={target} title="Hail Mary" />
      </SafeAreaProvider>,
    );
    const main = screen.getByTestId("pray-along-main");
    const stop = screen.getByTestId("pray-along-stop");
    expect(main.props.accessibilityLabel).toBe("Pause praying along: Hail Mary");
    expect(stop.props.accessibilityLabel).toBe("Stop praying along: Hail Mary");
    // Nothing is drawn in a round box: neither the verb nor the whole phrase (the website's
    // megaphone and stop); the line under the row says "Praying along." for the eye.
    expect(screen.queryByText(/^(Pause|Stop|Resume)$/)).toBeNull();
    expect(screen.queryByText(/^(Pause|Stop) praying along/i)).toBeNull();
    expect(
      screen.getByTestId("pray-along-status", { includeHiddenElements: true }),
    ).toHaveTextContent("Praying along.");
    await act(async () => usePlayer.setState({ state: "paused" }));
    expect(screen.getByTestId("pray-along-main").props.accessibilityLabel).toBe(
      "Resume praying along: Hail Mary",
    );
    await act(async () => usePlayer.setState({ key: null, state: "idle" }));
  });

  it("in every language each drawn verb is inside its spoken name (Voice Control finds it)", () => {
    for (const l of SUPPORTED_LOCALES) {
      for (const [whole, short] of Object.entries(HALF_LABEL)) {
        const name = translate(l, whole as MessageKey, { title: "Ave Maria" }).toLocaleLowerCase();
        const drawn = translate(l, short as MessageKey).toLocaleLowerCase();
        expect(`${l}: ${name}`).toContain(drawn);
      }
    }
  });

  it("in every language each drawn half fits half a phone's card on one line (Filipino Pause wrapped)", () => {
    for (const l of SUPPORTED_LOCALES) {
      for (const short of Object.values(HALF_LABEL)) {
        const drawn = translate(l, short as MessageKey);
        expect(`${l}: ${drawn} (${[...drawn].length})`).toBe(
          `${l}: ${drawn} (${Math.min([...drawn].length, HALF_LABEL_MAX)})`,
        );
      }
    }
  });

  it("Downloads' buttons draw the verb; the screen reader hears which page", () => {
    for (const l of SUPPORTED_LOCALES) {
      const update = translate(l, "downloads.update", { title: "Ave" }).toLocaleLowerCase();
      const remove = translate(l, "downloads.remove", { title: "Ave" }).toLocaleLowerCase();
      expect(update).toContain(translate(l, "downloads.updateShort").toLocaleLowerCase());
      expect(remove).toContain(translate(l, "downloads.removeShort").toLocaleLowerCase());
    }
  });
});

describe("a clip's size is read once it is in its place (Android said 7 KB)", () => {
  it("the move is waited for before the size is read", async () => {
    // As on Android: the move finishes later, and a file not there yet measures 0.
    const files = (global as { __vfFiles?: Set<string> }).__vfFiles ?? new Set<string>();
    (global as { __vfFiles?: Set<string> }).__vfFiles = files;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("expo-file-system") as {
      File: { prototype: { move: (to: { uri: string }) => unknown; size: number } };
    };
    const move = fs.File.prototype.move;
    const size = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(fs.File.prototype), "size");
    fs.File.prototype.move = function (this: { uri: string }, to: { uri: string }) {
      return new Promise<void>((resolve) =>
        setTimeout(() => {
          files.delete(this.uri);
          files.add(to.uri);
          resolve();
        }, 5),
      );
    };
    Object.defineProperty(Object.getPrototypeOf(fs.File.prototype), "size", {
      configurable: true,
      get(this: { uri: string }) {
        return files.has(this.uri) ? 125_000 : 0;
      },
    });
    try {
      expect(await downloadClip("https://etviafidei.com/api/pray-along/clip/x?v=9")).toBe(125_000);
    } finally {
      fs.File.prototype.move = move;
      if (size) Object.defineProperty(Object.getPrototypeOf(fs.File.prototype), "size", size);
    }
  });
});

describe("eyebrows are read as written", () => {
  it("a label drawn in capitals is named in its own case (iOS read the capitals)", async () => {
    await render(
      <>
        <Eyebrow testID="short" accessibilityRole="header">
          My parish
        </Eyebrow>
        <Eyebrow testID="long">Roman calendar for the United States</Eyebrow>
      </>,
    );
    expect(screen.getByTestId("short").props.accessibilityLabel).toBe("My parish");
    expect(screen.getByTestId("long").props.accessibilityLabel).toBeUndefined();
  });
});
