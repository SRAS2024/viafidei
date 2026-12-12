import { useCallback, useEffect } from "react";

import { useLocale, useT } from "@/i18n";
import { tellLanguage, voiceFor } from "./language";

/** Keeps VoiceOver told of the language the app is in (app/_layout.tsx). */
export function useSpokenLanguage(): void {
  const t = useT();
  useEffect(() => tellLanguage(t), [t]);
}

/**
 * For the `accessibilityLanguage` of an element that stands as one stop: the voice of words in
 * `lang`, none where they are in the app's own language (voiceFor). A `Text` does this with its
 * own `lang`; but iOS asks only the element it stands on, so a stop made of several texts has to
 * name the language itself.
 */
export function useVoiceFor(): (lang: string | null | undefined) => string | undefined {
  const locale = useLocale();
  return useCallback((lang) => voiceFor(lang, locale), [locale]);
}
