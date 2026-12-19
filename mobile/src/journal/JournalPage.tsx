import { useCallback, useState } from "react";
import { View } from "react-native";

import { announceAfterClosing } from "@/a11y";
import { useWhileSignedIn } from "@/account/useMember";
import { FailureNotice } from "@/components/FailureNotice";
import { NotHere, useLoading } from "@/components/LoadProblem";
import { useOnePress } from "@/components/onePress";
import { Screen, useScreenHandle } from "@/components/Screen";
import { haptics } from "@/feedback/haptics";
import { useLocale, useT } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { findJournal, idNow, useJournals } from "@/store/journals";
import { space } from "@/theme/tokens";
import { deleteJournal, loadJournal, type JournalFailure } from "./actions";
import { JournalBody } from "./JournalBody";
import { JournalWaits } from "./JournalWaits";
import { confirmDelete, useJournalMenu } from "./menu";
import type { JournalHere } from "./model";
import type { JournalPlace } from "./paths";
import { deleteFailure } from "./words";

/**
 * One journal to read (1.3, J1): its title, its date faded under it, and its words with their
 * marks drawn (headings, quotations, lists, bold, italic). "⋯" at the top right offers Edit
 * and, in red, Delete (which asks first). Read from the phone's copy, refreshed from the server.
 * While what was written here is not in the account, the page says so over the words
 * (JournalWaits).
 */
export function JournalPage({ id: opened, place }: { id: string; place: JournalPlace }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const page = useScreenHandle();
  const id = useJournals((s) => idNow(s, opened));
  const here = useWhileSignedIn(useJournals((s) => findJournal(s, id)));
  // A journal that is being deleted stays drawn as it was until the page has closed.
  const [leaving, setLeaving] = useState<JournalHere | null>(null);
  const entry = leaving ?? here;
  const ask = useCallback(() => loadJournal(opened), [opened]);
  const { problem, gone, load, shown } = useLoading(ask, entry !== null);
  /** Why it was not deleted, when it was asked for last. */
  const [failure, setFailure] = useState<JournalFailure | null>(null);
  const newPress = useOnePress();
  // Its words follow the network, drawn (round 4, round 2: src/waiting/words.ts asNetworkIs).
  const offline = useOfflineNow();

  /** Deleting asks the server; a failure says why, and the journal stays where it was. */
  const remove = async () => {
    setLeaving(entry);
    const result = await deleteJournal(id);
    // Not done, or another page is in front by now: this one stays.
    if (!result.ok || !shown.current) setLeaving(null);
    if (!result.ok) {
      if (result.failure === "signed_out") return;
      setFailure(result.failure);
      haptics.error();
      announceAfterClosing(t(deleteFailure(result.failure)));
      return;
    }
    haptics.success();
    if (shown.current) {
      if (nav.canGoBack()) nav.back();
      else nav.replace(place.home);
    }
    announceAfterClosing(t("journals.deleted"));
  };
  const menu = useJournalMenu({
    onEdit: () => nav.push(`${place.base}/${id}/edit`),
    onDelete: () => {
      if (entry) confirmDelete(t, entry.title, () => void remove());
    },
  });

  if (!entry) {
    return (
      <Screen
        header="stack"
        title={t("site:profile.section.journals")}
        titlePending={!gone}
        align="start"
        testID="screen-journal"
      >
        <NotHere
          testID="journal-gone"
          gone={gone ? t("journals.gone") : null}
          problem={problem}
          load={load}
        />
      </Screen>
    );
  }

  return (
    <>
      <Screen
        header="stack"
        title={entry.title}
        lede={formatDate(entry.date, locale)}
        ledeTestID="journal-date"
        align="start"
        reading
        testID="screen-journal"
        handle={page}
        headerAction={{
          icon: "more",
          label: t("journals.more"),
          hint: t("journals.more.hint"),
          testID: "journal-more",
          ref: menu.anchor,
          onPress: menu.open,
          busy: leaving !== null,
        }}
      >
        <View
          style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.gutter }}
        >
          {failure ? (
            <FailureNotice
              testID="journal-delete"
              failure={failure}
              text={t(deleteFailure(failure, offline))}
              busy={leaving !== null}
              again={() => {
                if (newPress()) void remove();
              }}
            />
          ) : null}
          <JournalWaits entry={entry} place={place} page={page} shown={shown} />
          <JournalBody body={entry.body} testID="journal-body-read" />
        </View>
      </Screen>
      {menu.sheet}
    </>
  );
}
