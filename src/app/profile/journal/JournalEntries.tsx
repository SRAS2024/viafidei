"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { fill } from "@/lib/i18n/fill";
import { DeleteButton } from "../DeleteButton";
import { LandingNotice, type Notice } from "../LandingNotice";
import { useDeleted, useLastRead } from "../useLastRead";
import { JournalEditButton } from "./JournalEditButton";
import { JournalEditor } from "./JournalEditor";
import { JournalFavoriteButton } from "./JournalFavoriteButton";
import { forgetJournalDraft, isJournalUnsaved } from "./journal-save";
import type { JournalLabels } from "./labels";

export type JournalEntryView = {
  id: string;
  title: string;
  body: string;
  /** When these words were saved: a change to them names it (writing.ts). */
  updatedAt: string;
  isFavorite: boolean;
  goalId: string | null;
  /** The calendar date it is listed by, and that date in the reader's words. */
  date: string;
  dateInWords: string;
};

/**
 * The entries as they were read again, and among them, where it was, one that is no longer
 * read but is being changed here: deleted in an app meanwhile, or moved to the next page by a
 * new one. Its form is the only place its words can be saved from.
 */
function withUnsaved(read: JournalEntryView[], shown: JournalEntryView[]): JournalEntryView[] {
  const next = [...read];
  shown.forEach((entry, i) => {
    if (next.some(({ id }) => id === entry.id) || !isJournalUnsaved(`entry:${entry.id}`)) return;
    const before = shown[i - 1]?.id;
    next.splice(next.findIndex(({ id }) => id === before) + 1, 0, entry);
  });
  return next;
}

/** Where an entry is written, and those there are, newest first. */
export function JournalEntries({
  draftKey,
  filters,
  read,
  labels,
}: {
  draftKey: string;
  /** The chips that choose which entries are shown. */
  filters: ReactNode;
  /** One page of the member's entries, or null when they could not be read. */
  read: JournalEntryView[] | null;
  labels: JournalLabels;
}) {
  const last = useLastRead(read);
  const { isDeleted, markDeleted } = useDeleted(last);
  const [shown, setShown] = useState({ read: last, entries: last });
  if (last && last !== shown.read) {
    setShown({ read: last, entries: withUnsaved(last, shown.entries ?? []) });
  }
  const [news, setNews] = useState<Notice | null>(null);
  const { refresh } = useRouter();
  const entries = shown.entries?.filter((entry) => !isDeleted(entry.id));

  /** What has just happened to an entry. The list is read again. */
  function tell(text: string, focus: boolean) {
    setNews({ text, focus });
    refresh();
  }

  /** An entry that is there no more. A change to it that was never saved goes with it. */
  function remove(id: string) {
    forgetJournalDraft(`entry:${id}`);
    markDeleted(id);
  }

  return (
    <>
      <div className="vf-toolbar">
        <JournalEditor
          draftKey={draftKey}
          labels={labels}
          laterNews={news}
          onSaved={() => setNews(null)}
        />
        {filters}
      </div>
      <LandingNotice notice={news} />
      {!entries ? (
        <p role="alert" className="vf-notice vf-notice-error">
          {labels.change.loadFailed}
        </p>
      ) : entries.length === 0 ? (
        <p className="vf-section-lede text-center">{labels.empty}</p>
      ) : (
        <div className="vf-panel-list">
          {entries.map((e) => (
            <article key={e.id} className="vf-panel">
              <h2 className="vf-entry-title">{e.title}</h2>
              <p className="vf-entry-meta">
                <time dateTime={e.date}>{e.dateInWords}</time>
              </p>
              <p className="vf-panel-text whitespace-pre-wrap">{e.body}</p>
              <div className="vf-panel-actions">
                {/* First in the row: while open it takes a whole line above the
                    other actions. */}
                <JournalEditButton
                  entry={e}
                  labels={labels}
                  onNews={(text, { here, gone }) => {
                    if (gone) remove(e.id);
                    tell(text, here);
                  }}
                />
                <JournalFavoriteButton
                  entryId={e.id}
                  entryTitle={e.title}
                  isFavorite={e.isFavorite}
                  favoriteLabel={labels.favorite}
                  locale={labels.locale}
                  failedLabel={labels.favoriteFailed}
                  loggedOut={labels.change}
                />
                <a
                  href={`/api/journal/${e.id}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vf-btn vf-btn-sm vf-btn-ghost"
                  aria-label={fill(labels.pdf, { title: e.title })}
                >
                  PDF
                </a>
                <DeleteButton
                  url={`/api/journal/${e.id}/delete`}
                  method="POST"
                  name={e.title}
                  labels={labels}
                  next="/profile/journal"
                  onDeleted={(here) => {
                    remove(e.id);
                    tell(fill(labels.deleted, { name: e.title }), here);
                  }}
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
