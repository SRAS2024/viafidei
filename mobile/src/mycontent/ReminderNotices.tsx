import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";

import { announce, useInFront } from "@/a11y";
import { Button, Notice, useScreenFocus } from "@/components";
import { useT } from "@/i18n";
import { askExactAlarms, exactAlarmsAllowed, permissionGranted } from "@/reminders/scheduler";
import { useNotKept } from "@/store/phone";
import { useReminders } from "@/store/reminders";
import { space } from "@/theme/tokens";

/**
 * Over the prayers: the phone cannot keep a change to them (they are kept nowhere else). Then,
 * when reminders are on (as on Reminders since 1.0): notifications are not allowed (with Open
 * Settings), or, on Android, "Alarms & reminders" is off so they may come some minutes late (with
 * Allow exact times). Looked at again on each return to the app.
 */
export function ReminderNotices({ anyOn }: { anyOn: boolean }) {
  const t = useT();
  const notKept = useNotKept(useReminders);
  return (
    <>
      {notKept ? (
        <View style={{ paddingBottom: space.close }}>
          <Notice live tone="error" text={t("reminders.notKept")} testID="praying-not-kept" />
        </View>
      ) : null}
      <NotificationNotices anyOn={anyOn} />
    </>
  );
}

/** What keeps the reminders from coming, or from coming on time. */
type Missing = "denied" | "inexact";

async function whatIsMissing(): Promise<Missing | null> {
  const [allowed, exact] = await Promise.all([permissionGranted(), exactAlarmsAllowed()]);
  return !allowed ? "denied" : exact ? null : "inexact";
}

function NotificationNotices({ anyOn }: { anyOn: boolean }) {
  const t = useT();
  const screen = useScreenFocus();
  const inFront = useInFront();
  const [missing, setMissing] = useState<Missing | null>(null);
  // Of what is drawn now: null while no reminder is on, there is nothing to warn about then.
  const shown = useRef<Missing | null>(null);
  /** Allowed meanwhile, the notice goes with its button: the page is named, and it is said. */
  const draw = useCallback(
    (now: Missing | null) => {
      const was = shown.current;
      shown.current = now;
      setMissing(now);
      if (!was || now === was || now === "denied" || !inFront()) return;
      screen?.focusHeading(250);
      announce(t(was === "denied" ? "reminders.allowedNow" : "reminders.exact.on"));
    },
    [t, screen, inFront],
  );
  useEffect(() => {
    if (!anyOn) return undefined;
    let on = true;
    const look = () => {
      void whatIsMissing().then((now) => {
        if (on) draw(now);
      });
    };
    look();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") look();
    });
    return () => {
      on = false;
      shown.current = null;
      setMissing(null);
      sub.remove();
    };
  }, [anyOn, draw]);
  if (!anyOn || !missing) return null;
  const denied = missing === "denied";
  return (
    <View style={{ paddingBottom: space.close }}>
      <Notice
        tone={denied ? "error" : "info"}
        text={t(denied ? "reminders.denied" : "reminders.exact.note")}
        testID={denied ? "praying-denied" : "praying-inexact"}
        action={
          <Button
            variant="secondary"
            label={t(denied ? "parish.openSettings" : "reminders.exact.allow")}
            testID="praying-allow"
            onPress={() => {
              if (denied) void Linking.openSettings().catch(() => undefined);
              else void askExactAlarms().then(whatIsMissing).then(draw);
            }}
          />
        }
      />
    </View>
  );
}
