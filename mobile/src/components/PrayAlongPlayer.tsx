import { useEffect, useRef } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { getPlayer, targetKey, usePlayer, type PlayerError, type PrayAlongTarget } from "@/audio";
import { useT, type MessageKey } from "@/i18n";
import { useSettings, type Rate, type Voice } from "@/store/settings";
import { space } from "@/theme/tokens";
import { AnchorHeading } from "./anchors";
import { Button, ButtonRow } from "./Button";
import { Labelled } from "./Layout";
import { SegmentedControl } from "./SegmentedControl";
import { Text } from "./Text";

/** The verb drawn on each half while praying along (inside the website's whole phrase). */
export const HALF_LABEL: Partial<Record<MessageKey, MessageKey>> = {
  "site:prayAlong.pause": "prayAlong.pauseShort",
  "site:prayAlong.resume": "prayAlong.resumeShort",
  "site:prayAlong.stop": "prayAlong.stopShort",
};

const ERROR_KEY: Record<PlayerError, MessageKey> = {
  missing: "site:prayAlong.status.missing",
  unavailable: "site:prayAlong.status.unavailable",
  offline: "prayAlong.offlineNotDownloaded",
  failed: "site:prayAlong.status.error",
};

/**
 * Pray along with one text (a prayer, a novena day, a Rosary set, a guide). The player is
 * shared by the whole app: starting here stops any other. Every change of state is said.
 */
export function PrayAlongPlayer({
  target,
  title,
  heading = true,
  testID = "pray-along",
}: {
  target: PrayAlongTarget;
  title: string;
  heading?: boolean;
  testID?: string;
}) {
  const t = useT();
  const key = targetKey(target);
  const snap = usePlayer();
  const mine = snap.key === key;
  const state = mine ? snap.state : "idle";
  const voice = useSettings((s) => s.voice);
  const rate = useSettings((s) => s.rate);
  const setVoice = useSettings((s) => s.setVoice);
  const setRate = useSettings((s) => s.setRate);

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
  const drawn = (key: MessageKey) => t(key, { title: "" }).replace(/[\s:：]+$/u, "");
  const half = (key: MessageKey) => {
    const short = HALF_LABEL[key];
    return short ? t(short) : drawn(key);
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
            run: () => getPlayer().resume(),
          }
        : active
          ? {
              key: "site:prayAlong.pause" as const,
              icon: "pause" as const,
              run: () => getPlayer().pause(),
            }
          : {
              key: "site:prayAlong.play" as const,
              icon: "megaphone" as const,
              run: () => void getPlayer().start(target, title, rate),
            };
  const withStop = mine && (active || state === "paused");
  const mainButton = (
    <Button
      label={withStop ? half(main.key) : drawn(main.key)}
      spokenLabel={t(main.key, { title })}
      icon={main.icon}
      onPress={main.run}
      testID={`${testID}-main`}
    />
  );

  return (
    <View style={{ gap: space.gutter }} testID={testID}>
      {heading ? <AnchorHeading id="pray-along" title={t("prayAlong.heading")} /> : null}
      {/* One full-width button, or two equal halves while it plays: the row never moves. */}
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
      {status ? (
        <Text
          variant="note"
          tone={state === "error" ? "error" : "soft"}
          testID={`${testID}-status`}
        >
          {status}
        </Text>
      ) : null}
      {voiceNote ? (
        <Text variant="note" tone="soft" testID={`${testID}-voice-note`}>
          {voiceNote}
        </Text>
      ) : null}
      <Labelled label={t("profile.speed")}>
        <SegmentedControl<"1" | "1.25" | "1.5">
          testID={`${testID}-speed`}
          label={t("profile.speed")}
          value={String(rate) as "1" | "1.25" | "1.5"}
          onChange={(k) => {
            const r = Number(k) as Rate;
            setRate(r);
            if (mine) getPlayer().setRate(r);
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
  );
}
