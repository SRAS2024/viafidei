import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";

import { announce } from "@/a11y";
import { useT } from "@/i18n";
import { useAccount } from "@/store/account";
import { usePlayer } from "./index";
import { prayAlongWords } from "./words";

/**
 * Says how the prayer under way goes on, once, wherever the member is by then (app/_layout.tsx):
 * its boxes may be drawn on two pages (Explore's first page and the prayer's own), or on none when
 * it cannot go on. Signed out, it ends without a word: the landing says what has happened.
 */
export function PrayAlongVoice(): null {
  const t = useT();
  const { key, title, state, error, busy, otherVoice } = usePlayer(
    useShallow((s) => ({
      key: s.key,
      title: s.title,
      state: s.state,
      error: s.error,
      busy: s.busy,
      otherVoice: s.otherVoice,
    })),
  );
  const said = useRef("");
  useEffect(() => {
    if (!key || !useAccount.getState().user) return;
    const inOtherVoice = state === "playing" && otherVoice;
    const words =
      state === "preparing" && !busy
        ? t("site:prayAlong.preparing", { title })
        : [
            prayAlongWords(t, { state, error, busy }),
            inOtherVoice && t("prayAlong.otherVoiceOffline"),
          ]
            .filter(Boolean)
            .join(" ");
    const now = [key, state, error, busy, inOtherVoice].join("|");
    if (!words || said.current === now) return;
    said.current = now;
    announce(words);
  }, [key, title, state, error, busy, otherVoice, t]);
  return null;
}
