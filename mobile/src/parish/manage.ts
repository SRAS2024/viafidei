import { Alert } from "react-native";
import { create } from "zustand";

import { announceAfterClosing } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import type { Translate } from "@/i18n";
import { useSettings, type MyParish } from "@/store/settings";

/**
 * Changing My parish (1.2, owner): the website view's back arrow asks first, then the
 * management page (app/(tabs)/(parish)/parish-manage.tsx) offers Choose another parish and
 * Remove as my parish. "Choose another" keeps the parish until another is chosen: the tab's
 * first page shows the chooser (with Keep my parish) while `from` is the parish's id.
 */
export const useParishChange = create<{
  from: string | null;
  begin: (parishId: string) => void;
  end: () => void;
}>((set) => ({
  from: null,
  begin: (from) => set({ from }),
  end: () => set({ from: null }),
}));

/** The route of the management page (one page in the My Parish tab's own stack). */
export const MANAGE_PATH = "/parish-manage";

/**
 * The owner's question, word for word, with Cancel and Confirm: nothing changes until
 * Confirm, and Cancel (or a tap outside it on Android) leaves the website as it was.
 */
export function askChangeOrRemove(t: Translate, onConfirm: () => void): void {
  haptics.selection();
  Alert.alert(
    t("myParish.ask"),
    undefined,
    [
      { text: t("site:common.cancel"), style: "cancel" },
      { text: t("site:common.confirm"), onPress: onConfirm },
    ],
    { cancelable: true },
  );
}

/** Remove as my parish: the tab goes back to choosing, and the screen reader is told. */
export function removeMyParish(t: Translate, parish: Pick<MyParish, "title">): void {
  useParishChange.getState().end();
  useSettings.getState().setMyParish(null);
  haptics.success();
  announceAfterClosing(t("myParish.removed", { name: parish.title }));
}
