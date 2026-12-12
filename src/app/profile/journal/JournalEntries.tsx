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
import { forgetJournalDraft } from "./journal-save";
import type { JournalLabels } from "./labels";

export type JournalEntryView = {
  id: string;
  title: string;
  body: string;
  isFavorite: boolean;
  /** The calendar date it is listed by, and that date in the reader's words. */
  date: string;
  dateInWords: string;
};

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
  const [deleted, setDeleted] = useState<Notice | null>(null);
  const { refresh } = useRouter();
  const entries = last?.filter((entry) => !isDeleted(entry.id));

  return (
    <>
      <div className="vf-toolbar">
        <JournalEditor
          draftKey={draftKey}
          labels={labels}
          laterNews={deleted}
          onSaved={() => setDeleted(null)}
        />
        {filters}
      </div>
      <LandingNotice notice={deleted} />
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
                  entryId={e.id}
                  initialTitle={e.title}
                  initialBody={e.body}
                  labels={labels}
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
                    // A change to it that was never saved has nowhere to go any more.
                    forgetJournalDraft(`entry:${e.id}`);
                    markDeleted(e.id);
                    setDeleted({ text: fill(labels.deleted, { name: e.title }), focus: here });
                    refresh();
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
