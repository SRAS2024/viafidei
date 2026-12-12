"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { visibleText } from "@/lib/content-shared/plain-text";
import { colon } from "@/lib/i18n/typography";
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
  type JournalSaveFailure,
  type JournalSaveLabels,
} from "./journal-save";

type Props = {
  entryId: string;
  initialTitle: string;
  initialBody: string;
  labels: {
    edit: string;
    title: string;
    body: string;
    save: string;
    cancel: string;
    saved: string;
    /** The page's language. */
    locale: string;
  } & JournalSaveLabels;
};

export function JournalEditButton({ entryId, initialTitle, initialBody, labels }: Props) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const latest = useRef({ title, body });
  latest.current = { title, body };
  const [saving, setSaving] = useState(false);
  // Said where focus does not go back to the button, which tells it otherwise.
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<JournalSaveFailure | null>(null);
  const problems = useJournalFieldProblems(labels);
  const [restored, setRestored] = useState(false);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const refocusEdit = useRef(false);
  const draftKey = `entry:${entryId}`;

  useJournalLeaveGuard(draftKey, labels.leaveWarning);

  // A change left unsaved when the reader went elsewhere is waiting when they come back.
  useEffect(() => {
    const draft = readJournalDraft(draftKey);
    if (!draft) return;
    setTitle(draft.title);
    setBody(draft.body);
    setRestored(true);
    setOpen(true);
  }, [draftKey]);

  useEffect(() => {
    if (open) {
      // The draft's notice has taken focus, to say why the form is open.
      if (!restored) titleRef.current?.focus();
    } else if (refocusEdit.current) {
      refocusEdit.current = false;
      editRef.current?.focus();
    }
  }, [open, restored]);

  // Only a change is unsaved: the entry itself is already safe.
  function keepDraft(nextTitle: string, nextBody: string) {
    if (nextTitle === initialTitle && nextBody === initialBody) forgetJournalDraft(draftKey);
    else keepJournalDraft(draftKey, { title: nextTitle, body: nextBody });
  }

  function closeForm(here: boolean) {
    forgetJournalDraft(draftKey);
    setRestored(false);
    refocusEdit.current = here;
    setOpen(false);
  }

  // Once a field has been found too long, its message goes as soon as its reason does.
  const { recheck } = problems;
  useEffect(() => recheck(title, body), [title, body, recheck]);

  async function handleSave() {
    if (saving) return;
    setFailure(null);
    setSaved(false);
    const tooLong = problems.check(title, body);
    if (tooLong) {
      (tooLong === "title" ? titleRef : bodyRef).current?.focus();
      return;
    }
    setSaving(true);
    const { failure: failed } = await sendJournalEntry(`/api/journal/${entryId}`, "PATCH", {
      title,
      body,
    });
    setSaving(false);
    if (failed) {
      setFailure(failed);
      return;
    }
    router.refresh();
    // Words written since Save was pressed are not in it. They stay, unsaved.
    const done = latest.current.title === title && latest.current.body === body;
    const here = done && stillAt(formRef.current);
    if (!here) setSaved(true);
    if (done) closeForm(here);
  }

  // On the page before there is anything to say, so its text is announced.
  const status = (
    <p role="status" className="sr-only">
      {saved ? labels.saved : null}
    </p>
  );

  if (!open) {
    return (
      <>
        <button
          ref={editRef}
          type="button"
          className="vf-btn vf-btn-sm vf-btn-ghost"
          aria-label={`${labels.edit}${colon(labels.locale)}${initialTitle}`}
          onClick={() => {
            setSaved(false);
            setOpen(true);
          }}
        >
          {labels.edit}
        </button>
        {status}
      </>
    );
  }

  return (
    <>
      <form
        ref={formRef}
        className="vf-panel-inset vf-form !mt-0 w-full"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
      >
        {restored ? <JournalDraftNotice text={labels.draftBack} /> : null}
        <div>
          <label className="vf-label" htmlFor={`edit-title-${entryId}`}>
            {labels.title}
          </label>
          <input
            ref={titleRef}
            id={`edit-title-${entryId}`}
            className="vf-input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              keepDraft(e.target.value, body);
            }}
            {...problems.title.aria}
          />
          {problems.title.problem}
        </div>
        <div>
          <label className="vf-label" htmlFor={`edit-body-${entryId}`}>
            {labels.body}
          </label>
          <textarea
            ref={bodyRef}
            id={`edit-body-${entryId}`}
            rows={6}
            className="vf-input vf-input-prose"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              keepDraft(title, e.target.value);
            }}
            {...problems.body.aria}
          />
          {problems.body.problem}
        </div>
        <JournalSaveAlert failure={failure} labels={labels} />
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="vf-btn vf-btn-primary"
            // An entry may be its title alone, as the apps keep it, and stay so.
            disabled={!visibleText(title)}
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
              setTitle(initialTitle);
              setBody(initialBody);
              setFailure(null);
              problems.clear();
            }}
          >
            {labels.cancel}
          </button>
        </div>
      </form>
      {status}
    </>
  );
}
