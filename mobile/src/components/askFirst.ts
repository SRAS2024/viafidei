import { Alert } from "react-native";

import { haptics } from "@/feedback/haptics";
import type { Translate } from "@/i18n";

/** A press this soon after the question opened is the same press twice: it is asked once. */
const SAME_PRESS_MS = 1000;
let askedAt = Number.NEGATIVE_INFINITY;

export type Question = {
  title: string;
  body?: string;
  /** The word on the button that says yes. */
  yes: string;
  onYes: () => void;
  /** Nothing is lost by saying yes: it is not drawn in red, and the phone does not warn. */
  plain?: boolean;
};

/**
 * "Are you sure?", asked in one way everywhere (Delete, Remove, Erase, Mark complete, Log out
 * of every device): the system's own alert, which the screen reader reads as one and returns
 * from to the control that was pressed. Cancel comes first, then what would be done, in red and
 * with a warning haptic as it opens. Android's Back, or a tap beside it, is Cancel.
 */
export function askFirst(t: Translate, question: Question, now = Date.now()): void {
  const since = now - askedAt;
  if (since >= 0 && since < SAME_PRESS_MS) return;
  askedAt = now;
  const answered = () => {
    askedAt = Number.NEGATIVE_INFINITY;
  };
  if (!question.plain) haptics.warning();
  Alert.alert(
    question.title,
    question.body,
    [
      { text: t("site:common.cancel"), style: "cancel", onPress: answered },
      {
        text: question.yes,
        ...(question.plain ? null : { style: "destructive" }),
        onPress: () => {
          answered();
          question.onYes();
        },
      },
    ],
    { cancelable: true, onDismiss: answered },
  );
}
