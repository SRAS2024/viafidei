"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { localIsoDate } from "@/components/ui/useLocalToday";
import { visibleText } from "@/lib/content-shared/plain-text";
import { useAttemptId } from "../member-change";
import { stillAt } from "../still-at";
import {
  JournalDraftNotice,
  JournalSaveAlert,
  forgetJournalDraft,
  keepJournalDraft,
  readJournalDraft,
  sendJournalEntry,
  useJournalFieldProblems,
  useJournalLeaveGuard,
  type JournalDraft,
  type JournalSaveFailure,
  type JournalSaveLabels,
} from "./journal-save";

type Format = "bold" | "italic" | "heading" | "quote" | "bullets" | "numbers";

const TOOLBAR: {
  /** Which of the page's words names the button, whose face is only a mark. */
  name: Format;
  mark: string;
  insertBefore: string;
  insertAfter: string;
}[] = [
  { name: "bold", mark: "B", insertBefore: "**", insertAfter: "**" },
  { name: "italic", mark: "I", insertBefore: "_", insertAfter: "_" },
  { name: "heading", mark: "H", insertBefore: "\n## ", insertAfter: "\n" },
  { name: "quote", mark: "“ ”", insertBefore: "\n> ", insertAfter: "\n" },
  { name: "bullets", mark: "• ", insertBefore: "\n- ", insertAfter: "" },
  { name: "numbers", mark: "1.", insertBefore: "\n1. ", insertAfter: "" },
];

function wrapSelection(textarea: HTMLTextAreaElement, insertBefore: string, insertAfter: string) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const value = textarea.value;
  const selected = value.slice(start, end);
  const next = value.slice(0, start) + insertBefore + selected + insertAfter + value.slice(end);
  textarea.value = next;
  const newPos = start + insertBefore.length + selected.length;
  textarea.setSelectionRange(newPos, newPos);
  textarea.focus();
}

export type JournalEditorLabels = {
  title: string;
  body: string;
  placeholder: string;
  /** The formatting marks' group, and each mark. */
  format: Record<Format | "group", string>;
  save: string;
  cancel: string;
  newEntry: string;
  saved: string;
} & JournalSaveLabels;

