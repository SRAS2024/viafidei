import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { View } from "react-native";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import {
  getPlayer,
  namedNote,
  prayerChosen,
  targetKey,
  usePlayer,
  withChosen,
  type PrayAlongTarget,
} from "@/audio";
import { magicTapProps } from "@/audio/magicTap";
import { isActiveState, noteOrigin, pathForTarget, registerOnScreen } from "@/audio/nowPraying";
import { languageNoteWords, prayAlongWords } from "@/audio/words";
import { haptics } from "@/feedback/haptics";
import { useT, type Translate } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { useOfflineNow } from "@/offline/network";
import { useSettings, type Rate, type Voice } from "@/store/settings";
import { space } from "@/theme/tokens";
import { AnchorHeading, useAnchors } from "./anchors";
import { Box, BoxRow } from "./Boxes";
import { Labelled } from "./Layout";
import { playerAnchor } from "./playerLanding";
import { SegmentedControl } from "./SegmentedControl";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** A speed as the reader's language writes its figure: "1.25×", "1,25×", "1.25배". */
export function speedLabel(t: Translate, rate: number): string {
  return t("profile.rate", { rate: formatNumber(rate, t.locale) });
}

/**
 * The Voice and speed choices (DESIGN-1.1 §4.7), in a sheet so the page keeps one clear action:
 * the same settings as Profile settings' Audio, kept on this device (and with the account).
 */
export function VoiceAndSpeedSheet({
  visible,
  onClose,
  opener,
  active,
  testID = "pray-along",
}: {
  visible: boolean;
  onClose: () => void;
  opener?: RefObject<ViewRef | null>;
  /** A prayer of this page is under way: a new speed applies at once. */
  active: boolean;
  testID?: string;
}) {
  const t = useT();
  const voice = useSettings((s) => s.voice);
  const rate = useSettings((s) => s.rate);
  const setVoice = useSettings((s) => s.setVoice);
  const setRate = useSettings((s) => s.setRate);
  return (
    <Sheet
      visible={visible}
      title={t("player.voiceAndSpeed")}
      onClose={onClose}
      opener={opener}
      testID={`${testID}-sheet`}
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
        <Labelled label={t("profile.speed")}>
          <SegmentedControl<"1" | "1.25" | "1.5">
            testID={`${testID}-speed`}
            label={t("profile.speed")}
            value={String(rate) as "1" | "1.25" | "1.5"}
            onChange={(k) => {
              const r = Number(k) as Rate;
              setRate(r);
              if (active) getPlayer().setRate(r);
            }}
            options={(["1", "1.25", "1.5"] as const).map((k) => ({
              key: k,
              label: speedLabel(t, Number(k)),
            }))}
          />
        </Labelled>
        <Labelled label={t("site:profile.settings.audio.voice")}>
          <SegmentedControl<Voice>
            testID={`${testID}-voice`}
            label={t("site:profile.settings.audio.voice")}
            value={voice}
            onChange={setVoice}
            options={[
              { key: "female", label: t("site:profile.settings.audio.female") },
              { key: "male", label: t("site:profile.settings.audio.male") },
            ]}
          />
        </Labelled>
      </View>
    </Sheet>
  );
}

