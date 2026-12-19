/**
 * The profile photo (DESIGN-1.1 §5.3; docs/api-v1.md §7.7): chosen with the system's photo
 * picker only (PHPicker on iOS, the Android Photo Picker: neither needs a permission), never
 * the camera, and never a crop screen (hard to finish with VoiceOver or TalkBack): the app
 * makes the centred square itself, at most 512 × 512, and sends it as a JPEG.
 *
 * On iOS, `allowsEditing: false` is what keeps the picker on PHPicker: expo-image-picker
 * 58.0.10 (ios/ImagePickerModule.swift launchImagePicker) opens UIImagePickerController and
 * its editor only when editing is allowed. `preferredAssetRepresentationMode: "compatible"`
 * hands over a JPEG instead of an iPhone's HEIC, which the server cannot decode.
 */
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { ApiError, PHONE_OFFLINE } from "@/api/errors";
import type { MessageKey } from "@/i18n";
import { offlineNow } from "@/offline/network";

/** The picker's options: one image from the library, as it is (no editor). */
export const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: false,
  allowsMultipleSelection: false,
  quality: 1,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

/** The side of the photo the app sends (the server keeps 512 × 512 too). */
export const PHOTO_SIDE = 512;

export type SquarePlan = {
  crop: { originX: number; originY: number; width: number; height: number };
  /** Scaled down to this side; null when the picture is already small (never scaled up). */
  resize: number | null;
};

/** Pure and tested: the centred square of a picture `width` × `height`, or null when unknown. */
export function squareCrop(width: number, height: number): SquarePlan | null {
  if (!(width > 0 && height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }
  const side = Math.floor(Math.min(width, height));
  return {
    crop: {
      originX: Math.floor((width - side) / 2),
      originY: Math.floor((height - side) / 2),
      width: side,
      height: side,
    },
    resize: side > PHOTO_SIDE ? PHOTO_SIDE : null,
  };
}

/** The centred square of the picture at `uri` as a JPEG (base64), about 60–140 KB. */
export async function squareJpeg(uri: string, width: number, height: number): Promise<string> {
  let size = { width, height };
  if (!(width > 0 && height > 0)) {
    // The system did not say the picture's size: measure it.
    const probe = await ImageManipulator.manipulate(uri).renderAsync();
    size = { width: probe.width, height: probe.height };
  }
  const plan = squareCrop(size.width, size.height);
  if (!plan) throw new Error("unreadable image");
  const context = ImageManipulator.manipulate(uri).crop(plan.crop);
  if (plan.resize) context.resize({ width: plan.resize, height: plan.resize });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!saved.base64) throw new Error("no image data");
  return saved.base64;
}

/** Opens the system picker; the chosen photo as the square JPEG, or null when closed. */
export async function pickSquarePhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset?.uri) return null;
  return squareJpeg(asset.uri, asset.width, asset.height);
}

const UNSUPPORTED = new Set(["unsupported_type", "heic_unsupported", "invalid_image"]);

/**
 * Pure and tested: the words for a photo that could not be saved (the old one stays); `failed`
 * are the words where the reason says nothing more, for one that could not be removed. `offline`:
 * the phone is offline now (src/offline/network.ts); online, no answer is Via Fidei's (round 4).
 */
export function photoErrorKey(
  e: unknown,
  failed: MessageKey = "site:profile.avatar.error",
  offline = offlineNow(),
): MessageKey {
  if (e instanceof ApiError) {
    // Never sent (the phone is offline): nothing changed, and the page says so (1.5).
    if (e.code === "offline" && e.notSent) {
      const phone = offline || e.reason === PHONE_OFFLINE;
      return phone ? "offline.changesNeedInternet" : "noAnswer.nothingChanged";
    }
    if (e.code === "offline") return offline ? "account.offline" : "noAnswer.tryAgain";
    if (e.status === 413 || e.reason === "too_large" || e.reason === "too_many_pixels") {
      return "site:profile.avatar.tooLarge";
    }
    if (e.reason && UNSUPPORTED.has(e.reason)) return "site:profile.avatar.unsupported";
    if (e.status === 429) return "site:account.rateLimited";
  }
  return failed;
}

/** Pure and tested: the initials drawn without a photo ("VF" without a name). */
export function initialsOf(firstName: string, lastName: string): string {
  const first = Array.from(firstName.trim())[0] ?? "";
  const last = Array.from(lastName.trim())[0] ?? "";
  return `${first}${last}`.toUpperCase() || "VF";
}
