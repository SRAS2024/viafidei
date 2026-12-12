import { requireOptionalNativeModule } from "expo";

/**
 * What an iPhone or iPad lets an app tell VoiceOver that React Native does not pass on
 * (ios/ScreenReaderModule.swift has the same names). src/a11y/language.ts decides what is told.
 */
export type ScreenReaderModule = {
  /** The phone's first language ("en-US"), whatever the app's own is. */
  phoneLanguage(): string | null;
  /** The language of every word that has none of its own; null where it is the phone's. */
  setLanguage(tag: string | null): void;
  /** React Native's own sentences about the links inside a text, each under its English one. */
  setWords(words: Record<string, string>): void;
  /** Says `text` in the language of `tag`, behind what is being said. */
  announce(text: string, tag: string): void;
};

/** None on Android: an app cannot tell TalkBack its language. */
export const ScreenReader = requireOptionalNativeModule<ScreenReaderModule>("ScreenReader");
