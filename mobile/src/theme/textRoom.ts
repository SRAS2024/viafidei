import { Dimensions } from "react-native";
import { create } from "zustand";

/**
 * The reader's text size and the window's width, kept live in one store (as the display
 * settings are, src/a11y/flags.ts), so a Text that has something to keep whole on a line
 * (src/components/Text.tsx) reads a cheap selector instead of each Text listening itself.
 */
export type TextRoom = {
  /** The text size chosen on the phone (1: the usual one). */
  scale: number;
  width: number;
};

function read(): TextRoom {
  const { fontScale, width } = Dimensions.get("window");
  return { scale: fontScale, width };
}

export const useTextRoom = create<TextRoom>(read);

let started = false;

/** Starts listening (once per run); called by the first Text. */
export function startTextRoom(): void {
  if (started) return;
  started = true;
  const now = read();
  const known = useTextRoom.getState();
  if (now.scale !== known.scale || now.width !== known.width) useTextRoom.setState(now);
  Dimensions.addEventListener("change", () => useTextRoom.setState(read()));
}
