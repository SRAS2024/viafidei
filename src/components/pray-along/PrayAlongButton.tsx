"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { usePrayerLanguage } from "@/components/ui/PrayerLanguageChips";
import { formatRate, type Rate } from "@/lib/pray-along/rate";

import {
  followPrayAlongLanguage,
  getPlayerState,
  pausePrayAlong,
  registerPrayAlongButton,
  resumePrayAlong,
  startPrayAlong,
  stopPrayAlong,
  subscribePlayer,
  targetIdOf,
  type PlayerState,
  type PlayerStatus,
  type PrayAlongTarget,
} from "./player";
import { cycleRate, getRate, subscribeRate } from "./rate-store";

/** The player's words in the reader's language; the button labels carry a {title}. */
export interface PrayAlongLabels {
  play: string;
  pause: string;
  resume: string;
  stop: string;
  preparing: string;
  loading: string;
  playing: string;
  paused: string;
  waiting: string;
  stopped: string;
  finished: string;
  unavailable: string;
  /** A line of the prayer can never be said, so nothing of it is played. */
  missing: string;
  error: string;
  /**
   * Said after "error" or "unavailable" when the prayer's place is kept: the megaphone,
   * now named "Resume…", goes on from where it stopped.
   */
  retry: string;
  /**
   * The same, shown on screen: the eye sees only the megaphone, not the name VoiceOver
   * reads, so it names the megaphone.
   */
  retryShown: string;
  /** The speed button's name, also said when it changes: "Speed {rate}". */
  speed: string;
  /** The reader's locale, for the speed's decimal mark ("1,25x" in French). */
  locale: string;
}

const ENGLISH: PrayAlongLabels = {
  play: "Pray along: {title}",
  pause: "Pause praying along: {title}",
  resume: "Resume praying along: {title}",
  stop: "Stop praying along: {title}",
  preparing: "Preparing the audio for {title}",
  loading: "Preparing the audio…",
  playing: "Praying along.",
  paused: "Paused.",
  waiting: "The next part is being prepared…",
  stopped: "Stopped.",
  finished: "Finished.",
  unavailable: "The audio for this prayer is not ready yet. Please try again in a little while.",
  missing: "This prayer cannot be prayed aloud, because part of its audio could not be made.",
  error: "The audio could not be played.",
  retry: "Press “Resume praying along” to go on from where it stopped.",
  retryShown: "Press the megaphone to go on from where it stopped.",
  speed: "Speed {rate}",
  locale: "en",
};

/**
 * How long "Preparing…" waits before it is shown on screen: a playlist that comes at once
 * shows nothing, so the row does not flicker. It is said at once all the same.
 */
export const NOTE_DELAY_MS = 900;
/** How long "Finished." and "Stopped." stay on screen. */
export const NOTE_LINGER_MS = 4_000;

const LabelsContext = createContext<PrayAlongLabels>(ENGLISH);

/** Given once by the root layout, like the Share button's words. */
export function PrayAlongLabelsProvider({
  labels,
  children,
}: {
  labels: PrayAlongLabels;
  children: ReactNode;
}) {
  return <LabelsContext.Provider value={labels}>{children}</LabelsContext.Provider>;
}

/** The megaphone: a cone with a handle, and two sound waves. */
function MegaphoneGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.5 10.2v3.6c0 .6.4 1 1 1H7l7.2 4.1c.7.4 1.3 0 1.3-.7V5.8c0-.8-.6-1.1-1.3-.7L7 9.2H4.5c-.6 0-1 .4-1 1Z" />
      <path d="M7.2 14.8 8.4 19.2c.1.5.6.8 1.1.8h.7c.6 0 1-.6.8-1.2l-1.1-3.4" />
      <path d="M18.2 9.3c.8.7 1.2 1.6 1.2 2.7s-.4 2-1.2 2.7" />
      <path d="M20.1 7.2c1.4 1.3 2.1 3 2.1 4.8s-.7 3.5-2.1 4.8" />
    </svg>
  );
}

function StopGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}

function PauseGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
      <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
    </svg>
  );
}

const ACTIVE = new Set(["loading", "playing", "paused", "waiting"]);

/**
 * The pray-along button: a small megaphone that prays `target` aloud (the Sign of the
 * Cross, the prayer, the Sign of the Cross) in the reader's language, or in Latin or
 * Greek when they chose it on the chips. Changing the chips while it prays goes on in
 * the language chosen, at the part it was saying (player.ts).
 *
 * For VoiceOver: a real button whose name says what it will do ("Pray along: Hail
 * Mary", then "Pause praying along: Hail Mary", "Resume…"); while a prayer is under
 * way, a Stop button beside it and, right of Stop, the speed ("Speed 1x", then 1.25x,
 * 1.5x and 1x again, remembered in this browser and in a member's account); every
 * change said in a status region ("Paused.", "Speed 1.25x", "Finished."). A prayer that
 * stopped on a failure says why and that the megaphone, named "Resume…", goes on from
 * where it stopped. It never takes `disabled`, which would drop focus to the top of the
 * page; when Stop and the speed disappear, focus returns to the megaphone. Keyboard:
 * all are ordinary buttons. Nothing plays until it is pressed.
 *
 * For sighted readers the same words are shown beside the buttons (hidden from screen
 * readers, which hear them in the status region): "Preparing the audio…" once a
 * playlist takes a moment, "Paused.", the reason a prayer stopped, and "Finished." for a
 * few seconds; while it prays, the level meter and the pause glyph show it.
 */
