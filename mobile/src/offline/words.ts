import type { Translate } from "@/i18n";

/**
 * Round 4: what is said of a question that got no answer, where asking again is what helps. With
 * the phone offline (src/offline/network.ts offlineNow): "You're offline. Connect to the internet
 * and try again."; online, that Via Fidei is not answering. Never the offline words while it is
 * online.
 */
export function noAnswerWords(t: Translate, offline: boolean): string {
  return t(offline ? "account.offline" : "noAnswer.tryAgain");
}
