/**
 * The phone's storage takes nothing more: the pages whose words are kept on the phone say so once,
 * in words and aloud, and stop saying it as soon as the phone takes them again.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderRouter, screen } from "expo-router/testing-library";

import { GoalForm } from "@/goals/GoalForm";
import { JournalForm } from "@/journal/JournalForm";
import { MilestoneForm } from "@/milestones/MilestoneForm";
import { ReminderNotices } from "@/mycontent/ReminderNotices";
import { signedInForTests } from "@/onboarding/gate";
import { hourReminders, useReminders } from "@/store/reminders";

import Support from "../app/(tabs)/(explore,parish,content,profile)/support";
import { comeBack, listen, said, settle, type } from "./support/app";

const PLACE = { home: "/saved/journals", base: "/journals", goalId: null } as never;
const FULL = "This device cannot keep what you write right now. Its storage may be full.";
const SAVE = `${FULL} Save before you leave this page.`;
const SEND = `${FULL} Send your request before you leave this page.`;

const setItem = jest.mocked(AsyncStorage.setItem);
const take = setItem.getMockImplementation()!;
const full = () => setItem.mockRejectedValue(new Error("database or disk is full"));
const space = () => setItem.mockImplementation(take);

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  signedInForTests();
  await act(async () => jest.advanceTimersByTimeAsync(5000));
});
afterEach(async () => {
  space();
  await settle(120_000);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it.each([
  ["a journal", () => <JournalForm entry={null} place={PLACE} />, "journal-title", SAVE],
  ["a goal", () => <GoalForm goal={null} />, "goal-form-title", SAVE],
  ["a milestone", () => <MilestoneForm />, "milestone-title", SAVE],
  ["a request to Support", Support, "support-subject", SEND],
])("%s that the phone cannot keep", async (_what, Page, title, words) => {
  await renderRouter({ index: Page }, { initialUrl: "/" });
  await settle();
  full();
  await type(title, "Typed on a full phone");
  // One refusal alone is tried again without a word.
  await settle(700);
  expect(screen.queryByTestId("draft-not-kept")).toBeNull();
  await settle(5000);
  expect(screen.getByTestId("draft-not-kept")).toHaveTextContent(words);
  expect(said().filter((text) => text === words)).toHaveLength(1);
  expect(screen.getByDisplayValue("Typed on a full phone")).toBeTruthy();
  space();
  await comeBack();
  await settle();
  expect(screen.queryByTestId("draft-not-kept")).toBeNull();
  expect(said().filter((text) => text === words)).toHaveLength(1);
});

it("a reminder that the phone cannot keep, which is kept nowhere else", async () => {
  await renderRouter({ index: () => <ReminderNotices anyOn={false} /> }, { initialUrl: "/" });
  full();
  await act(async () => {
    useReminders.getState().save({ ...hourReminders()[0]!, id: "rem-1", kind: "rosary" });
  });
  await settle(5000);
  expect(screen.getByTestId("praying-not-kept")).toHaveTextContent(/cannot keep the changes/);
  expect(said().filter((text) => /cannot keep the changes/.test(text))).toHaveLength(1);
  space();
  await comeBack();
  await settle();
  expect(screen.queryByTestId("praying-not-kept")).toBeNull();
});