export function JournalEditor({
  draftKey,
  labels,
  laterNews = null,
  onSaved,
}: {
  /** Where this form's unsaved words are kept. Carries the account, so that nobody else
      who signs in with this tab open is handed them. */
  draftKey: string;
  labels: JournalEditorLabels;
  /** What the page has told the reader of since: "Entry saved." is old by then, and goes. */
  laterNews?: object | null;
  onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<JournalSaveFailure | null>(null);
  const problems = useJournalFieldProblems(labels);
  const [restored, setRestored] = useState<JournalDraft | null>(null);
  const router = useRouter();
  const attempt = useAttemptId();
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const refocusOpen = useRef(false);

  useJournalLeaveGuard(draftKey, labels.leaveWarning);

  useEffect(() => {
    if (laterNews) setSaved(false);
  }, [laterNews]);

  // Words left unsaved when the reader went elsewhere are waiting when they come back.
  useEffect(() => {
    const draft = readJournalDraft(draftKey);
    if (!draft) return;
    setRestored(draft);
    setOpen(true);
  }, [draftKey]);

  // Opening puts the reader in the first field, unless the draft's notice has taken focus
  // to say why the form is open; closing puts them back on the button that opened it.
  useEffect(() => {
    if (open) {
      if (!restored) titleRef.current?.focus();
    } else if (refocusOpen.current) {
      refocusOpen.current = false;
      openRef.current?.focus();
    }
  }, [open, restored]);

  const written = (): JournalDraft => ({
    title: titleRef.current?.value ?? "",
    body: bodyRef.current?.value ?? "",
  });

  // Once a field has been found too long, its message goes as soon as its reason does.
  function onFieldChange() {
    const now = written();
    keepJournalDraft(draftKey, now);
    problems.recheck(now.title, now.body);
  }

  function closeForm(here: boolean) {
    forgetJournalDraft(draftKey);
    setRestored(null);
    refocusOpen.current = here;
    setOpen(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Never a plain post: its failure would be a fresh page, and the words would be gone.
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    setSaved(false);
    const { title, body } = written();
    // Spaces alone would pass for words. Emptied, the field is one the browser asks to fill in.
    const empty = [titleRef, bodyRef].find(({ current }) => !visibleText(current?.value ?? ""));
    if (empty?.current) {
      empty.current.value = "";
      onFieldChange();
      empty.current.reportValidity();
      return;
    }
    const tooLong = problems.check(title, body);
    if (tooLong) {
      (tooLong === "title" ? titleRef : bodyRef).current?.focus();
      return;
    }
    setSaving(true);
    const { failure: failed } = await sendJournalEntry("/api/journal", "POST", {
      id: attempt.idFor(JSON.stringify([title, body])),
      title,
      body,
      date: localIsoDate(),
    });
    setSaving(false);
    if (failed) {
      setFailure(failed);
      return;
    }
    attempt.done();
    setSaved(true);
    onSaved?.();
    router.refresh();
    // Words written since Save was pressed are not in it. They stay, unsaved.
    if (titleRef.current?.value !== title || bodyRef.current?.value !== body) return;
    closeForm(stillAt(formRef.current));
  }

  return (
    <>
      {open ? (
        <form
          ref={formRef}
          method="post"
          action="/api/journal"
          className="vf-panel vf-form w-full"
          onSubmit={handleSubmit}
        >
          {restored ? <JournalDraftNotice text={labels.draftBack} /> : null}
          <div>
            <label className="vf-label" htmlFor="journalTitle">
              {labels.title}
            </label>
            <input
              ref={titleRef}
              id="journalTitle"
              name="title"
              required
              className="vf-input"
              defaultValue={restored?.title}
              onInput={onFieldChange}
              {...problems.title.aria}
            />
            {problems.title.problem}
          </div>
          <div>
            <label className="vf-label" htmlFor="journalBody">
              {labels.body}
            </label>
            {/* Lightweight formatting bar. Inserts simple Markdown syntax into the
                textarea so the journal stays plain text but renders richly in the PDF
                export. A plain group: each mark is its own stop for the Tab key. */}
            <div role="group" aria-label={labels.format.group} className="vf-format-bar">
              {TOOLBAR.map((a) => (
                <button
                  key={a.name}
                  type="button"
                  aria-label={labels.format[a.name]}
                  className="vf-btn vf-btn-sm vf-btn-ghost"
                  onClick={() => {
                    const ta = bodyRef.current;
                    if (!ta) return;
                    wrapSelection(ta, a.insertBefore, a.insertAfter);
                    onFieldChange();
                  }}
                >
                  {a.mark}
                </button>
              ))}
            </div>
            <textarea
              id="journalBody"
              name="body"
              rows={10}
              required
              ref={bodyRef}
              className="vf-input vf-input-prose"
              placeholder={labels.placeholder}
              defaultValue={restored?.body}
              onInput={onFieldChange}
              {...problems.body.aria}
            />
            {problems.body.problem}
          </div>
          <JournalSaveAlert failure={failure} labels={labels} />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="vf-btn vf-btn-primary"
              aria-disabled={saving}
              aria-busy={saving}
            >
              {labels.save}
            </button>
            <button
              type="button"
              className="vf-btn vf-btn-ghost"
              onClick={() => {
                closeForm(true);
                setFailure(null);
                problems.clear();
              }}
            >
              {labels.cancel}
            </button>
          </div>
        </form>
      ) : (
        <button
          ref={openRef}
          type="button"
          className="vf-btn vf-btn-primary"
          onClick={() => {
            setSaved(false);
            setOpen(true);
          }}
        >
          {labels.newEntry}
        </button>
      )}
      {/* Always in the page, so that the words appearing in it are announced. Last in
          the toolbar's row: an entry saved in the favorites view does not show in the
          list below, so a sighted reader needs telling too. */}
      <p role="status" className={saved ? "vf-notice order-last w-full" : "sr-only"}>
        {saved ? labels.saved : null}
      </p>
    </>
  );
}
