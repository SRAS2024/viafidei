import { useRef, useState, type ReactNode, type RefObject } from "react";
import { ActionSheetIOS, Alert, findNodeHandle, Platform, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { Button } from "@/components/Button";
import { Sheet } from "@/components/Sheet";
import { useT, type MessageKey, type Translate } from "@/i18n";
import { space } from "@/theme/tokens";
import { deleteJournal } from "./actions";
import { failureMessage } from "./failure";

/**
 * Delete's question: "Delete “Title”?" with Cancel and Delete (red). Deleting asks the server;
 * a failure says why and leaves the journal where it was. `done` runs once it is gone.
 */
export function confirmDelete(
  t: Translate,
  entry: { id: string; title: string },
  done: () => void,
): void {
  Alert.alert(t("journals.deleteTitle", { title: entry.title }), t("journals.deleteBody"), [
    { text: t("site:common.cancel"), style: "cancel" },
    {
      text: t("site:common.delete"),
      style: "destructive",
      onPress: () => {
        void deleteJournal(entry.id).then((result) => {
          if (result.ok) {
            done();
            announceAfterClosing(t("journals.deleted"));
            return;
          }
          const m = failureMessage(result.failure);
          Alert.alert(t(m.key as MessageKey, m.vars));
        });
      },
    },
  ]);
}

/**
 * The More (⋯) menu of a journal (1.3, J1): Edit, and Delete in red, with Cancel. On iOS the
 * system's action sheet (Delete is its destructive row); elsewhere the app's own sheet.
 * Delete goes on to its question. `anchor` goes on the ⋯ button: an iPad draws the system's
 * menu as a popover, which points at it (without it the menu floated in the middle of the
 * screen, away from the button), as the profile photo's menu does.
 */
export function useJournalMenu(actions: { onEdit: () => void; onDelete: () => void }): {
  open: () => void;
  sheet: ReactNode;
  anchor: RefObject<ViewRef | null>;
} {
  const t = useT();
  const [visible, setVisible] = useState(false);
  const anchor = useRef<ViewRef>(null);
  const open = () => {
    if (Platform.OS === "ios") {
      const options = [t("site:common.edit"), t("site:common.delete"), t("site:common.cancel")];
      const tag = anchor.current ? findNodeHandle(anchor.current) : null;
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex: 2,
          destructiveButtonIndex: 1,
          ...(tag ? { anchor: tag } : {}),
        },
        (index) => {
          if (index === 0) actions.onEdit();
          else if (index === 1) actions.onDelete();
        },
      );
      return;
    }
    setVisible(true);
  };
  const choose = (run: () => void) => () => {
    setVisible(false);
    // After the sheet has closed, so what it opens is not hidden behind it.
    setTimeout(run, 250);
  };
  const sheet =
    Platform.OS === "ios" ? null : (
      <Sheet
        visible={visible}
        title={t("journals.more")}
        onClose={() => setVisible(false)}
        testID="journal-menu"
      >
        <View
          style={{ paddingHorizontal: space.gutter, paddingBottom: space.gutter, gap: space.close }}
        >
          <Button
            variant="secondary"
            block
            label={t("site:common.edit")}
            onPress={choose(actions.onEdit)}
            testID="journal-menu-edit"
          />
          <Button
            variant="danger"
            block
            label={t("site:common.delete")}
            onPress={choose(actions.onDelete)}
            testID="journal-menu-delete"
          />
          <Button
            variant="quiet"
            block
            label={t("site:common.cancel")}
            onPress={() => setVisible(false)}
            testID="journal-menu-cancel"
          />
        </View>
      </Sheet>
    );
  return { open, sheet, anchor };
}
