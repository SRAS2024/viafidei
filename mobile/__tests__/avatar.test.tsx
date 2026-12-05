/**
 * The profile photo (DESIGN-1.1 §5.3): the system picker without an editor, the centred
 * square made by the app, the server's refusals in the website's words, and the avatar
 * button with its actions (and none when the server does not know photos yet).
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator } from "expo-image-manipulator";
import { AccessibilityInfo, ActionSheetIOS, Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/errors";
import { translate } from "@/i18n";
import {
  PICKER_OPTIONS,
  initialsOf,
  photoErrorKey,
  pickSquarePhoto,
  squareCrop,
  squareJpeg,
} from "@/profile/photo";

const mockSet = jest.fn(async (_b64: string) => undefined);
const mockRemove = jest.fn(async () => undefined);
jest.mock("@/account", () => ({
  setProfilePhoto: (b64: string) => mockSet(b64),
  removeProfilePhoto: () => mockRemove(),
}));
jest.mock("@/sync/account", () => ({ heldForAgreement: () => false }));
jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

// eslint-disable-next-line import/first
import { Avatar } from "@/profile/Avatar";

const launch = ImagePicker.launchImageLibraryAsync as jest.Mock;
const manipulate = ImageManipulator.manipulate as jest.Mock;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Network = require("expo-network") as { getNetworkStateAsync: jest.Mock };

const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
const ui = (node: React.ReactElement) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      {node}
    </SafeAreaProvider>,
  );

let said: jest.SpyInstance;
beforeEach(() => {
  mockSet.mockClear();
  mockRemove.mockClear();
  launch.mockReset();
  launch.mockResolvedValue({ canceled: true, assets: null });
  manipulate.mockClear();
  said = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
});
afterEach(() => said.mockRestore());

describe("choosing a photo", () => {
  it("opens the system picker with no editor and no crop screen (PHPicker, the Photo Picker)", () => {
    expect(PICKER_OPTIONS).toMatchObject({
      mediaTypes: ["images"],
      allowsEditing: false,
      allowsMultipleSelection: false,
      preferredAssetRepresentationMode: "compatible",
    });
    expect(PICKER_OPTIONS).not.toHaveProperty("aspect");
  });

  it.each([
    ["a portrait photo", 3024, 4032, { originX: 0, originY: 504, width: 3024, height: 3024 }, 512],
    ["a landscape photo", 4032, 3024, { originX: 504, originY: 0, width: 3024, height: 3024 }, 512],
    ["a square photo", 1000, 1000, { originX: 0, originY: 0, width: 1000, height: 1000 }, 512],
    [
      "a small one (never scaled up)",
      300,
      400,
      { originX: 0, originY: 50, width: 300, height: 300 },
      null,
    ],
  ])("%s: the centred square", (_name, w, h, crop, resize) => {
    expect(squareCrop(w, h)).toEqual({ crop, resize });
  });

  it("an unknown size reads as none; the app then measures the picture", async () => {
    expect(squareCrop(0, 0)).toBeNull();
    expect(squareCrop(Number.NaN, 10)).toBeNull();
    const b64 = await squareJpeg("file:///p.jpg", 0, 0);
    expect(b64).toBe("/9j/AA==");
    // Measured (1000 × 1000 here), then cropped and saved.
    expect(manipulate).toHaveBeenCalledTimes(2);
  });

  it("makes a 512 JPEG of the square at 0.82, as the website's picker does", async () => {
    launch.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///IMG_1.jpg", width: 3024, height: 4032 }],
    });
    expect(await pickSquarePhoto()).toBe("/9j/AA==");
    expect(launch).toHaveBeenCalledWith(PICKER_OPTIONS);
    const ctx = manipulate.mock.results[0]!.value as { steps: unknown[] };
    expect(ctx.steps).toEqual([
      { crop: { originX: 0, originY: 504, width: 3024, height: 3024 } },
      { resize: { width: 512, height: 512 } },
    ]);
  });

  it("closing the picker changes nothing", async () => {
    expect(await pickSquarePhoto()).toBeNull();
  });
});

describe("the server's refusals, in the website's words", () => {
  it.each([
    [new ApiError("invalid_request", 413, { reason: "too_large" }), "Image is too large to save"],
    [
      new ApiError("unprocessable", 422, { reason: "too_many_pixels" }),
      "Image is too large to save",
    ],
    [
      new ApiError("unprocessable", 422, { reason: "heic_unsupported" }),
      "Choose a JPG, PNG, or WEBP image",
    ],
    [
      new ApiError("unprocessable", 422, { reason: "unsupported_type" }),
      "Choose a JPG, PNG, or WEBP image",
    ],
    [
      new ApiError("unprocessable", 422, { reason: "invalid_image" }),
      "Choose a JPG, PNG, or WEBP image",
    ],
    [
      new ApiError("rate_limited", 429),
      "Too many attempts. Please wait a few minutes, then try again.",
    ],
    [new ApiError("offline", 0), "You're offline. Connect to the internet and try again."],
    [new ApiError("unavailable", 503, { reason: "busy" }), "Could not save photo"],
    [new Error("decoder"), "Could not save photo"],
  ])("%s", (e, words) => {
    expect(translate("en", photoErrorKey(e))).toBe(words);
  });

  it("initials, and VF without a name", () => {
    expect(initialsOf("Emma", "Dawson")).toBe("ED");
    expect(initialsOf(" ", "")).toBe("VF");
  });
});

describe("the avatar", () => {
  const EMMA = { firstName: "Emma", lastName: "Dawson" };

  it("without photos on the server (an older website): the initials only, no button", async () => {
    await ui(<Avatar member={EMMA} size={112} />);
    expect(
      screen.getByTestId("avatar-initials", { includeHiddenElements: true }),
    ).toHaveTextContent("ED");
    expect(screen.queryByRole("button", { name: "Profile photo" })).toBeNull();
  });

  it("no photo yet: 'Profile photo, none', with Choose from library as an action", async () => {
    await ui(<Avatar member={{ ...EMMA, photoUrl: null }} size={112} />);
    const button = screen.getByRole("button", { name: "Profile photo" });
    expect(button.props.accessibilityValue).toEqual({ text: "none" });
    expect(button.props.accessibilityHint).toBe("Changes or removes your photo.");
    expect(button.props.accessibilityActions).toEqual([
      { name: "choose", label: "Choose from library" },
    ]);
  });

  it("a photo: 'set', shown from its address, with Remove photo too", async () => {
    await ui(
      <Avatar
        member={{ ...EMMA, photoUrl: "https://etviafidei.com/api/v1/photos/a.b" }}
        size={112}
      />,
    );
    const button = screen.getByRole("button", { name: "Profile photo" });
    expect(button.props.accessibilityValue).toEqual({ text: "set" });
    expect(screen.getByTestId("avatar-image").props.source).toEqual({
      uri: "https://etviafidei.com/api/v1/photos/a.b",
    });
    expect(button.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual([
      "choose",
      "remove",
    ]);
  });

  it("a stored photo that fails to load: the initials, but Remove photo stays (the account keeps it)", async () => {
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await ui(<Avatar member={{ ...EMMA, photoUrl: "https://x.org/expired" }} size={112} />);
    await act(async () => screen.getByTestId("avatar-image").props.onError());
    expect(screen.queryByTestId("avatar-image")).toBeNull();
    expect(
      screen.getByTestId("avatar-initials", { includeHiddenElements: true }),
    ).toHaveTextContent("ED");
    const button = screen.getByRole("button", { name: "Profile photo" });
    expect(button.props.accessibilityValue).toEqual({ text: "set" });
    expect(button.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual([
      "choose",
      "remove",
    ]);
    await fireEvent.press(button);
    expect(sheet.mock.calls[0]![0]).toMatchObject({
      options: ["Choose from library", "Remove photo", "Cancel"],
    });
    sheet.mockRestore();
  });

  it("a press opens the system's menu: Choose from library, Remove photo, Cancel", async () => {
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await ui(<Avatar member={{ ...EMMA, photoUrl: "https://x.org/p" }} size={112} />);
    await fireEvent.press(screen.getByRole("button", { name: "Profile photo" }));
    expect(sheet.mock.calls[0]![0]).toMatchObject({
      options: ["Choose from library", "Remove photo", "Cancel"],
      cancelButtonIndex: 2,
      destructiveButtonIndex: 1,
    });
    sheet.mockRestore();
  });

  it("choosing saves the square and says Saving photo…, then Photo saved", async () => {
    launch.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///IMG_2.jpg", width: 4032, height: 3024 }],
    });
    await ui(<Avatar member={{ ...EMMA, photoUrl: null }} size={112} />);
    await act(async () => {
      fireEvent(screen.getByRole("button", { name: "Profile photo" }), "accessibilityAction", {
        nativeEvent: { actionName: "choose" },
      });
    });
    await flush();
    await flush();
    expect(mockSet).toHaveBeenCalledWith("/9j/AA==");
    const words = said.mock.calls.map((c) => c[0]);
    expect(words).toEqual(["Saving photo…", "Photo saved"]);
  });

  it("a refusal shows the website's words and keeps the old photo", async () => {
    mockSet.mockRejectedValueOnce(new ApiError("invalid_request", 413, { reason: "too_large" }));
    launch.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///big.jpg", width: 4000, height: 4000 }],
    });
    await ui(<Avatar member={{ ...EMMA, photoUrl: "https://x.org/old" }} size={112} />);
    await act(async () => {
      fireEvent(screen.getByRole("button", { name: "Profile photo" }), "accessibilityAction", {
        nativeEvent: { actionName: "choose" },
      });
    });
    await flush();
    await flush();
    expect(await screen.findByTestId("photo-error")).toHaveTextContent(
      "Image is too large to save",
    );
    expect(screen.getByTestId("avatar-image").props.source).toEqual({ uri: "https://x.org/old" });
  });

  it("offline: refused with the offline words, and the picker never opens", async () => {
    Network.getNetworkStateAsync.mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
    });
    await ui(<Avatar member={{ ...EMMA, photoUrl: null }} size={112} />);
    await act(async () => {
      fireEvent(screen.getByRole("button", { name: "Profile photo" }), "accessibilityAction", {
        nativeEvent: { actionName: "choose" },
      });
    });
    await flush();
    expect(await screen.findByTestId("photo-error")).toHaveTextContent(
      "You're offline. Connect to the internet and try again.",
    );
    expect(launch).not.toHaveBeenCalled();
  });
  it("Remove asks first, then removes and says Photo removed", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await ui(<Avatar member={{ ...EMMA, photoUrl: "https://x.org/p" }} size={112} />);
    fireEvent(screen.getByRole("button", { name: "Profile photo" }), "accessibilityAction", {
      nativeEvent: { actionName: "remove" },
    });
    expect(alert.mock.calls[0]![0]).toBe("Remove photo?");
    const buttons = alert.mock.calls[0]![2] as AlertButton[];
    expect(buttons.map((b) => b.text)).toEqual(["Cancel", "Remove"]);
    expect(mockRemove).not.toHaveBeenCalled();
    await act(async () => buttons[1]!.onPress?.());
    await flush();
    expect(mockRemove).toHaveBeenCalled();
    expect(said.mock.calls.map((c) => c[0])).toContain("Photo removed");
    alert.mockRestore();
  });
});