/** The state of one text's pray-along, its words, and what its buttons do (one place for both). */
function usePrayAlong(target: PrayAlongTarget, title: string, path: string | undefined) {
  const t = useT();
  const key = targetKey(target);
  const snap = usePlayer();
  const mine = snap.key === key;
  const state = mine ? snap.state : "idle";
  const rate = useSettings((s) => s.rate);
  // Its words follow the network, drawn (round 4, round 2: prayAlongWords).
  const offline = useOfflineNow();
  const status = prayAlongWords(t, { state, error: snap.error, busy: snap.busy }, offline);
  // Offline with only the other voice downloaded: it plays in that voice, and says so.
  const voiceNote =
    mine && snap.otherVoice && state !== "error" ? t("prayAlong.otherVoiceOffline") : "";
  const active = state === "playing" || state === "waiting";
  // The prayer's language (being prepared, now here, or not to be had): the eye reads what the
  // screen reader is told (PrayAlongVoice). "Now" stays too, in the same place, until the prayer
  // ends or the language changes again: a screen reader resting on the note keeps its place when
  // the new language comes, and only the words change.
  const note = mine && (active || state === "paused") ? snap.note : null;
  const languageNote = note ? languageNoteWords(t, note) : "";
  // What the screen reader is told it says: a note put right while the prayer plays keeps the
  // words it was told in until the prayer pauses (LanguageNote.named), so a screen reader resting
  // on it says nothing over the prayer (1.5 round 6).
  const named = namedNote(note);
  const languageNoteNamed = named ? languageNoteWords(t, named) : "";
  const start = () => {
    haptics.light();
    noteOrigin(key, path ?? pathForTarget(target));
    // In the reader's prayer language (the Latin and Greek chips); a change of it while the
    // prayer is under way is followed by the player itself (src/audio/index.ts).
    const chosen = prayerChosen(useSettings.getState().prayerLanguage);
    void getPlayer().start(withChosen(target, chosen), title, rate);
  };
  // While preparing nothing is prayed yet, so the button stops it (a pause from the lock
  // screen or a call holds it instead, and Resume then goes on preparing).
  const main =
    state === "preparing"
      ? {
          key: "site:prayAlong.stop" as const,
          icon: "stop" as const,
          run: () => getPlayer().stop(),
        }
      : state === "paused"
        ? {
            key: "site:prayAlong.resume" as const,
            icon: "play" as const,
            run: () => {
              haptics.selection();
              getPlayer().resume();
            },
          }
        : active
          ? {
              key: "site:prayAlong.pause" as const,
              icon: "pause" as const,
              run: () => {
                haptics.selection();
                getPlayer().pause();
              },
            }
          : { key: "site:prayAlong.play" as const, icon: "megaphone" as const, run: start };
  return {
    key,
    mine,
    state,
    rate,
    status,
    voiceNote,
    languageNote,
    languageNoteNamed,
    main,
    underWay: mine && isActiveState(state),
    withStop: mine && (active || state === "paused"),
  };
}

/**
 * The state of a pray-along in words, for the eye (the screen reader hears them as they
 * change): small print on a line of its own under the row of boxes, as the website's
 * .vf-pray-along-note, so the boxes beside the megaphone never move. What became of the prayer's
 * language (being prepared, now here, not to be had) is said once too, and stays here for the
 * screen reader to find again: one line whose words change as it changes, never taken away under
 * the screen reader while the prayer goes on.
 */
