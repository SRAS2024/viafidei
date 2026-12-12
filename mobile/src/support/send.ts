import { Platform } from "react-native";

import { locale } from "@/account";
import { supportArrived } from "@/account/shelf";
import { getApiClient } from "@/api";
import { newId } from "@/api/ids";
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
 */
export async function sendSupport(me: string | null, words: SupportWords): Promise<SupportOutcome> {
  const sent = Object.fromEntries(
    SUPPORT_FIELDS.map((field) => [field, storableSupportText(words[field])]),
  ) as SupportWords;
  const clientId = stillHere(me) ? useSupport.getState().send(me, sent) : newId();
  try {
    const { status, json } = await getApiClient().submit("/support", {
      ...sent,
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
    return { kind: "error", key: "site:support.error.offline" };
  }
}
