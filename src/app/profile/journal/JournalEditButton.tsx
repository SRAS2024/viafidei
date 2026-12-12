"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { storableText, visibleText } from "@/lib/content-shared/plain-text";
import { fill } from "@/lib/i18n/fill";
import { colon } from "@/lib/i18n/typography";
import { useAttemptId } from "../member-change";
import { NewerVersion, type Met } from "../NewerVersion";
import { stillAt } from "../still-at";
import { begin, changedIn, onto, saveChanges, type Kind, type Writing } from "../writing";
import type { JournalEntryView } from "./JournalEntries";
import {
  JournalDraftNotice,
  JournalSaveAlert,
  forgetJournalDraft,
  keepJournalDraft,
  readJournalDraft,
  sendJournalChange,
  sendJournalEntry,
  useJournalFieldProblems,
  useJournalLeaveGuard,
  type JournalFields,
  type JournalSaveFailure,
  type JournalVersion,
} from "./journal-save";
import type { JournalLabels } from "./labels";

const ENTRY: Kind<JournalFields, JournalVersion> = {
  fields: ({ title, body }) => ({ title, body }),
  kept: ({ title, body }) => ({ title: visibleText(title), body: String(storableText(body)) }),
};

export function JournalEditButton({
  entry,
  labels,
  onNews,
}: {
  entry: JournalEntryView;
  labels: JournalLabels;
  /**
   * What the list has to tell, for this form is closed by then. `gone`: the entry is no longer
   * there either. `here` is whether the reader was still in the form.
   */
  onNews: (text: string, how: { here: boolean; gone: boolean }) => void;
}) {
  const [open, setOpen] = useState(false);
  // The newest version there is word of: the list's, or the server's answer to a change.
  const [known, setKnown] = useState<JournalVersion>(entry);
  if (entry.updatedAt > known.updatedAt) setKnown(entry);
  const [writing, setWriting] = useState<Writing<JournalFields>>(() => begin(ENTRY, entry));
  const { title, body } = writing.mine;
  const latest = useRef(writing.mine);
  latest.current = writing.mine;
  const unanswered = useRef<Partial<JournalFields>[]>([]);
  const [met, setMet] = useState<Met<JournalVersion> | null>(null);
  const [saving, setSaving] = useState(false);
  // Said where focus does not go back to the button, which tells it otherwise.
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<JournalSaveFailure | null>(null);
  const problems = useJournalFieldProblems(labels);
  const [restored, setRestored] = useState(false);
  const router = useRouter();
  const attempt = useAttemptId();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const refocusEdit = useRef(false);
  const draftKey = `entry:${entry.id}`;

  useJournalLeaveGuard(draftKey, labels.leaveWarning);

  // A change left unsaved when the reader went elsewhere is waiting when they come back, put
  // onto the entry as it is by then.
  const read = useRef(entry);
  useEffect(() => {
    const draft = readJournalDraft(draftKey);
    if (!draft) return;
    const now = ENTRY.fields(read.current);
    const back = onto(ENTRY, { mine: draft, opened: draft.opened ?? now }, read.current);
    // It was saved after all, and only the answer to that was lost.
    if (changedIn(ENTRY, { mine: back.mine, opened: now }).length === 0) {
      forgetJournalDraft(draftKey);
      return;
    }
    setWriting(back);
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

  /** Only a change is unsaved: the entry itself is already safe. */
  function write(next: Writing<JournalFields>) {
    setWriting(next);
    if (changedIn(ENTRY, next).length === 0) forgetJournalDraft(draftKey);
    else keepJournalDraft(draftKey, { ...next.mine, opened: next.opened });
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

  /** One request at a time, and nothing is sent that is too long: its field says so instead. */
  async function unlessBusy(request: () => Promise<void>) {
    if (saving) return;
    setFailure(null);
    setSaved(false);
    const tooLong = problems.check(title, body);
    if (tooLong) {
      (tooLong === "title" ? titleRef : bodyRef).current?.focus();
      return;
    }
    setSaving(true);
    await request();
    setSaving(false);
  }

  async function save() {
    const { mine, opened } = writing;
    if (changedIn(ENTRY, writing).length === 0) {
      closeForm(true);
      return;
    }
    const result = await saveChanges({
      kind: ENTRY,
      writing,
      known,
      unanswered: unanswered.current,
      send: (changes, baseUpdatedAt) => sendJournalChange(entry.id, changes, baseUpdatedAt),
    });
    const tell = (text: string, newer: JournalVersion | null) =>
      setMet({ newer, text, focus: stillAt(formRef.current) });
    if ("failure" in result) {
      // The list is not read again yet: the entry would go, and the form with it.
      if (result.failure === "gone") tell(labels.goneElsewhere, null);
      else setFailure(result.failure);
      return;
    }
    router.refresh();
    if ("clash" in result) {
      setKnown(result.clash);
      write(onto(ENTRY, { mine: latest.current, opened }, result.clash));
      tell(labels.changedElsewhere, result.clash);
      return;
    }
    setKnown(result.stored);
    setMet(null);
    // Words written since Save was pressed are not in it. They stay, unsaved.
    const left = onto(ENTRY, { mine: latest.current, opened: mine }, result.stored);
    write(left);
    const done = changedIn(ENTRY, left).length === 0;
    const here = done && stillAt(formRef.current);
    if (!here) setSaved(true);
    if (done) closeForm(here);
  }

  /** The newer version stays as it is, and the form's words are an entry beside it. */
  async function saveAsNew() {
    const { failure: failed } = await sendJournalEntry({
      id: attempt.idFor(JSON.stringify([title, body])),
      title,
      body,
      date: entry.date,
      goalId: entry.goalId ?? undefined,
    });
    if (failed) {
      setFailure(failed);
      return;
    }
    attempt.done();
    const here = stillAt(formRef.current);
    // Words written since are not in it. The form stays with them.
    const done = changedIn(ENTRY, { mine: latest.current, opened: writing.mine }).length === 0;
    if (done) closeForm(false);
    onNews(labels.savedAsNew, { here, gone: done && met?.newer === null });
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
          aria-label={`${labels.edit}${colon(labels.locale)}${known.title}`}
          onClick={() => {
            setWriting(begin(ENTRY, known));
            setMet(null);
            setFailure(null);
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

  // An entry may be its title alone, as the apps keep it, and stay so.
  const untitled = !visibleText(title);
  return (
    <>
      <form
        ref={formRef}
        className="vf-panel-inset vf-form !mt-0 w-full"
        onSubmit={(e) => {
          e.preventDefault();
          void unlessBusy(save);
        }}
      >
        {restored ? <JournalDraftNotice text={labels.draftBack} /> : null}
        <div>
          <label className="vf-label" htmlFor={`edit-title-${entry.id}`}>
            {labels.title}
          </label>
          <input
            ref={titleRef}
            id={`edit-title-${entry.id}`}
            className="vf-input"
            value={title}
            onChange={(e) =>
              write({ ...writing, mine: { ...writing.mine, title: e.target.value } })
            }
            {...problems.title.aria}
          />
          {problems.title.problem}
        </div>
        <div>
          <label className="vf-label" htmlFor={`edit-body-${entry.id}`}>
            {labels.body}
          </label>
          <textarea
            ref={bodyRef}
            id={`edit-body-${entry.id}`}
            rows={6}
            className="vf-input vf-input-prose"
            value={body}
            onChange={(e) => write({ ...writing, mine: { ...writing.mine, body: e.target.value } })}
            {...problems.body.aria}
          />
          {problems.body.problem}
        </div>
        <JournalSaveAlert failure={failure} labels={labels} />
        <NewerVersion
          met={met}
          keep={{
            label: labels.saveAsNew,
            onPress: () => void unlessBusy(saveAsNew),
            disabled: untitled,
            busy: saving,
          }}
          onLook={() => {
            if (met?.newer) write({ ...writing, opened: ENTRY.fields(met.newer) });
          }}
          labels={labels.newer}
        >
          <p className="vf-row-title mt-3">{met?.newer?.title}</p>
          <p className="vf-panel-text whitespace-pre-wrap">{met?.newer?.body}</p>
        </NewerVersion>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="vf-btn vf-btn-primary"
            disabled={untitled}
            aria-disabled={saving}
            aria-busy={saving}
          >
            {labels.save}
          </button>
          <button
            type="button"
            className="vf-btn vf-btn-ghost"
            onClick={() => {
              const gone = met !== null && met.newer === null;
              closeForm(!gone);
              problems.clear();
              if (gone) onNews(fill(labels.deleted, { name: entry.title }), { here: true, gone });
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
