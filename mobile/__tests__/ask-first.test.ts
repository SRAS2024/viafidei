/**
 * "Are you sure?" (src/components/askFirst.ts): one question in one form, asked once for a double
 * press, and again as soon as it has been answered.
 */
import * as Haptics from "expo-haptics";
import { Alert, type AlertButton } from "react-native";

import { askFirst, type Question } from "@/components";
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
