import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/Button";
import { EmptyState } from "@/components/Layout";
import { Notice } from "@/components/Notice";
import { Screen } from "@/components/Screen";
import { useLocale, useT } from "@/i18n";
import { loadJournal } from "@/journal/actions";
import { failureMessage } from "@/journal/failure";
import { JournalBody } from "@/journal/JournalBody";
import { confirmDelete, useJournalMenu } from "@/journal/menu";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { useJournals } from "@/store/journals";
import { space } from "@/theme/tokens";

/**
 * One journal to read (1.3, J1): its title, its date faded under it, and its words with their
 * marks drawn (headings, quotations, lists, bold, italic). "⋯" at the top right offers Edit
 * and, in red, Delete (which asks first). Read from the phone's copy, refreshed from the server.
 */
export default function JournalPage() {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const entry = useJournals((s) => s.entries.find((e) => e.id === id) ?? null);
  const [state, setState] = useState<"loading" | "gone" | "offline" | "server" | "ready">(
    "loading",
  );

  useEffect(() => {
    let live = true;
    void loadJournal(id).then((r) => {
      if (!live) return;
      if (r.ok) setState("ready");
      else if (r.failure === "missing") setState("gone");
      else setState(r.failure === "offline" ? "offline" : "server");
    });
    return () => {
      live = false;
    };
  }, [id]);

  const menu = useJournalMenu({
    onEdit: () => nav.push(`/saved/journals/${id}/edit`),
    onDelete: () => {
      if (!entry) return;
      confirmDelete(t, entry, () => {
        if (nav.canGoBack()) nav.back();
        else nav.replace("/saved/journals");
      });
    },
  });

  if (!entry) {
    return (
      <Screen
        header="stack"
        title={t("site:profile.section.journals")}
        align="start"
        testID="screen-journal"
      >
        {/* Read, then gone from the phone (deleted here as the page leaves, or found deleted
            on the website by a save): it is no longer here; no failure is said. */}
        {state === "gone" || state === "ready" || !id ? (
          <EmptyState testID="journal-gone" text={t("journals.gone")} />
        ) : state === "loading" ? null : (
          <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
            <Notice
              tone={state === "offline" ? "offline" : "error"}
              live
              text={t(state === "offline" ? "offline.nothingSaved" : failureMessage("server").key)}
            />
            <Button
              variant="secondary"
              label={t("error.retry")}
              onPress={() => {
                setState("loading");
                void loadJournal(id).then((r) =>
                  setState(
                    r.ok
                      ? "ready"
                      : r.failure === "missing"
                        ? "gone"
                        : r.failure === "offline"
                          ? "offline"
                          : "server",
                  ),
                );
              }}
            />
          </View>
        )}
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
        headerAction={{
          icon: "more",
          label: t("journals.more"),
          hint: t("journals.more.hint"),
          testID: "journal-more",
          ref: menu.anchor,
          onPress: menu.open,
        }}
      >
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}>
          <JournalBody body={entry.body} testID="journal-body-read" />
        </View>
      </Screen>
      {menu.sheet}
    </>
  );
}
