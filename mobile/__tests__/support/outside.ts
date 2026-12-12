/**
 * For the tests that draw the whole app: what opens a page from outside it. A notification that
 * is tapped, and a link that arrives, each as the system hands it over.
 */
import { act } from "expo-router/testing-library";

let tapped: ((response: unknown) => void) | null = null;

/**
 * A stand-in for expo-notifications whose hook answers the notification that was tapped last:
 * jest.mock("expo-notifications", () => require("./support/outside").notifications()).
 */
export function notifications() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof import("react");
  return {
    useLastNotificationResponse: () => {
      const [response, set] = React.useState<unknown>(null);
      React.useEffect(() => {
        tapped = set;
        return () => {
          tapped = null;
        };
      }, []);
      return response;
    },
    // As the module's own: the hook then answers null.
    clearLastNotificationResponse: jest.fn(() => tapped?.(null)),
    setNotificationHandler: () => undefined,
    getPermissionsAsync: jest.fn(async () => ({ granted: true })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    getAllScheduledNotificationsAsync: jest.fn(async () => []),
    cancelScheduledNotificationAsync: jest.fn(async () => undefined),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
    dismissAllNotificationsAsync: jest.fn(async () => undefined),
    scheduleNotificationAsync: jest.fn(async () => "id"),
    setNotificationChannelAsync: jest.fn(async () => undefined),
    getPresentedNotificationsAsync: jest.fn(async () => []),
    dismissNotificationAsync: jest.fn(async () => undefined),
    addNotificationReceivedListener: jest.fn(() => ({ remove: () => undefined })),
    SchedulableTriggerInputTypes: { DAILY: "daily", WEEKLY: "weekly", DATE: "date" },
    AndroidImportance: { MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6 },
    IosAuthorizationStatus: { PROVISIONAL: 3 },
  };
}

/** A reminder's notification, as it comes back when it is tapped. */
export const reminderResponse = (
  id: string,
  title: string,
  url: string,
  { date = 1, kind = "prayer" }: { date?: number; kind?: string } = {},
) => ({
  actionIdentifier: "x",
  notification: {
    date,
    request: {
      identifier: `r:${id}`,
      content: { title, body: "", data: { kind, reminderId: id, url } },
    },
  },
});

/** The person taps a notification: the app is in front again, and is handed what was tapped. */
export const tap = (response: unknown) => act(async () => tapped!(response));

/**
 * Links that arrive while the app is open. Called once in a test file, before anything is drawn:
 * expo-router's test renderer has its own expo-linking, and the listener is put on that one.
 */
export function incomingLinks(): (url: string) => Promise<void> {
  let listeners: ((event: { url: string }) => void)[] = [];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require("expo-linking") as { addEventListener: unknown }).addEventListener = (
    _type: string,
    listener: (event: { url: string }) => void,
  ) => {
    listeners.push(listener);
    return {
      remove: () => {
        listeners = listeners.filter((l) => l !== listener);
      },
    };
  };
  return (url) =>
    act(async () => {
      listeners.forEach((listener) => listener({ url }));
    });
}
