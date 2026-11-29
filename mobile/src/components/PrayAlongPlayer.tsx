import { useEffect, useRef } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { getPlayer, targetKey, usePlayer, type PlayerError, type PrayAlongTarget } from "@/audio";
import { useT, type MessageKey } from "@/i18n";
import { useSettings, type Rate, type Voice } from "@/store/settings";
import { space } from "@/theme/tokens";
import { AnchorHeading } from "./anchors";
import { Button } from "./Button";
import { SegmentedControl } from "./SegmentedControl";
import { Text } from "./Text";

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
  // While preparing nothing plays yet, so there is nothing to pause: the button stops it.
  const main =
    state === "preparing"
      ? { label: t("site:prayAlong.stop", { title }), run: () => getPlayer().stop() }
      : state === "paused"
        ? { label: t("site:prayAlong.resume", { title }), run: () => getPlayer().resume() }
        : active
          ? { label: t("site:prayAlong.pause", { title }), run: () => getPlayer().pause() }
          : {
              label: t("site:prayAlong.play", { title }),
              run: () => void getPlayer().start(target, title, rate),
            };

  return (
    <View style={{ gap: space.close }} testID={testID}>
      {heading ? <AnchorHeading id="pray-along" title={t("prayAlong.heading")} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.tight }}>
        <Button label={main.label} onPress={main.run} testID={`${testID}-main`} />
        {mine && (active || state === "paused") ? (
          <Button
            variant="secondary"
            label={t("site:prayAlong.stop", { title })}
            onPress={() => getPlayer().stop()}
            testID={`${testID}-stop`}
          />
        ) : null}
      </View>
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
      <Text variant="note" weight="medium" aria-hidden>
        {t("profile.speed")}
      </Text>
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
      <Text variant="note" weight="medium" aria-hidden>
        {t("site:profile.settings.audio.voice")}
      </Text>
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
    </View>
  );
}
