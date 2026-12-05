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
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: async () => ({ granted: true }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => "id"),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  SchedulableTriggerInputTypes: { DAILY: "daily", WEEKLY: "weekly", DATE: "date" },
  // expo-notifications' own values (not Android's NotificationManager numbers).
  AndroidImportance: { MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
}));

// 1.1 (DESIGN-1.1 §10.2-7): the new native modules, as plain stand-ins. A test that needs other
// answers overrides one with jest.mocked(...) or its own jest.mock.

/** The parish web view: a plain view that keeps every prop (source, the load callbacks, …). */
jest.mock("react-native-webview", () => {
  const React = require("react");
  const { View } = require("react-native");
  const WebView = React.forwardRef(function WebView(props, ref) {
    React.useImperativeHandle(ref, () => ({
      goBack: jest.fn(),
      goForward: jest.fn(),
      reload: jest.fn(),
      stopLoading: jest.fn(),
      injectJavaScript: jest.fn(),
      postMessage: jest.fn(),
      requestFocus: jest.fn(),
      clearCache: jest.fn(),
    }));
    return React.createElement(View, { testID: "webview", ...props });
  });
  return { __esModule: true, default: WebView, WebView };
});
/** The system photo picker: the person closes it unless a test says otherwise. */
jest.mock("expo-image-picker", () => {
  const granted = { granted: true, status: "granted", canAskAgain: true, expires: "never" };
  return {
    launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
    launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
    getMediaLibraryPermissionsAsync: jest.fn(async () => granted),
    requestMediaLibraryPermissionsAsync: jest.fn(async () => granted),
    getCameraPermissionsAsync: jest.fn(async () => granted),
    requestCameraPermissionsAsync: jest.fn(async () => granted),
    getPendingResultAsync: jest.fn(async () => null),
    MediaTypeOptions: { All: "All", Videos: "Videos", Images: "Images" },
    UIImagePickerPreferredAssetRepresentationMode: {
      Automatic: "automatic",
      Compatible: "compatible",
      Current: "current",
    },
    PermissionStatus: { GRANTED: "granted", DENIED: "denied", UNDETERMINED: "undetermined" },
  };
});
/** Image edits: the context records each step; the image has the size the last step made. */
jest.mock("expo-image-manipulator", () => {
  function manipulate(uri) {
    const ctx = {
      uri,
      steps: [],
      width: 1000,
      height: 1000,
      crop(rect) {
        ctx.steps.push({ crop: rect });
        ctx.width = rect.width;
        ctx.height = rect.height;
        return ctx;
      },
      resize(size) {
        ctx.steps.push({ resize: size });
        ctx.width = size.width ?? ctx.width;
        ctx.height = size.height ?? ctx.height;
        return ctx;
      },
      rotate(degrees) {
        ctx.steps.push({ rotate: degrees });
        return ctx;
      },
      flip(axis) {
        ctx.steps.push({ flip: axis });
        return ctx;
      },
      extent(options) {
        ctx.steps.push({ extent: options });
        return ctx;
      },
      reset() {
        ctx.steps = [];
        return ctx;
      },
      async renderAsync() {
        const { width, height } = ctx;
        return {
          width,
          height,
          saveAsync: async (options = {}) => ({
            uri: `${uri}#saved`,
            width,
            height,
            ...(options.base64 ? { base64: "/9j/AA==" } : {}),
          }),
        };
      },
    };
    return ctx;
  }
  return {
    ImageManipulator: { manipulate: jest.fn(manipulate) },
    useImageManipulator: (uri) => manipulate(uri),
    manipulateAsync: jest.fn(async (uri) => ({ uri, width: 512, height: 512 })),
    SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
    FlipType: { Vertical: "vertical", Horizontal: "horizontal" },
  };
});
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  performAndroidHapticsAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: {
    Light: "light",
    Medium: "medium",
    Heavy: "heavy",
    Soft: "soft",
    Rigid: "rigid",
  },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
  AndroidHaptics: {
    Confirm: "confirm",
    Reject: "reject",
    Gesture_Start: "gesture-start",
    Gesture_End: "gesture-end",
    Toggle_On: "toggle-on",
    Toggle_Off: "toggle-off",
    Clock_Tick: "clock-tick",
    Context_Click: "context-click",
    Drag_Start: "drag-start",
    Keyboard_Tap: "keyboard-tap",
    Keyboard_Press: "keyboard-press",
    Keyboard_Release: "keyboard-release",
    Long_Press: "long-press",
    Virtual_Key: "virtual-key",
    Virtual_Key_Release: "virtual-key-release",
    No_Haptics: "no-haptics",
    Segment_Tick: "segment-tick",
    Segment_Frequent_Tick: "segment-frequent-tick",
    Text_Handle_Move: "text-handle-move",
  },
}));
/** Liquid Glass: not available in tests (the solid fallbacks are what tests see). */
jest.mock("expo-glass-effect", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    GlassView: (props) => React.createElement(View, props),
    GlassContainer: (props) => React.createElement(View, props),
    isLiquidGlassAvailable: jest.fn(() => false),
    isGlassEffectAPIAvailable: jest.fn(() => false),
  };
});
