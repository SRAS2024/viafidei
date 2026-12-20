/**
 * Round 7, lane offline (1.5; Android final, website silent): a page opened for the first time,
 * with the phone online and Via Fidei silent, showed only "Loading" for 45 to 75 s before "Via
 * Fidei isn't answering right now…": the client waits and asks again in its own time, and those
 * waits stay as they are (never under 30 s). After SLOW_ANSWER_MS of that, this notice says once
 * that Via Fidei is slow to answer and that the app is still trying.
 *
 * - It is a Notice under the page's "Loading": drawn, and read where it stands by swiping.
 * - It is said once, politely, behind what is being said and after the page's name (useAnnounced).
 *   Never over a prayer: while Pray along prays it is drawn and taken as said, not said.
 * - Never about the network: the phone is online. Offline, it is not drawn; the app's line tells
 *   that (its words for this page come when the page knows what it has). Taken as said then too,
 *   so coming back online draws it again without saying it a second time.
 * - It goes with the page's "Loading": mount it only while the page waits for its first answer.
 */
import { useEffect, useState } from "react";
import { View } from "react-native";

import { usePlayer } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { Notice } from "@/components/Notice";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";
import { useOfflineNow } from "./network";

/** How long a page waits for its first answer before it says that Via Fidei is slow. */
export const SLOW_ANSWER_MS = 15_000;

export function SlowAnswer() {
  const t = useT();
  const offline = useOfflineNow();
  const praying = usePlayer((s) => isActiveState(s.state));
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), SLOW_ANSWER_MS);
    return () => clearTimeout(id);
  }, []);
  if (!late) return null;
  return (
    <View style={offline ? null : { paddingHorizontal: space.gutter, paddingBottom: space.close }}>
      <Notice
        live
        testID="slow-answer"
        text={t("noAnswer.slow")}
        quiet={praying}
        hidden={offline}
      />
    </View>
  );
}
