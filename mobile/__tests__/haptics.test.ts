/**
 * The haptic vocabulary (DESIGN-1.1 §9.6). Fails on 854fe4ed (no haptics).
 */
import * as Haptics from "expo-haptics";

import { haptics, hapticFor, play, type HapticEvent } from "@/feedback/haptics";

const EVENTS: HapticEvent[] = ["selection", "light", "success", "warning", "error"];

beforeEach(() => jest.clearAllMocks());

describe("each event plays the same feeling on both platforms", () => {
  it("iOS: selection, light impact, success, warning and error notifications", async () => {
    for (const e of EVENTS) await hapticFor(e, "ios")();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(jest.mocked(Haptics.notificationAsync).mock.calls.map((c) => c[0])).toEqual([
      Haptics.NotificationFeedbackType.Success,
      Haptics.NotificationFeedbackType.Warning,
      Haptics.NotificationFeedbackType.Error,
    ]);
    expect(Haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });

  it("Android: Segment_Tick, Virtual_Key, Confirm, Long_Press and Reject", async () => {
    for (const e of EVENTS) await hapticFor(e, "android")();
    expect(jest.mocked(Haptics.performAndroidHapticsAsync).mock.calls.map((c) => c[0])).toEqual([
      Haptics.AndroidHaptics.Segment_Tick,
      Haptics.AndroidHaptics.Virtual_Key,
      Haptics.AndroidHaptics.Confirm,
      Haptics.AndroidHaptics.Long_Press,
      Haptics.AndroidHaptics.Reject,
    ]);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });
});

describe("a failure is never felt as a crash", () => {
  it("a module that throws, or a promise that rejects, is ignored", async () => {
    jest.mocked(Haptics.selectionAsync).mockImplementationOnce(() => {
      throw new Error("no haptics on a simulator");
    });
    expect(() => play("selection", "ios")).not.toThrow();
    jest.mocked(Haptics.notificationAsync).mockRejectedValueOnce(new Error("old device"));
    expect(() => haptics.success()).not.toThrow();
    await Promise.resolve();
  });

  it("nothing plays where there are no haptics (the web, tests)", () => {
    play("light", "web");
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });
});
