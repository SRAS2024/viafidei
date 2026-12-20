import { useEffect, useRef } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

import { announce } from "@/a11y";
import { whenHeard } from "@/a11y/heard";
import { say } from "@/a11y/voice";
import { useT } from "@/i18n";
import { useAccount } from "@/store/account";
import { usePlayer, type LanguageNote } from "./index";
import { languageNoteWords, prayAlongWords } from "./words";

/**
 * What is said of the prayer's language waits this long, then for what the app was saying (the
 * chip's own word, "Latin"): TalkBack says the chip's new state by itself, and a word said at once
 * would cut it off. VoiceOver queues it behind them (src/a11y/voice.ts).
 */
export const LANGUAGE_NOTE_AFTER_MS = 600;

/**
 * The latest word about the prayer's language that has been said (the player's own note, as it
 * stands in its state), or null. The iOS 26 tab accessory ends its name with "now" only until it
 * has been heard (src/components/NowPraying.tsx accessoryNote).
 */
export const useLanguageNoteHeard = create<{ note: LanguageNote | null }>(() => ({ note: null }));

/**
 * Says how the prayer under way goes on, once, wherever the member is by then (app/_layout.tsx):
 * its boxes may be drawn on two pages (Explore's first page and the prayer's own), or on none when
 * it cannot go on. Signed out, it ends without a word: the landing says what has happened.
 *
 * Also what becomes of its language (1.5, engine.follow): being prepared, here after a wait, not
 * to be had. Each once, after the chip's own word, and never once it is no longer true.
 */
export function PrayAlongVoice(): null {
  const t = useT();
  const { key, title, state, error, busy, otherVoice, note, press, fromPhone } = usePlayer(
    useShallow((s) => ({
      fromPhone: s.fromPhone === true,
      press: s.press,
      key: s.key,
      title: s.title,
      state: s.state,
      error: s.error,
      busy: s.busy,
      otherVoice: s.otherVoice,
      note: s.note,
    })),
  );
  const said = useRef("");
  useEffect(() => {
    if (!key || !useAccount.getState().user) return;
    const inOtherVoice = state === "playing" && otherVoice;
    // Offline as it was pressed (1.5.1): nothing is fetched, so no "Preparing"; the prayer from
    // the phone ("Praying along.") or why it cannot is the first word said.
    const words =
      state === "preparing" && !busy
        ? fromPhone
          ? ""
          : t("site:prayAlong.preparing", { title })
        : [
            prayAlongWords(t, { state, error, busy }),
            inOtherVoice && t("prayAlong.otherVoiceOffline"),
          ]
            .filter(Boolean)
            .join(" ");
    // `press`: a press answered at once is said each time, as the one before it (round 7 repair).
    const now = [key, state, error, busy, inOtherVoice, press ?? ""].join("|");
    if (!words || said.current === now) return;
    said.current = now;
    announce(words);
  }, [key, title, state, error, busy, otherVoice, press, fromPhone, t]);

  const noteSaid = useRef(0);
  useEffect(() => {
    if (!note || noteSaid.current >= note.n || !key || !useAccount.getState().user) return;
    const words = languageNoteWords(t, note);
    let gone = false;
    let unsay: (() => void) | null = null;
    const timer = setTimeout(() => {
      void whenHeard().then(() => {
        if (gone) return;
        unsay = say(words, () => {
          noteSaid.current = Math.max(noteSaid.current, note.n);
          useLanguageNoteHeard.setState({ note });
        });
      });
    }, LANGUAGE_NOTE_AFTER_MS);
    // A newer word, or none (no longer true): this one is not said.
    return () => {
      gone = true;
      clearTimeout(timer);
      unsay?.();
    };
  }, [note, key, t]);
  return null;
}
