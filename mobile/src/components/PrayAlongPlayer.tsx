import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { getPlayer, targetKey, usePlayer, type PlayerError, type PrayAlongTarget } from "@/audio";
import { magicTapProps } from "@/audio/magicTap";
import { isActiveState, noteOrigin, pathForTarget, registerOnScreen } from "@/audio/nowPraying";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey } from "@/i18n";
import { useSettings, type Rate, type Voice } from "@/store/settings";
import { space } from "@/theme/tokens";
import { AnchorHeading } from "./anchors";
import { Button, ButtonRow } from "./Button";
import { useCardFrame } from "./Card";
import { Labelled } from "./Layout";
import { SegmentedControl } from "./SegmentedControl";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** The verb drawn on each half while praying along (inside the website's whole phrase). */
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

/**
 * The Voice and speed choices (DESIGN-1.1 §4.7), in a sheet so the page keeps one clear action:
 * the same settings as Profile → Settings, kept on this device (and with the account).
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
              label: t("profile.rate", { rate: k }),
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

/**
 * Pray along with one text (a prayer, a novena day, a Rosary set, a guide). The player is
 * shared by the whole app: starting here stops any other. Every change of state is said.
 *
 * 1.1 (DESIGN-1.1 §4.7): one primary pill while idle; while praying, a compact card with the
 * two equal halves (Pause or Resume, and Stop: the row never moves) and the state; Voice and
 * speed in a sheet. While its screen is focused the page's player tells the app it is on
 * screen, so the global Now praying bar is not drawn twice. Magic Tap pauses and resumes.
 */
export function PrayAlongPlayer({
  target,
  title,
  heading = true,
  path,
  testID = "pray-along",
}: {
  target: PrayAlongTarget;
  title: string;
  heading?: boolean;
  /** The page this player is on (the Now praying bar opens it again); default the target's page. */
  path?: string;
  testID?: string;
}) {
  const t = useT();
  const key = targetKey(target);
  const snap = usePlayer();
  const mine = snap.key === key;
  const state = mine ? snap.state : "idle";
  const rate = useSettings((s) => s.rate);
  const frame = useCardFrame();
  const [settings, setSettings] = useState(false);

  // On screen while the page is focused: the global Now praying bar stays away.
  useFocusEffect(useCallback(() => registerOnScreen(key), [key]));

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

  const said = useRef<string>("");
  useEffect(() => {
    if (!mine) return;
    const base = state === "preparing" ? t("site:prayAlong.preparing", { title }) : status;
    const text = state === "playing" && voiceNote ? `${base} ${voiceNote}` : base;
    const tag = `${state}|${snap.error ?? ""}|${voiceNote ? "v" : ""}`;
    if (text && said.current !== tag) {
      said.current = tag;
      announce(text);
    }
  }, [mine, state, status, snap.error, t, title, voiceNote]);

  const active = state === "playing" || state === "waiting";
  // A full-width button shows the website's words without the title ("Pray along"); the
  // two halves while praying show the verb alone ("Pause", "Stop"), so neither wraps. The
  // screen reader hears the whole name ("Pause praying along: Hail Mary"), which holds the
  // drawn words (tested in every language), so Voice Control finds it by them too.
  const drawn = (k: MessageKey) => t(k, { title: "" }).replace(/[\s:：]+$/u, "");
  const half = (k: MessageKey) => {
    const short = HALF_LABEL[k];
    return short ? t(short) : drawn(k);
  };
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
  const underWay = mine && isActiveState(state);
  const withStop = mine && (active || state === "paused");
  const mainButton = (
    <Button
      label={withStop ? half(main.key) : drawn(main.key)}
      spokenLabel={t(main.key, { title })}
      icon={main.icon}
      onPress={main.run}
      large={!underWay}
      pill={!underWay}
      testID={`${testID}-main`}
    />
  );
  const settingsButton = (
    <View style={{ alignItems: underWay ? "flex-start" : "center" }}>
      <Button
        variant="quiet"
        label={t("player.voiceAndSpeed")}
        icon="sliders"
        onPress={() => setSettings(true)}
        testID={`${testID}-settings`}
      />
    </View>
  );
  const lines = (
    <>
      {status ? (
        <Text
          variant="note"
          tone={state === "error" ? "error" : "soft"}
          testID={`${testID}-status`}
          style={underWay ? undefined : { textAlign: "center" }}
        >
          {status}
        </Text>
      ) : null}
      {voiceNote ? (
        <Text variant="note" tone="soft" testID={`${testID}-voice-note`}>
          {voiceNote}
        </Text>
      ) : null}
    </>
  );

  return (
    <View style={{ gap: space.gutter }} testID={testID} {...magicTapProps(underWay)}>
      {heading ? <AnchorHeading id="pray-along" title={t("prayAlong.heading")} /> : null}
      {underWay ? (
        // Praying: a compact card. The halves never move while the state changes.
        <View
          style={[frame, { padding: space.gutter, gap: space.close }]}
          testID={`${testID}-card`}
        >
          <Text variant="cardTitle" numberOfLines={2}>
            {title}
          </Text>
          {lines}
          {withStop ? (
            <ButtonRow>
              {mainButton}
              <Button
                variant="secondary"
                label={half("site:prayAlong.stop")}
                spokenLabel={t("site:prayAlong.stop", { title })}
                icon="stop"
                onPress={() => getPlayer().stop()}
                testID={`${testID}-stop`}
              />
            </ButtonRow>
          ) : (
            mainButton
          )}
          {settingsButton}
        </View>
      ) : (
        <>
          {mainButton}
          {lines}
          {settingsButton}
        </>
      )}
      <VoiceAndSpeedSheet
        visible={settings}
        onClose={() => setSettings(false)}
        active={mine}
        testID={testID}
      />
    </View>
  );
}