export function PrayAlongButton({
  target,
  title,
  className = "",
}: {
  target: PrayAlongTarget;
  /** What is prayed, as the page names it ("Hail Mary", "Day 3", "the Joyful Mysteries"). */
  title: string;
  className?: string;
}) {
  const labels = useContext(LabelsContext);
  const { language } = usePrayerLanguage();
  const [player, setPlayer] = useState<PlayerState>(() => getPlayerState());
  const [rate, setRate] = useState<Rate>(() => getRate());
  // What the speed button last said: it holds the status region until the next change
  // of state, which is then said in its place (and never the old speed again).
  const [rateNote, setRateNote] = useState<string | null>(null);
  // The state whose words are shown on screen beside the buttons, or null: set by the
  // effect below, which decides when each state's words appear and go.
  const [note, setNote] = useState<PlayerStatus | null>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const id = targetIdOf(target);
  const mine = player.targetId === id;
  const status = mine ? player.status : "idle";
  const active = ACTIVE.has(status);
  // A prayer that stopped on a failure, whose place is kept: the megaphone goes on there.
  const resumable = mine && player.resumable === true;

  useEffect(() => subscribePlayer(setPlayer), []);
  useEffect(() => subscribeRate(setRate), []);
  useEffect(() => registerPrayAlongButton(id), [id]);

  // The prayer language changed on the page (not the first value, which is the page's
  // own as it opens): a prayer of this button under way goes on in it.
  const languageSeen = useRef(false);
  useEffect(() => {
    if (!languageSeen.current) {
      languageSeen.current = true;
      return;
    }
    followPrayAlongLanguage(id, language);
  }, [id, language]);

  // A change of state takes the status region back from the speed.
  useEffect(() => setRateNote(null), [status]);

  // On screen: "Preparing…" only once it takes a moment, "Finished." and "Stopped." for
  // a few seconds, a failure until the next press, nothing while it prays.
  useEffect(() => {
    setNote(null);
    if (status === "idle" || status === "playing") return;
    if (status === "loading" || status === "waiting") {
      const show = window.setTimeout(() => setNote(status), NOTE_DELAY_MS);
      return () => window.clearTimeout(show);
    }
    setNote(status);
    if (status === "finished" || status === "stopped") {
      const hide = window.setTimeout(() => setNote(null), NOTE_LINGER_MS);
      return () => window.clearTimeout(hide);
    }
    return undefined;
  }, [status]);

  // Stop vanishes when the prayer ends: focus that was on it comes back to the megaphone.
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active && document.activeElement === document.body) {
      mainRef.current?.focus();
    }
    wasActive.current = active;
  }, [active]);

  const named = (template: string) => template.replace("{title}", () => title);
  const speedOf = (value: Rate) => {
    const text = formatRate(value, labels.locale);
    return labels.speed.replace("{rate}", () => text);
  };

  let label = named(labels.play);
  if (status === "playing" || status === "waiting") label = named(labels.pause);
  else if (status === "paused" || resumable) label = named(labels.resume);
  else if (status === "loading") label = named(labels.preparing);

  // `forEye`: the words shown on screen, which name the megaphone rather than "Resume".
  const said = (value: PlayerStatus, forEye = false): string => {
    const words = {
      idle: "",
      loading: labels.loading,
      playing: labels.playing,
      paused: labels.paused,
      waiting: labels.waiting,
      finished: labels.finished,
      stopped: labels.stopped,
      unavailable: labels.unavailable,
      missing: labels.missing,
      error: labels.error,
    }[value];
    return resumable && (value === "error" || value === "unavailable")
      ? `${words} ${forEye ? labels.retryShown : labels.retry}`
      : words;
  };
  const message = mine ? said(status) : "";
  const shown = mine && note !== null && note === status ? said(note, true) : "";

  function onMain() {
    if (status === "playing" || status === "waiting") pausePrayAlong();
    else if (status === "paused") resumePrayAlong();
    else if (status === "loading") return;
    else void startPrayAlong(target, { chosen: language, title });
  }

  function onRate() {
    setRateNote(speedOf(cycleRate()));
  }

  function onStop() {
    const focusWasOnStop = document.activeElement === stopRef.current;
    stopPrayAlong();
    if (focusWasOnStop) mainRef.current?.focus();
  }

  return (
    <>
      <span
        className={`vf-pray-along ${className}`.trim()}
        data-status={status}
        // Under way (Stop and the speed shown): the heads beside a title make room (CSS).
        data-active={active ? "" : undefined}
      >
        <button
          ref={mainRef}
          type="button"
          onClick={onMain}
          aria-label={label}
          className="vf-btn vf-btn-sm vf-btn-ghost vf-pray-along-button"
        >
          {status === "playing" || status === "waiting" ? <PauseGlyph /> : <MegaphoneGlyph />}
        </button>
        {status === "playing" ? (
          // A small level meter for sighted readers; still for those who asked for less motion.
          <span className="vf-pray-along-level" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        ) : null}
        {active ? (
          <button
            ref={stopRef}
            type="button"
            onClick={onStop}
            aria-label={named(labels.stop)}
            className="vf-btn vf-btn-sm vf-btn-ghost vf-pray-along-button"
          >
            <StopGlyph />
          </button>
        ) : null}
        {active ? (
          <button
            type="button"
            onClick={onRate}
            aria-label={speedOf(rate)}
            className="vf-btn vf-btn-sm vf-btn-ghost vf-pray-along-rate"
          >
            {formatRate(rate, labels.locale)}
          </button>
        ) : null}
        <span role="status" className="sr-only">
          {rateNote ?? message}
        </span>
      </span>
      {shown ? (
        // The status region's words, for the eye (a screen reader hears them there): a
        // line of their own under the row of buttons the megaphone stands in, so the
        // buttons beside it (Share, Favorite) stay where they are.
        <span className="vf-pray-along-note" aria-hidden="true">
          {shown}
        </span>
      ) : null}
    </>
  );
}
