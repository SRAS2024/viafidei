import {
  Alert,
  Platform,
  TurboModuleRegistry,
  type AlertButton,
  type TurboModule,
} from "react-native";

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

/** React Native's own Android dialogs, which Alert.alert asks there (NativeDialogManagerAndroid). */
export interface AndroidDialogs extends TurboModule {
  getConstants: () => {
    buttonClicked: string;
    dismissed: string;
    buttonPositive: number;
    buttonNegative: number;
    buttonNeutral: number;
  };
  showAlert: (
    config: {
      title?: string;
      message?: string;
      buttonPositive?: string;
      buttonNegative?: string;
      cancelable?: boolean;
    },
    onError: (error: string) => void,
    onAction: (action: string, buttonKey?: number) => void,
  ) => void;
}

/**
 * Android, a question with nothing more to say than itself (r4 sac, Pixel F3): Alert.alert gives
 * Android's dialog a message whatever it is given, an empty one when there is none, and the dialog
 * drew an empty band under the question. So it is asked the way Alert.alert asks, without the
 * message: the question is the dialog's title (a heading for TalkBack, as before), then Cancel and
 * the yes. TalkBack says the question, then Cancel, as it did. False: the dialogs are not there.
 */
function askWithoutMessage(
  title: string,
  [cancel, yes]: readonly [AlertButton, AlertButton],
  onDismiss: () => void,
): boolean {
  const dialogs = TurboModuleRegistry.get<AndroidDialogs>("DialogManagerAndroid");
  if (!dialogs) return false;
  const { buttonClicked, dismissed, buttonNegative, buttonPositive } = dialogs.getConstants();
  dialogs.showAlert(
    { title, buttonNegative: cancel.text, buttonPositive: yes.text, cancelable: true },
    (error) => console.warn(error),
    (action, key) => {
      if (action === buttonClicked && key === buttonNegative) cancel.onPress?.();
      else if (action === buttonClicked && key === buttonPositive) yes.onPress?.();
      else if (action === dismissed) onDismiss();
    },
  );
  return true;
}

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
  const buttons: [AlertButton, AlertButton] = [
    { text: t("site:common.cancel"), style: "cancel", onPress: answered },
    {
      text: question.yes,
      ...(question.plain ? null : { style: "destructive" }),
      onPress: () => {
        answered();
        question.onYes();
      },
    },
  ];
  if (Platform.OS === "android" && !question.body) {
    if (askWithoutMessage(question.title, buttons, answered)) return;
  }
  Alert.alert(question.title, question.body, buttons, { cancelable: true, onDismiss: answered });
}
