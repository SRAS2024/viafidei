import { Platform } from "react-native";

import { locale } from "@/account";
import { supportArrived } from "@/account/shelf";
import { getApiClient } from "@/api";
import { newId } from "@/api/ids";
import { offlineNow } from "@/offline/network";
import { messageWith, supportLinesFor } from "@/parish/web/memory";
import { useAccount } from "@/store/account";
import { useSupport } from "@/store/support";
import {
  SUPPORT_FIELDS,
  storableSupportText,
  supportOutcome,
  type SupportOutcome,
  type SupportWords,
} from "./model";

/**
 * Whoever opened the page (`me`; null: somebody who is not logged in) is still the one here.
 * After that nothing of theirs is kept.
 */
export const stillHere = (me: string | null): boolean =>
  (useAccount.getState().user?.id ?? null) === me;

/** Keeps what is typed on this phone, for the one who opened the page only. */
export function keepSupportWords(me: string | null, change: Partial<SupportWords>): void {
  if (stillHere(me)) useSupport.getState().write(me, change);
}

/**
 * Sends the request in the app's own way, with its time limit; an answer that never came is an
 * outcome like the others. What was written goes from this phone only once the website has it.
 * `parishTimes` (1.5): the times My Parish's website could not be shown go under the message
 * (src/parish/web/memory.ts), the same ones each time the same request is sent; what is kept of
 * the request on the phone is the member's own words only. Only a member's request carries them
 * (1.5 review, PARISH-3): never one sent by somebody who is not signed in.
 */
export async function sendSupport(
  me: string | null,
  words: SupportWords,
  { parishTimes = false }: { parishTimes?: boolean } = {},
): Promise<SupportOutcome> {
  const sent = Object.fromEntries(
    SUPPORT_FIELDS.map((field) => [field, storableSupportText(words[field])]),
  ) as SupportWords;
  const clientId = stillHere(me) ? useSupport.getState().send(me, sent) : newId();
  const message =
    parishTimes && me !== null
      ? messageWith(sent.message, supportLinesFor(clientId))
      : sent.message;
  try {
    const { status, json } = await getApiClient().submit("/support", {
      ...sent,
      message,
      locale: locale(),
      channel: Platform.OS === "android" ? "android" : "ios",
      clientId,
    });
    const outcome = supportOutcome(status, json);
    if (outcome.kind !== "error") {
      useSupport.getState().arrived(clientId);
      if (me) void supportArrived(me, clientId);
    }
    return outcome;
  } catch {
    // No answer came: "check your internet connection" only while the phone is offline (round 4,
    // round 2: src/offline/network.ts); online, Via Fidei is not answering.
    return {
      kind: "error",
      key: offlineNow() ? "site:support.error.offline" : "noAnswer.support",
    };
  }
}
