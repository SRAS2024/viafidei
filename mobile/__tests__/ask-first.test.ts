/**
 * "Are you sure?" (src/components/askFirst.ts): one question in one form, asked once for a double
 * press, and again as soon as it has been answered.
 */
import * as Haptics from "expo-haptics";
import { Alert, Platform, TurboModuleRegistry, type AlertButton } from "react-native";

import { askFirst, type Question } from "@/components";
import type { AndroidDialogs } from "@/components/askFirst";
import { translate, type Translate } from "@/i18n";

const t = Object.assign(((key, vars) => translate("en", key, vars)) as Translate, {
  locale: "en" as const,
});

type Asked = [string, string | undefined, AlertButton[], { cancelable: boolean } & Dismissed];
type Dismissed = { onDismiss: () => void };
let alert: jest.SpyInstance;
const asked = () => alert.mock.calls as Asked[];
const last = () => asked().at(-1)!;
const press = (word: string) => last()[2].find((b) => b.text === word)!.onPress!();

const remove = (over: Partial<Question> = {}): Question & { onYes: jest.Mock } => ({
  title: "Delete this journal?",
  body: "It cannot be brought back.",
  yes: "Delete",
  onYes: jest.fn(),
  ...(over as object),
});

beforeEach(() => {
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  jest.mocked(Haptics.notificationAsync).mockClear();
});
afterEach(() => {
  // Each question is answered, so the next test's is new.
  if (asked().length) last()[3].onDismiss();
  jest.restoreAllMocks();
});

it("Cancel comes first, then what would be done, in red, with the phone's warning", () => {
  const question = remove();
  askFirst(t, question);
  const [title, body, buttons, options] = last();
  expect([title, body]).toEqual([question.title, question.body]);
  expect(buttons.map((b) => [b.text, b.style])).toEqual([
    ["Cancel", "cancel"],
    ["Delete", "destructive"],
  ]);
  expect(options.cancelable).toBe(true);
  expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  expect(question.onYes).not.toHaveBeenCalled();
  press("Delete");
  expect(question.onYes).toHaveBeenCalledTimes(1);
});

it("a question with nothing to lose has no red and no warning", () => {
  askFirst(t, remove({ plain: true, yes: "Mark complete" }));
  expect(last()[2].map((b) => b.style)).toEqual(["cancel", undefined]);
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
});

it("Cancel, Android's Back and a tap beside it do nothing", () => {
  const question = remove();
  askFirst(t, question, 1000);
  press("Cancel");
  askFirst(t, question, 1001);
  last()[3].onDismiss();
  expect(asked()).toHaveLength(2);
  expect(question.onYes).not.toHaveBeenCalled();
});

it("a double press asks once; once answered, the next press asks again at once", () => {
  const question = remove();
  askFirst(t, question, 5000);
  askFirst(t, question, 5400);
  expect(asked()).toHaveLength(1);
  press("Delete");
  askFirst(t, question, 5500);
  expect(asked()).toHaveLength(2);
});

it("left open without an answer, or with the clock set back, it never stops asking", () => {
  const question = remove();
  askFirst(t, question, 9_000_000);
  askFirst(t, question, 9_001_000);
  askFirst(t, question, 1000);
  expect(asked()).toHaveLength(3);
});

/**
 * r4 sac (Pixel F3): on Android a question with no more to say than itself (no body) is asked
 * without a message: Alert.alert gave Android's dialog an empty message, which drew an empty band
 * under the question. Asked as Alert.alert asks (React Native's own Android dialogs), the question
 * stays the dialog's title, a heading for TalkBack, then Cancel and the yes. Fails on 230c3158.
 */
