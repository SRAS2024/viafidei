import { NativeModule, requireOptionalNativeModule } from "expo";

/**
 * How far an iPad window's controls (iPadOS 26+, the three dots at the top left) reach below the
 * top of the safe area, where nothing else keeps them clear (ios/WindowControls.swift says when
 * that is; ios/WindowControlsModule.swift has the same names). src/shell/windowControls.ts
 * decides what moves.
 */
export type WindowControlsEvents = {
  /** The window was resized, moved or turned, or its controls came or went. */
  onChange(event: { top: number }): void;
};

export declare class WindowControlsModule extends NativeModule<WindowControlsEvents> {
  /** Points below the top of the safe area; 0 where the controls cover nothing of the app. */
  uncoveredTop(): number;
}

/** None on Android, and on an iOS build made before 1.5 (no window controls are cleared there). */
export const WindowControls = requireOptionalNativeModule<WindowControlsModule>("WindowControls");
