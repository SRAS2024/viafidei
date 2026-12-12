import { useRef, useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { signOutEverywhere } from "@/account";
import { everywhereErrorText } from "@/account/messages";
import { ApiError } from "@/api/errors";
import { askFirst, Notice } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { onlineNow } from "@/parish/online";
import { usePageNow } from "@/routes/usePageNow";
import { saidElsewhere } from "@/sync/account";
import { space } from "@/theme/tokens";
import { GroupRow } from "./Group";

/**
 * The question has just closed, and the screen reader is on its way back to the row: what is
 * said before it has arrived is cut off (announceAfterClosing waits as long).
 */
const BACK_ON_THE_ROW_MS = 750;

/**
 * "Log out of every device" in Your details (1.4, design D3; the website's settings have the
 * same): it asks first, then the server ends every login of the account, in the apps and the
 * browsers, this one with them, and the landing takes over and says so (src/onboarding/
 * farewell.ts). Until it has, the row stays busy.
 *
 * What stopped it is written under the row and said once: no internet (nothing was sent, so
 * nothing changed), no answer (it may have worked all the same: trying again is right), or the
 * server's refusal. This phone stays logged in.
 */
export function LogOutEverywhere() {
  const t = useT();
  const pageNow = usePageNow();
  // Asked of the server once at a time.
  const sending = useRef(false);
  const tries = useRef(0);
  const [busy, setBusy] = useState(false);
  // What stopped the last try: its own notice each time, so the same reason is said again.
  const [problem, setProblem] = useState<{ text: string; of: number } | null>(null);

  const run = async () => {
    if (sending.current) return;
    sending.current = true;
    tries.current += 1;
    setProblem(null);
    setBusy(true);
    let answered = false;
    const backOnTheRow = new Promise<void>((done) => setTimeout(done, BACK_ON_THE_ROW_MS));
    void backOnTheRow.then(() => {
      if (!answered) announce(t("account.everywhere.busy"));
    });
    try {
      if (!(await onlineNow())) throw new ApiError("offline", 0, { notSent: true });
      const done = await signOutEverywhere();
      answered = true;
      if (done) haptics.success();
      else haptics.error();
    } catch (e) {
      answered = true;
      await backOnTheRow;
      sending.current = false;
      setBusy(false);
      if (saidElsewhere(e)) return;
      const text = everywhereErrorText(t, e);
      haptics.error();
      // Said once the page in front has been named.
      if (pageNow() === "gone") announceAfterClosing(text);
      else setProblem({ text, of: tries.current });
    }
  };

  return (
    <View>
      <GroupRow
        testID="log-out-everywhere-row"
        title={t("account.logOutEverywhere")}
        role="button"
        busy={busy}
        onPress={() =>
          askFirst(t, {
            title: t("account.everywhere.confirmTitle"),
            body: t("account.everywhere.confirmBody"),
            yes: t("account.logOutEverywhere"),
            onYes: () => void run(),
          })
        }
      />
      {problem ? (
        <View key={problem.of} style={{ paddingTop: space.hair, paddingBottom: space.close }}>
          <Notice
            live="anywhere"
            tone="error"
            text={problem.text}
            testID="log-out-everywhere-error"
          />
        </View>
      ) : null}
    </View>
  );
}
