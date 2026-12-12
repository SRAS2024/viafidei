/**
 * When each notification came, as the bell's panel says it: the day and the hour are those of the
 * phone where it is now, and stay so while the panel is open, over midnight and in another zone.
 */
import { act, render, screen } from "@testing-library/react-native";

import { NotificationsPanel } from "@/explore/NotificationsPanel";
import { useInbox } from "@/inbox/store";
import { useSettings } from "@/store/settings";
import { listen } from "./support/app";
import { phoneHome, phoneIn } from "./support/zone";

/** 11:58 at night in New York; the notification came there at noon. */
const NOW = Date.parse("2026-12-13T04:58:00.000Z");
const NOON = "2026-12-12T17:00:00.000Z";

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  phoneIn("America/New_York");
  listen();
  useSettings.setState({ locale: "en" });
  useInbox.setState({
    entries: [
      {
        id: "n1",
        kind: "general",
        title: "The Angelus",
        body: "It is noon.",
        url: "/my-content",
        firedAt: NOON,
        readAt: NOON,
      },
    ],
  });
  await render(
    <NotificationsPanel open top={100} onClose={() => undefined} onOpenEntry={() => undefined} />,
  );
});
afterEach(() => {
  phoneHome();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** A narrow no-break space stands before AM and PM. */
const when = () =>
  (screen.getByTestId("inbox-n1").props.accessibilityLabel as string)
    .replace(/[  ]/g, " ")
    .replace(/^.*noon\. /, "");
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

it("at midnight today's become yesterday's", async () => {
  expect(when()).toBe("Today, 12:00 PM");
  await pass(119_000);
  expect(when()).toBe("Today, 12:00 PM");
  await pass(2_000);
  expect(when()).toBe("Yesterday, 12:00 PM");
});

it("another zone is seen within a minute, on the same day too", async () => {
  phoneIn("America/Los_Angeles"); // 8:58 PM on the same day
  await pass(60_000);
  expect(when()).toBe("Today, 9:00 AM");
  phoneIn("Europe/Rome"); // 5:59 AM on the next
  await pass(60_000);
  expect(when()).toBe("Yesterday, 6:00 PM");
});