describe("Android, a question with no body", () => {
  const BUTTON_CLICKED = "buttonClicked";
  const DISMISSED = "dismissed";
  const NEGATIVE = -2;
  const POSITIVE = -1;
  type Config = Record<string, unknown>;
  type OnAction = (action: string, key?: number) => void;
  let showAlert: jest.Mock<void, [Config, (e: string) => void, OnAction]>;
  let dialogs: AndroidDialogs | null;
  const was = Platform.OS;
  const shown = () => showAlert.mock.calls.at(-1)!;

  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    jest.mocked(Haptics.performAndroidHapticsAsync).mockClear();
    showAlert = jest.fn();
    dialogs = {
      getConstants: () => ({
        buttonClicked: BUTTON_CLICKED,
        dismissed: DISMISSED,
        buttonPositive: POSITIVE,
        buttonNegative: NEGATIVE,
        buttonNeutral: -3,
      }),
      showAlert,
    } as unknown as AndroidDialogs;
    jest
      .spyOn(TurboModuleRegistry, "get")
      .mockImplementation((name: string) => (name === "DialogManagerAndroid" ? dialogs : null));
  });
  afterEach(() => {
    // Each question is answered, so the next test's is new.
    if (showAlert.mock.calls.length) shown()[2](DISMISSED);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
  });

  it("is the dialog's title alone: no message, not even an empty one; Cancel, then the yes", () => {
    const question = remove({ body: undefined, title: "Remove from Saved?", yes: "Remove" });
    askFirst(t, question, 20_000);
    expect(alert).not.toHaveBeenCalled();
    expect(showAlert).toHaveBeenCalledTimes(1);
    const [config] = shown();
    expect(config).toEqual({
      title: "Remove from Saved?",
      buttonNegative: "Cancel",
      buttonPositive: "Remove",
      cancelable: true,
    });
    expect("message" in config).toBe(false);
    // The phone's warning, as for every question that loses something (Android's own).
    expect(Haptics.performAndroidHapticsAsync).toHaveBeenCalledTimes(1);
  });

  it("the yes does it once; Cancel, Back and a tap beside it do nothing, and the next press asks again", () => {
    const question = remove({ body: undefined });
    askFirst(t, question, 30_000);
    shown()[2](BUTTON_CLICKED, NEGATIVE);
    expect(question.onYes).not.toHaveBeenCalled();
    askFirst(t, question, 30_100);
    shown()[2](DISMISSED);
    expect(question.onYes).not.toHaveBeenCalled();
    askFirst(t, question, 30_200);
    shown()[2](BUTTON_CLICKED, POSITIVE);
    expect(question.onYes).toHaveBeenCalledTimes(1);
    expect(showAlert).toHaveBeenCalledTimes(3);
    // A double press asks once.
    askFirst(t, question, 30_300);
    askFirst(t, question, 30_400);
    expect(showAlert).toHaveBeenCalledTimes(4);
  });

  it("a plain question (nothing to lose) is the same, without the warning; with a body, or on iOS, as before", () => {
    askFirst(t, remove({ body: undefined, plain: true, yes: "Mark complete" }), 40_000);
    expect(shown()[0]).toMatchObject({ buttonPositive: "Mark complete" });
    expect(Haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
    shown()[2](DISMISSED);
    // With a body: the system's alert, its message the body.
    askFirst(t, remove(), 41_000);
    expect(showAlert).toHaveBeenCalledTimes(1);
    expect(last().slice(0, 2)).toEqual(["Delete this journal?", "It cannot be brought back."]);
    last()[3].onDismiss();
    // iOS: as it was (an alert with no message draws none there).
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    askFirst(t, remove({ body: undefined }), 42_000);
    expect(showAlert).toHaveBeenCalledTimes(1);
    expect(last().slice(0, 2)).toEqual(["Delete this journal?", undefined]);
    last()[3].onDismiss();
    // Without React Native's dialogs (never on a phone): the system's alert.
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    dialogs = null;
    askFirst(t, remove({ body: undefined }), 43_000);
    expect(last().slice(0, 2)).toEqual(["Delete this journal?", undefined]);
  });
});