export function PrayAlongNote({
  target,
  title,
  testID = "pray-along",
}: {
  target: PrayAlongTarget;
  title: string;
  testID?: string;
}) {
  const p = usePrayAlong(target, title, undefined);
  const told = Boolean(p.status || p.voiceNote);
  if (!told && !p.languageNote) return null;
  return (
    <View style={{ gap: 2 }}>
      {told ? (
        <View aria-hidden style={{ gap: 2 }}>
          {p.status ? (
            <Text
              variant="meta"
              tone={p.state === "error" ? "error" : "faint"}
              testID={`${testID}-status`}
              style={{ fontSize: 13, lineHeight: 18 }}
            >
              {p.status}
            </Text>
          ) : null}
          {p.voiceNote ? (
            <Text
              variant="meta"
              tone="faint"
              testID={`${testID}-voice-note`}
              style={{ fontSize: 13, lineHeight: 18 }}
            >
              {p.voiceNote}
            </Text>
          ) : null}
        </View>
      ) : null}
      {p.languageNote ? (
        // One element named by what the screen reader was told, its drawn words hidden from it (as
        // the Now praying bar): TalkBack says a focused element's new name at once, but not a
        // change of words hidden under it, so words put right while the prayer plays are seen,
        // not said over the prayer; once it pauses the name follows (LanguageNote.named).
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={p.languageNoteNamed}
          testID={`${testID}-language-note`}
        >
          <Text
            variant="meta"
            tone="faint"
            aria-hidden
            testID={`${testID}-language-note-words`}
            style={{ fontSize: 13, lineHeight: 18 }}
          >
            {p.languageNote}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Pray along in the website's look (PrayAlongButton): a round megaphone among the page's
 * boxes; while a prayer is under way it is Pause or Resume, drawn in the link colour, with a
 * round Stop beside it. The app's Voice and speed box (the speed it prays at, "1×") stands
 * beside them and opens the voice and speed in a sheet. Each box speaks its whole name
 * ("Pray along: Hail Mary", "Stop praying along: Hail Mary"); every change of state is said
 * (PrayAlongVoice).
 *
 * Drawn inside a row of boxes (a fragment): `PrayAlongNote` draws the state's words under it.
 * While its screen is focused the page's player tells the app it is on screen, so the global
 * Now praying bar is not drawn twice. Magic Tap pauses and resumes (PrayAlongPlayer).
 */
export function PrayAlongBox({
  target,
  title,
  path,
  anchorId,
  testID = "pray-along",
}: {
  target: PrayAlongTarget;
  title: string;
  /** The page this player is on (the Now praying bar opens it again); default the target's page. */
  path?: string;
  /** The "Pray along" jump link's target: the cursor lands on the megaphone. */
  anchorId?: string;
  testID?: string;
}) {
  const t = useT();
  const p = usePrayAlong(target, title, path);
  const [settings, setSettings] = useState(false);

  // On screen while the page is focused: the global Now praying bar stays away.
  useFocusEffect(useCallback(() => registerOnScreen(p.key), [p.key]));

  const main = useRef<ViewRef>(null);
  const voiceAndSpeed = useRef<ViewRef>(null);
  // Round 7 (iOS final F5): the Now praying bar opens this page at this box (playerLanding.ts).
  const anchors = useAnchors();
  useEffect(() => anchors.register(playerAnchor(p.key), main), [anchors, p.key]);
  const speed = speedLabel(t, p.rate);
  return (
    <>
      <Box
        ref={main}
        round
        icon={p.main.icon}
        label={t(p.main.key, { title })}
        emphasis={p.underWay}
        onPress={p.main.run}
        anchorId={anchorId}
        testID={`${testID}-main`}
      />
      {p.withStop ? (
        <Box
          round
          icon="stop"
          label={t("site:prayAlong.stop", { title })}
          onPress={() => {
            getPlayer().stop();
            // Stop goes with what it stopped.
            focusScreenReaderOn(main, 250);
          }}
          testID={`${testID}-stop`}
        />
      ) : null}
      <Box
        ref={voiceAndSpeed}
        drawn={speed}
        label={t("player.voiceAndSpeed")}
        spokenLabel={`${t("player.voiceAndSpeed")}${comma(t.locale)}${speed}`}
        onPress={() => setSettings(true)}
        testID={`${testID}-settings`}
      />
      <VoiceAndSpeedSheet
        visible={settings}
        onClose={() => setSettings(false)}
        opener={voiceAndSpeed}
        active={p.mine}
        testID={testID}
      />
    </>
  );
}

/**
 * Pray along with one text (a prayer, a novena day, a Rosary set, a guide), as a part of a
 * page: an optional "Pray along" heading (a jump link's target), the website's boxes, and the
 * state in words under them. The player is shared by the whole app: starting here stops any
 * other. Magic Tap pauses and resumes while it is under way.
 */
export function PrayAlongPlayer({
  target,
  title,
  heading = true,
  path,
  anchorId,
  testID = "pray-along",
}: {
  target: PrayAlongTarget;
  title: string;
  heading?: boolean;
  /** With no heading, the "Pray along" jump link's target is the megaphone itself. */
  anchorId?: string;
  /** The page this player is on (the Now praying bar opens it again); default the target's page. */
  path?: string;
  testID?: string;
}) {
  const t = useT();
  const underWay = usePlayer((s) => s.key === targetKey(target) && isActiveState(s.state));
  return (
    <View style={{ gap: space.close }} testID={testID} {...magicTapProps(underWay)}>
      {heading ? <AnchorHeading id="pray-along" title={t("prayAlong.heading")} /> : null}
      <BoxRow testID={`${testID}-row`}>
        <PrayAlongBox
          target={target}
          title={title}
          path={path}
          anchorId={heading ? undefined : anchorId}
          testID={testID}
        />
      </BoxRow>
      <PrayAlongNote target={target} title={title} testID={testID} />
    </View>
  );
}

/** Whether this target is the one being prayed (Magic Tap then pauses and resumes it). */
export function usePrayAlongUnderWay(target: PrayAlongTarget | null | undefined): boolean {
  const key = target ? targetKey(target) : null;
  return usePlayer((s) => key !== null && s.key === key && isActiveState(s.state));
}
