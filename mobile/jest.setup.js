/* eslint-disable no-undef */
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageTag: "en-US", languageCode: "en" }],
}));
jest.mock("expo-file-system", () => {
  class Entry {
    constructor(...parts) {
      this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
    }
    get exists() {
      return global.__vfFiles?.has(this.uri) ?? false;
    }
    create() {}
    delete() {
      global.__vfFiles?.delete(this.uri);
    }
    move(to) {
      global.__vfFiles?.delete(this.uri);
      global.__vfFiles?.add(to.uri);
    }
    get size() {
      return 1000;
    }
  }
  class File extends Entry {
    static async downloadFileAsync(_url, to) {
      global.__vfFiles = global.__vfFiles ?? new Set();
      global.__vfFiles.add(to.uri);
      return to;
    }
  }
  return { File, Directory: Entry, Paths: { document: { uri: "file:///doc" } } };
});
jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock("expo-audio", () => ({
  createAudioPlayer: () => ({
    addListener: () => ({ remove: () => undefined }),
    replace: () => undefined,
    play: () => undefined,
    pause: () => undefined,
    setPlaybackRate: () => undefined,
    setActiveForLockScreen: () => undefined,
  }),
  setAudioModeAsync: async () => undefined,
}));
jest.mock("expo-notifications", () => ({
  useLastNotificationResponse: () => null,
  clearLastNotificationResponse: () => undefined,
  setNotificationHandler: () => undefined,
  getPermissionsAsync: async () => ({ granted: true }),
  requestPermissionsAsync: async () => ({ granted: true }),
  cancelAllScheduledNotificationsAsync: async () => undefined,
  scheduleNotificationAsync: jest.fn(async () => "id"),
  setNotificationChannelAsync: async () => undefined,
  SchedulableTriggerInputTypes: { DAILY: "daily", WEEKLY: "weekly", DATE: "date" },
  AndroidImportance: { DEFAULT: 3 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
}));
