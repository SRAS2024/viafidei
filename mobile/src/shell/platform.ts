import { Platform } from "react-native";

/**
 * iOS 26 and later: the Liquid Glass tab bar, its bottom accessory (Now praying) and its
 * minimize behaviour. Read each time (not once at load), so a test can change the version.
 */
export function isIOS26OrLater(): boolean {
  if (Platform.OS !== "ios") return false;
  const major = parseInt(String(Platform.Version), 10);
  return Number.isFinite(major) && major >= 26;
}
