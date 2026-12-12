import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { getPlayer, targetKey, usePlayer, type PlayerError, type PrayAlongTarget } from "@/audio";
import { magicTapProps } from "@/audio/magicTap";
import { isActiveState, noteOrigin, pathForTarget, registerOnScreen } from "@/audio/nowPraying";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey, type Translate } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { useSettings, type Rate, type Voice } from "@/store/settings";
import { space } from "@/theme/tokens";
import { AnchorHeading } from "./anchors";
import { Box, BoxRow } from "./Boxes";
import { Labelled } from "./Layout";
import { SegmentedControl } from "./SegmentedControl";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/**
 * The short verb for each of the website's whole phrases (Now praying and Today draw it beside
 * their icon; the boxes here are the website's round icons and only speak the whole phrase).
 */
export const HALF_LABEL: Partial<Record<MessageKey, MessageKey>> = {
  "site:prayAlong.pause": "prayAlong.pauseShort",
  "site:prayAlong.resume": "prayAlong.resumeShort",
  "site:prayAlong.stop": "prayAlong.stopShort",
};

/**
 * The longest verb a half may draw (in characters): with its icon, in capitals, it then stays
 * on one line in half a phone's card at the default text size, so the halves stay alike.
 * Filipino's "Ihinto sandali" (14) broke onto two lines beside "Itigil" on a Pixel.
 */
export const HALF_LABEL_MAX = 10;

const ERROR_KEY: Record<PlayerError, MessageKey> = {
  missing: "site:prayAlong.status.missing",
  unavailable: "site:prayAlong.status.unavailable",
  offline: "prayAlong.offlineNotDownloaded",
  failed: "site:prayAlong.status.error",
};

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
  active,
  testID = "pray-along",
}: {
  visible: boolean;
  onClose: () => void;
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
  const status =
    state === "preparing"
      ? t("site:prayAlong.status.loading")
      : state === "playing"
        ? t("site:prayAlong.status.playing")
        : state === "paused"
          ? t("site:prayAlong.status.paused")
          : state === "waiting"
            ? t("prayAlong.waitingNetwork")
            : state === "finished"
              ? t("site:prayAlong.status.finished")
              : state === "stopped"
                ? t("site:prayAlong.status.stopped")
                : state === "error" && snap.error
                  ? t(ERROR_KEY[snap.error])
                  : "";
  // Offline with only the other voice downloaded: it plays in that voice, and says so.
  const voiceNote =
    mine && snap.otherVoice && state !== "error" ? t("prayAlong.otherVoiceOffline") : "";
  const active = state === "playing" || state === "waiting";
  const start = () => {
    haptics.light();
    noteOrigin(key, path ?? pathForTarget(target));
    void getPlayer().start(target, title, rate);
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
    main,
    underWay: mine && isActiveState(state),
    withStop: mine && (active || state === "paused"),
    error: snap.error,
  };
}

/**
 * The state of a pray-along in words, for the eye (the screen reader hears them as they
 * change): small print on a line of its own under the row of boxes, as the website's
 * .vf-pray-along-note, so the boxes beside the megaphone never move.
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
  if (!p.status && !p.voiceNote) return null;
  return (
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
  );
}

/**
 * Pray along in the website's look (PrayAlongButton): a round megaphone among the page's
 * boxes; while a prayer is under way it is Pause or Resume, drawn in the link colour, with a
 * round Stop beside it. The app's Voice and speed box (the speed it prays at, "1×") stands
 * beside them and opens the voice and speed in a sheet. Each box speaks its whole name
 * ("Pray along: Hail Mary", "Stop praying along: Hail Mary"); every change of state is said.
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

  const said = useRef<string>("");
  useEffect(() => {
    if (!p.mine) return;
    const base = p.state === "preparing" ? t("site:prayAlong.preparing", { title }) : p.status;
    const text = p.state === "playing" && p.voiceNote ? `${base} ${p.voiceNote}` : base;
    const tag = `${p.state}|${p.error ?? ""}|${p.voiceNote ? "v" : ""}`;
    if (text && said.current !== tag) {
      said.current = tag;
      announce(text);
    }
  }, [p.mine, p.state, p.status, p.error, t, title, p.voiceNote]);

  const speed = speedLabel(t, p.rate);
  return (
    <>
      <Box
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
          onPress={() => getPlayer().stop()}
          testID={`${testID}-stop`}
        />
      ) : null}
      <Box
        drawn={speed}
        label={t("player.voiceAndSpeed")}
        spokenLabel={`${t("player.voiceAndSpeed")}${comma(t.locale)}${speed}`}
        onPress={() => setSettings(true)}
        testID={`${testID}-settings`}
      />
      <VoiceAndSpeedSheet
        visible={settings}
        onClose={() => setSettings(false)}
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
