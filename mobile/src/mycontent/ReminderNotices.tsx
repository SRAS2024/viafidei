import { useEffect, useState } from "react";
import { AppState, Linking, View } from "react-native";

import { announce } from "@/a11y";
import { Button, Notice } from "@/components";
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

function NotificationNotices({ anyOn }: { anyOn: boolean }) {
  const t = useT();
  const [denied, setDenied] = useState(false);
  const [inexact, setInexact] = useState(false);
  useEffect(() => {
    if (!anyOn) return;
    let live = true;
    const check = () => {
      void permissionGranted().then((ok) => live && setDenied(!ok));
      void exactAlarmsAllowed().then((ok) => live && setInexact(!ok));
    };
    check();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") check();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [anyOn]);
  // With no reminder on there is nothing to warn about (the last answer is kept for later).
  if (!anyOn) return null;
  if (denied) {
    return (
      <View style={{ paddingBottom: space.close }}>
        <Notice
          tone="error"
          text={t("reminders.denied")}
          testID="praying-denied"
          action={
            <Button
              variant="secondary"
              label={t("parish.openSettings")}
              onPress={() => void Linking.openSettings()}
            />
          }
        />
      </View>
    );
  }
  if (!inexact) return null;
  return (
    <View style={{ paddingBottom: space.close }}>
      <Notice
        text={t("reminders.exact.note")}
        testID="praying-inexact"
        action={
          <Button
            variant="secondary"
            label={t("reminders.exact.allow")}
            onPress={async () => {
              const ok = await askExactAlarms();
              setInexact(!ok);
              if (ok) announce(t("reminders.exact.on"));
            }}
          />
        }
      />
    </View>
  );
}
