/* eslint-disable no-undef */
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
// Every test starts on a device that has finished the first-open flow (DESIGN-1.1 §10.2-3):
// its saved settings say so. __tests__/onboarding.test.tsx starts from a fresh install instead.
require("@react-native-async-storage/async-storage").__INTERNAL_MOCK_STORAGE__[
  "viafidei-settings"
] = JSON.stringify({ state: { onboardingDone: true }, version: 3 });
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
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => "id"),
  // The system keeps none of them here (reminder-schedule.test.ts has one that does).
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  // 1.2's notifications inbox (src/inbox/feed.ts, session.ts): Notification Center is empty
  // and nothing arrives while open, unless a test says otherwise.
  getPresentedNotificationsAsync: jest.fn(async () => []),
  dismissNotificationAsync: jest.fn(async () => undefined),
  addNotificationReceivedListener: jest.fn(() => ({ remove: () => undefined })),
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
    // One handle for the web view's life, as the native one's; tests reach it as `handle`.
    const [handle] = React.useState(() => ({
      goBack: jest.fn(),
      goForward: jest.fn(),
      reload: jest.fn(),
      stopLoading: jest.fn(),
      injectJavaScript: jest.fn(),
      postMessage: jest.fn(),
      requestFocus: jest.fn(),
      clearCache: jest.fn(),
    }));
    React.useImperativeHandle(ref, () => handle, [handle]);
    return React.createElement(View, { testID: "webview", ...props, handle });
  });
  return { __esModule: true, default: WebView, WebView };
});
/**
 * The month and year wheel (1.4, modules/month-year-wheel): a plain view that keeps every prop. A
 * test turns it with fireEvent(wheel, "pick", { nativeEvent: { month, year } }).
 */
jest.mock("./modules/month-year-wheel/src/NativeWheel", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { NativeWheel: (props) => React.createElement(View, props) };
});
/**
 * What iOS lets an app tell VoiceOver (1.4, modules/screen-reader), on an English phone: plain
 * functions, for a test to spy on. What is said in a language is heard as anything else is.
 */
jest.mock("./modules/screen-reader", () => ({
  ScreenReader: {
    phoneLanguage: () => "en-US",
    setLanguage: () => undefined,
    setWords: () => undefined,
    announce: (text) =>
      require("react-native").AccessibilityInfo.announceForAccessibilityWithOptions(text, {
        queue: true,
      }),
  },
}));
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

/**
 * The native tab bar (iOS: expo-router/native-tabs over react-native-screens' Tabs, a
 * UITabBarController). As on a device, every tab stays mounted (its stack keeps its pages) but
 * only the selected one is on screen and in the accessibility tree. The bar is drawn as plain
 * tab buttons (role tab, the selected state, the item's test id and label) that choose a tab as
 * a tap on the native bar does; the Now praying accessory is drawn when the layout gives one.
 * A hidden bar (tabBarHidden) is not drawn.
 */
jest.mock("react-native-screens", () => {
  const actual = jest.requireActual("react-native-screens");
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  const Selected = React.createContext(null);
  let provenance = 0;
  function Screen({ screenKey, children }) {
    const on = React.useContext(Selected) === screenKey;
    return React.createElement(
      View,
      {
        testID: `native-tab-${screenKey}`,
        style: on ? { flex: 1 } : { display: "none" },
        accessibilityElementsHidden: !on,
        importantForAccessibility: on ? "auto" : "no-hide-descendants",
      },
      children,
    );
  }
  function Host({ children, navStateRequest, onTabSelected, ios, tabBarHidden }) {
    const selected = navStateRequest?.selectedScreenKey ?? null;
    const items = React.Children.toArray(children)
      .filter(React.isValidElement)
      .map((c) => {
        const o = c.props.options ?? c.props;
        return {
          key: c.props.name ?? c.props.screenKey,
          title: o.title,
          testID: o.tabBarItemTestID,
          label: o.tabBarItemAccessibilityLabel ?? o.title,
        };
      });
    const choose = (key) =>
      onTabSelected?.({
        nativeEvent: { selectedScreenKey: key, provenance: ++provenance, actionOrigin: "user" },
      });
    return React.createElement(
      Selected.Provider,
      { value: selected },
      // The host's iOS settings stay readable on it (tests check the minimize behaviour).
      React.createElement(
        View,
        {
          style: { flex: 1 },
          testID: "native-tabs",
          minimizeBehavior: ios?.tabBarMinimizeBehavior,
          controllerMode: ios?.tabBarControllerMode,
          tintColor: ios?.tabBarTintColor,
          tabBarHidden: Boolean(tabBarHidden),
        },
        children,
      ),
      ios?.bottomAccessory
        ? React.createElement(
            View,
            { testID: "native-tabs-accessory" },
            ios.bottomAccessory("regular"),
          )
        : null,
      tabBarHidden
        ? null
        : React.createElement(
            View,
            { accessibilityRole: "tablist", testID: "native-tab-bar" },
            items.map((item) =>
              React.createElement(
                Pressable,
                {
                  key: item.key,
                  testID: item.testID,
                  accessibilityRole: "tab",
                  accessibilityLabel: item.label,
                  accessibilityState: { selected: item.key === selected },
                  onPress: () => choose(item.key),
                },
                React.createElement(Text, null, item.title),
              ),
            ),
          ),
    );
  }
  return { ...actual, Tabs: { ...actual.Tabs, Host, Screen } };
});
