"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

import { UNSAVED_ATTRIBUTE } from "@/components/admin/console-refresh";
import {
  ATTACHMENT_ACCEPT,
  fitsBeside,
  looksLikeHeic,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
} from "@/lib/support/attachment-rules";
import { isBlankMarkup, MAX_MARKUP_LENGTH } from "@/lib/support/markup";
import { SUPPORT_ERRORS } from "@/lib/support/outcomes";

import {
  attachmentsOf,
  deskRequest,
  deskUpload,
  failureSentence,
  field,
  ticketApi,
} from "./client";
import { applyInline, applyList, insertLink, linkAddress, type TextEdit } from "./composer-format";
import { announce, onDesk } from "./desk-events";
import { useRequestKey } from "./request-key";
import { draftSentence, fileTypeLabel, formatBytes, replySentence } from "./ticket-text";
import type { AttachmentProp, ComposerKind, DraftProp } from "./types";
import { unsavedKinds, useLeaveGuard, withFiles } from "./unsaved";

/**
 * Replying to the person, and writing internal notes.
 *
 * At the bottom right, Add note (`n`) and Reply (`r`) open the composer: a
 * heading ("Reply to Emma Dawson", or "Internal note"), X (Discard draft) and
 * ✓ (Save draft) at its top right, a formatting toolbar, a plain text box,
 * and at the bottom right Send — or Add note for a note. Send is grey with
 * dark text and dimmed (`aria-disabled`: still findable by VoiceOver, which
 * says it is dimmed, and pressing it does nothing) while the box is empty or
 * a file is still uploading ("Uploading…"), and charcoal with ivory text once
 * there is something to send.
 *
 * The toolbar (`role="toolbar"`, Left and Right Arrow move along it) writes
 * the desk's restricted markup into the box — Bold, Italic, Bulleted list,
 * Numbered list, Link — and Attach opens a modal with the device's own file
 * picker.
 *
 * Drafts are per ticket, per admin, per kind, and only ever the admin's own
 * (the server keys them by the session): ✓ saves and closes, X throws the
 * draft and its files away (asking first when there is anything to lose).
 * A reply and a note are kept apart while the page is open, so switching
 * between them loses neither.
 *
 * Text that is not saved yet is never lost by leaving: while there is any
 * (in either kind, or a file still uploading) the composer carries
 * `data-unsaved`, so the console never reloads the page over it. When the
 * page goes away — a link, the tab hidden or closed, another ticket opened —
 * the composer saves the draft itself (the same `/draft` save as ✓, sent so
 * it survives the page), so it is there the next time the ticket is opened,
 * as the line under the box says; the browser is asked to confirm leaving
 * only while a file is still uploading, the one thing that save cannot keep.
 *
 * A saved draft is named while the composer is closed: "You have a saved
 * reply draft." under the buttons, and the Reply (or Add note) button is
 * described by that line, so VoiceOver says it with the button.
 *
 * Sending: a reply is stored, then emailed, under a request key so a double
 * press sends once; replying to an Active ticket closes it, an Escalated one
 * stays Escalated, and the line under the title says which. A reply that was
 * saved but not emailed is announced as an alert with Send again.
 */

export interface TicketComposerProps {
  /** The ticket's id: its number may be another ticket's by the time a request is sent. */
  ticketId: string;
  /** Who a reply goes to, for the composer's heading. */
  personName: string;
  drafts: { reply: DraftProp | null; note: DraftProp | null };
}

type Busy = "send" | "save" | "discard" | null;

const TOOLS = [
  { key: "bold", label: "Bold" },
  { key: "italic", label: "Italic" },
  { key: "bullets", label: "Bulleted list" },
  { key: "numbers", label: "Numbered list" },
  { key: "link", label: "Link" },
  { key: "attach", label: "Attach" },
] as const;

type ToolKey = (typeof TOOLS)[number]["key"];

function storedFiles(draft: DraftProp | null): AttachmentProp[] {
  return draft?.attachments ?? [];
}

export function TicketComposer({ ticketId, personName, drafts }: TicketComposerProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const boxId = `${id}-box`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const questionId = `${id}-question`;
  const draftNoteId = `${id}-drafts`;
  const attachTitleId = `${id}-attach-title`;
  const linkTitleId = `${id}-link-title`;

  const [mode, setMode] = useState<ComposerKind | null>(null);
  const [bodies, setBodies] = useState<Record<ComposerKind, string>>({
    reply: drafts.reply?.body ?? "",
    note: drafts.note?.body ?? "",
  });
  const [files, setFiles] = useState<Record<ComposerKind, AttachmentProp[]>>({
    reply: storedFiles(drafts.reply),
    note: storedFiles(drafts.note),
  });
  const [saved, setSaved] = useState<Record<ComposerKind, boolean>>({
    reply: drafts.reply !== null,
    note: drafts.note !== null,
  });
  /** The text the server holds for each kind: what a draft was opened with, saved with or cleared to. */
  const [savedBodies, setSavedBodies] = useState<Record<ComposerKind, string>>({
    reply: drafts.reply?.body ?? "",
    note: drafts.note?.body ?? "",
  });
  const [busy, setBusy] = useState<Busy>(null);
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState(0);
  /** Each press of Link draws the Link dialog afresh, with the selected text in it. */
  const [linkSeed, setLinkSeed] = useState({ text: "", n: 0 });

  const box = useRef<HTMLTextAreaElement>(null);
  const composer = useRef<HTMLElement>(null);
  const replyOpener = useRef<HTMLButtonElement>(null);
  const noteOpener = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const tools = useRef<Array<HTMLButtonElement | null>>([]);
  const attachDialog = useRef<HTMLDialogElement>(null);
  const linkDialog = useRef<HTMLDialogElement>(null);
  const after = useRef<"box" | "opener" | "question" | null>(null);
  const lastKind = useRef<ComposerKind>("reply");
  const selection = useRef<{ start: number; end: number } | null>(null);
  const linkAt = useRef<TextEdit | null>(null);
  const inFlight = useRef(false);
  /** A draft being saved because the page is going away; a send, save or discard waits for it. */
  const autosaving = useRef<Promise<void> | null>(null);
  /** The text each kind is being saved with on leaving, so a page that is hidden and then unloaded saves it once. */
  const leavingWith = useRef<Record<ComposerKind, string | null>>({ reply: null, note: null });
  /** What the page-going-away save reads: the latest text, never a stale closure's. */
  const latest = useRef({ ticketId, bodies, savedBodies });
  const filesNow = useRef(files);
  // One each: a note never spends the key of a reply whose answer was lost.
  const requestKeys = { reply: useRequestKey(), note: useRequestKey() };

  const body = mode === null ? "" : bodies[mode];
  const attached = mode === null ? [] : files[mode];
  const ready = mode !== null && !isBlankMarkup(body) && !uploading;
  const unsaved = unsavedKinds(bodies, savedBodies).length > 0 || uploading;
  // A draft emptied again (its text cleared, its one file removed) is not worth a word.
  const kept = (kind: ComposerKind) => savedBodies[kind].trim() !== "" || files[kind].length > 0;

  useEffect(() => {
    latest.current = { ticketId, bodies, savedBodies };
    filesNow.current = files;
  });

  // Typed text is saved on leaving (below); only a file still uploading cannot be.
  useLeaveGuard(uploading);

  /**
   * Save every kind whose text the server does not have, quietly, because
   * the page is going away (`keepalive`, so the request outlives it). Not
   * while a send, save or discard is under way: that one settles the draft.
   */
  function saveOnLeaving(): void {
    if (inFlight.current) return;
    const now = latest.current;
    const kinds = unsavedKinds(now.bodies, now.savedBodies).filter(
      (kind) => leavingWith.current[kind] !== now.bodies[kind],
    );
    if (kinds.length === 0) return;
    for (const kind of kinds) leavingWith.current[kind] = now.bodies[kind];
    const run = (async () => {
      for (const kind of kinds) {
        const text = now.bodies[kind];
        try {
          const reply = await deskRequest(ticketApi(now.ticketId, "/draft"), {
            body: { kind, action: "save", body: text },
            keepalive: true,
          });
          if (reply !== null && reply.ok) {
            setSavedBodies((current) => ({ ...current, [kind]: text }));
            setSaved((current) => ({
              ...current,
              [kind]: text.trim() !== "" || filesNow.current[kind].length > 0,
            }));
          }
        } finally {
          if (leavingWith.current[kind] === text) leavingWith.current[kind] = null;
        }
      }
    })();
    const tracked: Promise<void> = run.finally(() => {
      if (autosaving.current === tracked) autosaving.current = null;
    });
    autosaving.current = tracked;
  }

  // The page going away: hidden (another tab or app, which a phone may then
  // close), unloaded, or this composer leaving it (a link inside the console).
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") saveOnLeaving();
    };
    window.addEventListener("pagehide", saveOnLeaving);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", saveOnLeaving);
      document.removeEventListener("visibilitychange", onHidden);
      saveOnLeaving();
    };
    // Mounted once: saveOnLeaving reads everything it needs from refs.
  }, []);

  /** Before a send, save or discard: let a page-going-away save finish first, so it cannot land after and undo it. */
  async function settleAutosave(): Promise<void> {
    const pending = autosaving.current;
    if (pending !== null) await pending.catch(() => undefined);
  }

  function openComposer(kind: ComposerKind): void {
    setError(null);
    setConfirming(false);
    lastKind.current = kind;
    if (mode !== kind) {
      // Drawn and focused within the key press (or click) that asked for it,
      // so what is typed next goes into the box — never onto the page, where
      // a letter could be another shortcut.
      after.current = null;
      flushSync(() => setMode(kind));
      const element = box.current;
      if (element !== null) {
        // The whole composer in view (Send included), then the caret at the
        // end of the box: a saved draft is continued, not typed in front of.
        composer.current?.scrollIntoView({ block: "nearest" });
        element.focus({ preventScroll: true });
        element.setSelectionRange(element.value.length, element.value.length);
        return;
      }
    }
    box.current?.focus();
  }

  function closeComposer(focusOpener: boolean): void {
    setConfirming(false);
    setError(null);
    after.current = focusOpener ? "opener" : null;
    setMode(null);
  }

  useEffect(
    () =>
      onDesk((event) => {
        if (event.type === "open" && event.target === "r") openComposer("reply");
        if (event.type === "open" && event.target === "n") openComposer("note");
      }),
    // openComposer reads only `mode`; the rest is refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode],
  );

  // Where the focus goes once a change has drawn.
  useEffect(() => {
    const where = after.current;
    if (where === null) return;
    after.current = null;
    if (where === "box") box.current?.focus();
    else if (where === "question") question.current?.focus();
    else (lastKind.current === "reply" ? replyOpener : noteOpener).current?.focus();
  }, [mode, confirming]);

  // Link was pressed: the dialog is drawn afresh (keyed by the press), then opened.
  useEffect(() => {
    if (linkSeed.n > 0) linkDialog.current?.showModal();
  }, [linkSeed.n]);

  // A toolbar change puts the caret (or the selection) back in the box.
  useLayoutEffect(() => {
    const wanted = selection.current;
    if (wanted === null || box.current === null) return;
    selection.current = null;
    box.current.focus();
    box.current.setSelectionRange(wanted.start, wanted.end);
  });

  function setBody(kind: ComposerKind, value: string): void {
    setBodies((current) => ({ ...current, [kind]: value }));
  }

  function transform(change: (edit: TextEdit) => TextEdit): void {
    const element = box.current;
    if (element === null || mode === null) return;
    const result = change({
      value: bodies[mode],
      start: element.selectionStart,
      end: element.selectionEnd,
    });
    if (result.value.length > MAX_MARKUP_LENGTH) {
      setError(SUPPORT_ERRORS.too_long);
      return;
    }
    setError(null);
    setBody(mode, result.value);
    selection.current = { start: result.start, end: result.end };
  }

  function runTool(key: ToolKey): void {
    switch (key) {
      case "bold":
        transform((edit) => applyInline(edit, "**", "bold text"));
        break;
      case "italic":
        transform((edit) => applyInline(edit, "*", "italic text"));
        break;
      case "bullets":
        transform((edit) => applyList(edit, false));
        break;
      case "numbers":
        transform((edit) => applyList(edit, true));
        break;
      case "link": {
        const element = box.current;
        if (element === null || mode === null) return;
        linkAt.current = {
          value: bodies[mode],
          start: element.selectionStart,
          end: element.selectionEnd,
        };
        setLinkSeed((seed) => ({
          text: bodies[mode].slice(element.selectionStart, element.selectionEnd),
          n: seed.n + 1,
        }));
        break;
      }
      case "attach":
        attachDialog.current?.showModal();
        break;
    }
  }

  function onToolbarKey(event: KeyboardEvent<HTMLDivElement>): void {
    const last = TOOLS.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = tool >= last ? 0 : tool + 1;
    else if (event.key === "ArrowLeft") next = tool <= 0 ? last : tool - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    setTool(next);
    tools.current[next]?.focus();
  }

  async function send(): Promise<void> {
    if (mode === null || inFlight.current || busy !== null) return;
    const kind = mode;
    const text = bodies[kind];
    if (isBlankMarkup(text)) {
      setError(SUPPORT_ERRORS.empty);
      return;
    }
    if (uploading) {
      setError("Wait for the files to finish uploading, then send.");
      return;
    }
    inFlight.current = true;
    setBusy("send");
    setError(null);
    try {
      await settleAutosave();
      const requestKey = requestKeys[kind];
      const reply = await deskRequest(ticketApi(ticketId, kind === "reply" ? "/reply" : "/notes"), {
        body: { body: text, requestKey: requestKey.current() },
      });
      requestKey.settle(reply);
      if (reply === null || !reply.ok) {
        setError(failureSentence(reply));
        return;
      }
      if (kind === "reply") {
        const done = reply.data?.["done"];
        const itemId = field(reply, "itemId");
        const said = replySentence(done, reply.data ?? {});
        finish(kind);
        announce(said.message, said.tone, {
          focus: true,
          changed: true,
          ...(done === "reply_saved_not_sent" && itemId !== null
            ? { retry: { ticketId, itemId } }
            : {}),
        });
        return;
      }
      finish(kind);
      announce("Note added.", "status", { focus: true, changed: true });
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  /** What was sent is gone from the composer, and the server deleted the draft with it. */
  function finish(kind: ComposerKind): void {
    setBodies((current) => ({ ...current, [kind]: "" }));
    setSavedBodies((current) => ({ ...current, [kind]: "" }));
    setFiles((current) => ({ ...current, [kind]: [] }));
    setSaved((current) => ({ ...current, [kind]: false }));
    closeComposer(false);
  }

  async function saveDraft(): Promise<void> {
    if (mode === null || inFlight.current || busy !== null) return;
    const kind = mode;
    const text = bodies[kind];
    if (text.trim() === "" && files[kind].length === 0) {
      await discard("Nothing was written, so no draft is kept.");
      return;
    }
    inFlight.current = true;
    setBusy("save");
    setError(null);
    try {
      await settleAutosave();
      const reply = await deskRequest(ticketApi(ticketId, "/draft"), {
        body: { kind, action: "save", body: text },
      });
      if (reply === null || !reply.ok) {
        setError(failureSentence(reply));
        return;
      }
      setSavedBodies((current) => ({ ...current, [kind]: text }));
      setSaved((current) => ({ ...current, [kind]: true }));
      closeComposer(true);
      announce(kind === "reply" ? "Reply draft saved." : "Note draft saved.", "status");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  function askDiscard(): void {
    if (mode === null || busy !== null) return;
    if (uploading) {
      // The file would land after its draft was gone, and make another.
      setError("Wait for the files to finish uploading, then discard the draft.");
      return;
    }
    const hasSomething = bodies[mode].trim() !== "" || files[mode].length > 0;
    if (hasSomething) {
      after.current = "question";
      setConfirming(true);
      return;
    }
    void discard();
  }

  async function discard(said = "Draft discarded."): Promise<void> {
    if (mode === null || inFlight.current) return;
    const kind = mode;
    if (saved[kind] || files[kind].length > 0 || autosaving.current !== null) {
      inFlight.current = true;
      setBusy("discard");
      setError(null);
      try {
        await settleAutosave();
        const reply = await deskRequest(ticketApi(ticketId, "/draft"), {
          body: { kind, action: "discard" },
        });
        if (reply === null || !reply.ok) {
          setError(failureSentence(reply));
          return;
        }
      } finally {
        inFlight.current = false;
        setBusy(null);
      }
    }
    setBodies((current) => ({ ...current, [kind]: "" }));
    setSavedBodies((current) => ({ ...current, [kind]: "" }));
    setFiles((current) => ({ ...current, [kind]: [] }));
    setSaved((current) => ({ ...current, [kind]: false }));
    closeComposer(true);
    announce(said, "status");
  }

  const toolbar = (
    <div
      role="toolbar"
      aria-label="Formatting"
      aria-controls={boxId}
      className="ticket-toolbar"
      onKeyDown={onToolbarKey}
    >
      {TOOLS.map((item, index) => (
        <button
          key={item.key}
          ref={(element) => {
            tools.current[index] = element;
          }}
          type="button"
          className="ticket-toolbar__button"
          data-tool={item.key}
          tabIndex={index === tool ? 0 : -1}
          aria-haspopup={item.key === "link" || item.key === "attach" ? "dialog" : undefined}
          aria-disabled={busy !== null || undefined}
          onFocus={() => setTool(index)}
          onClick={() => {
            if (busy === null) runTool(item.key);
          }}
        >
          {item.label}
          {item.key === "attach" && attached.length > 0 ? (
            <span className="admin-sr">, {attached.length} attached</span>
          ) : null}
        </button>
      ))}
    </div>
  );

  return (
    <div className="ticket-compose" {...(unsaved ? { [UNSAVED_ATTRIBUTE]: "" } : {})}>
      {mode === null ? (
        <>
          <div className="ticket-compose__bar">
            <button
              ref={noteOpener}
              type="button"
              className="btn btn--quiet"
              aria-keyshortcuts="n"
              aria-describedby={kept("note") ? `${draftNoteId}-note` : undefined}
              onClick={() => openComposer("note")}
            >
              Add note
            </button>
            <button
              ref={replyOpener}
              type="button"
              className="btn"
              aria-keyshortcuts="r"
              aria-describedby={kept("reply") ? `${draftNoteId}-reply` : undefined}
              onClick={() => openComposer("reply")}
            >
              Reply
            </button>
          </div>
          {kept("reply") || kept("note") ? (
            <p className="small ticket-compose__drafts">
              {kept("reply") ? (
                <span id={`${draftNoteId}-reply`}>{draftSentence("reply")}</span>
              ) : null}
              {kept("reply") && kept("note") ? " " : null}
              {kept("note") ? (
                <span id={`${draftNoteId}-note`}>{draftSentence("note")}</span>
              ) : null}
            </p>
          ) : null}
        </>
      ) : (
        <section
          ref={composer}
          className="ticket-composer"
          data-kind={mode}
          aria-labelledby={titleId}
        >
          <div className="ticket-composer__head">
            <h2 id={titleId} className="ticket-composer__title">
              {mode === "reply" ? `Reply to ${personName}` : "Internal note"}
            </h2>
            <div className="ticket-composer__draft">
              <button
                type="button"
                className="ticket-icon"
                aria-label="Discard draft"
                title="Discard draft"
                aria-disabled={busy !== null || undefined}
                onClick={askDiscard}
              >
                <span aria-hidden="true">✕</span>
              </button>
              <button
                type="button"
                className="ticket-icon"
                aria-label="Save draft"
                title="Save draft"
                aria-disabled={busy !== null || undefined}
                onClick={() => void saveDraft()}
              >
                <span aria-hidden="true">✓</span>
              </button>
            </div>
          </div>

          {mode === "note" ? (
            <p className="small">Only admins see notes. A note is never sent to {personName}.</p>
          ) : null}

          {confirming ? (
            <div className="admin__confirm" role="group" aria-labelledby={questionId}>
              <p ref={question} id={questionId} tabIndex={-1}>
                <strong>Discard this draft?</strong> Its text and any files attached to it are
                deleted.
              </p>
              <div className="admin__actions">
                <button
                  className="btn btn--danger"
                  type="button"
                  aria-disabled={busy !== null || undefined}
                  onClick={() => void discard()}
                >
                  {busy === "discard" ? "Discarding…" : "Discard draft"}
                </button>
                <button
                  className="btn btn--quiet"
                  type="button"
                  onClick={() => {
                    after.current = "box";
                    setConfirming(false);
                  }}
                >
                  Keep editing
                </button>
              </div>
            </div>
          ) : null}

          {toolbar}

          <textarea
            ref={box}
            id={boxId}
            className="field ticket-composer__box"
            rows={8}
            maxLength={MAX_MARKUP_LENGTH}
            aria-labelledby={titleId}
            aria-describedby={error === null ? hintId : `${hintId} ${errorId}`}
            aria-invalid={error === null ? undefined : true}
            // The box closes once the reply has gone, and words typed meanwhile would go with it.
            readOnly={busy !== null}
            value={body}
            onChange={(event) => {
              if (mode !== null) setBody(mode, event.target.value);
              if (error !== null) setError(null);
            }}
          />
          <p id={hintId} className="small ticket-composer__hint">
            The toolbar writes the formatting: **bold**, *italic*, a line starting with - or 1. for
            a list. If you leave this page, what you have typed is kept as your draft.
          </p>

          {attached.length > 0 ? (
            <p className="small ticket-composer__files">
              Attached:{" "}
              {attached.map((file) => `${file.filename} (${formatBytes(file.size)})`).join(", ")}.
            </p>
          ) : null}

          {error === null ? null : (
            <p id={errorId} className="admin__error" role="alert">
              {error}
            </p>
          )}

          <div className="ticket-composer__foot">
            {/*
              Dimmed while there is nothing to send or a file is still
              uploading: aria-disabled keeps it findable (VoiceOver says
              "dimmed"), and pressing it does nothing. Its own words say why
              while uploading.
            */}
            <button
              type="button"
              className="ticket-send"
              data-ready={ready && busy === null ? "true" : "false"}
              aria-disabled={!ready || busy !== null || undefined}
              onClick={() => {
                if (!ready || busy !== null) return;
                void send();
              }}
            >
              {busy === "send"
                ? mode === "reply"
                  ? "Sending…"
                  : "Adding…"
                : uploading
                  ? "Uploading…"
                  : mode === "reply"
                    ? "Send"
                    : "Add note"}
            </button>
          </div>
        </section>
      )}

      <AttachDialog
        dialogRef={attachDialog}
        titleId={attachTitleId}
        ticketId={ticketId}
        kind={mode ?? lastKind.current}
        files={attached}
        uploading={uploading}
        latestFiles={(kind) => filesNow.current[kind]}
        onUploading={setUploading}
        onFiles={(kind, update) => {
          // Always from the list as it is now, never a copy taken before an
          // upload: a file removed meanwhile stays removed.
          setFiles((current) => ({ ...current, [kind]: update(current[kind]) }));
          setSaved((current) => ({ ...current, [kind]: true }));
        }}
        onClosed={() => tools.current[TOOLS.findIndex((item) => item.key === "attach")]?.focus()}
      />
      <LinkDialog
        key={linkSeed.n}
        dialogRef={linkDialog}
        titleId={linkTitleId}
        initialText={linkSeed.text}
        onInsert={(text, href) => {
          const at = linkAt.current;
          if (at === null || mode === null) return;
          const result = insertLink(at, text, href);
          if (result.value.length > MAX_MARKUP_LENGTH) {
            setError(SUPPORT_ERRORS.too_long);
            return;
          }
          setBody(mode, result.value);
          selection.current = { start: result.start, end: result.end };
        }}
        onClosed={(inserted) => {
          linkAt.current = null;
          if (!inserted) tools.current[TOOLS.findIndex((item) => item.key === "link")]?.focus();
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Attach                                                                   */
/* ---------------------------------------------------------------------- */

interface AttachDialogProps {
  dialogRef: RefObject<HTMLDialogElement>;
  titleId: string;
  /** The ticket's id: its number may be another ticket's by the time a request is sent. */
  ticketId: string;
  kind: ComposerKind;
  files: readonly AttachmentProp[];
  /** Whether an upload is under way (the composer's own flag). */
  uploading: boolean;
  /** The kind's files as they are now — after any upload or removal meanwhile. */
  latestFiles(kind: ComposerKind): readonly AttachmentProp[];
  onUploading(uploading: boolean): void;
  /** Change a kind's files from the list as it is when the change lands, never from an older copy. */
  onFiles(
    kind: ComposerKind,
    update: (current: readonly AttachmentProp[]) => AttachmentProp[],
  ): void;
  onClosed(): void;
}

/**
 * The Attach modal: a native `<dialog>` opened with `showModal()` — the
 * focus moves into it and stays there, Escape closes it, and the focus
 * returns to Attach. A standard file input (several at once), so every
 * phone and computer shows its own picker. Each file is checked against the
 * limits here first, then uploaded on its own (one per request, under the
 * server's body limit) with its progress shown, and listed with a Remove
 * button. The server checks every byte again and has the last word.
 *
 * While files upload, Remove is dimmed and says why, so the list cannot
 * change under an upload. Done and Escape still close the dialog; an upload
 * that finishes after it closed is read out on the ticket's outcome line
 * instead (an alert when a file was refused), so a result is never said
 * only inside a dialog nobody is in. Closing it clears its last summary and
 * refusal, so opening it again never reads them as news.
 */
function AttachDialog({
  dialogRef,
  titleId,
  ticketId,
  kind,
  files,
  uploading,
  latestFiles,
  onUploading,
  onFiles,
  onClosed,
}: AttachDialogProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const rulesId = `${id}-rules`;
  const [progress, setProgress] = useState<{
    name: string;
    index: number;
    total: number;
    percent: number;
  } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  /** Bumped for every refusal, so the same sentence twice is still read twice. */
  const [problemsSeq, setProblemsSeq] = useState(0);
  const [status, setStatus] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const busy = useRef(false);
  /** Files being taken off, so a second press on one is not a second request for it. */
  const leaving = useRef(new Set<string>());
  /** After Remove: which row's button takes the focus once the list has redrawn. */
  const focusRow = useRef<number | null>(null);

  /**
   * Say why something was refused. The list is drawn afresh inside the
   * alert every time, so choosing the same refused file again, or pressing
   * a dimmed Remove twice, is read out again rather than met with silence.
   */
  function showProblems(items: string[]): void {
    setProblems(items);
    setProblemsSeq((seq) => seq + 1);
  }

  useEffect(() => {
    const row = focusRow.current;
    if (row === null) return;
    focusRow.current = null;
    // The next Remove button, or the file picker when the list is empty.
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [];
    (buttons[Math.min(row, buttons.length - 1)] ?? input.current)?.focus();
  }, [files]);

  async function upload(chosen: File[]): Promise<void> {
    if (chosen.length === 0) return;
    if (busy.current) {
      showProblems(["Wait for the files already uploading to finish, then choose more."]);
      return;
    }
    busy.current = true;
    const forKind = kind;
    const found: string[] = [];
    /** What this run stored, kept until the composer's list is known to hold it. */
    let storedHere: AttachmentProp[] = [];
    let added = 0;
    onUploading(true);
    setProblems([]);
    try {
      for (const [index, file] of chosen.entries()) {
        if (looksLikeHeic(file.name, file.type)) {
          // Said before the upload; the server reads the bytes and refuses one this misses.
          found.push(`${file.name}: ${SUPPORT_ERRORS.heic}`);
          continue;
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
          found.push(`${file.name}: ${SUPPORT_ERRORS.too_large}`);
          continue;
        }
        // The limits counted against the list as it is now, plus what this run added.
        const misfit = fitsBeside(withFiles(latestFiles(forKind), storedHere), file.size);
        if (misfit !== null) {
          found.push(`${file.name}: ${SUPPORT_ERRORS[misfit]}`);
          continue;
        }
        setProgress({ name: file.name, index, total: chosen.length, percent: 0 });
        setStatus(`Uploading ${file.name}, ${index + 1} of ${chosen.length}.`);
        const form = new FormData();
        form.append("kind", forKind);
        form.append("file", file, file.name);
        const reply = await deskUpload(ticketApi(ticketId, "/attachments"), form, (fraction) =>
          setProgress((shown) =>
            shown === null ? null : { ...shown, percent: Math.round(fraction * 100) },
          ),
        );
        const stored = attachmentsOf(reply);
        if (stored.length > 0) {
          storedHere = withFiles(storedHere, stored);
          added += stored.length;
          onFiles(forKind, (current) => withFiles(current, stored));
        }
        if (reply === null || !reply.ok) found.push(`${file.name}: ${failureSentence(reply)}`);
      }
    } finally {
      busy.current = false;
      setProgress(null);
      onUploading(false);
    }
    const inAll = withFiles(latestFiles(forKind), storedHere).length;
    const summary =
      added === 0
        ? found.length === 0
          ? ""
          : "No file was attached."
        : `${added} ${added === 1 ? "file" : "files"} attached. ${inAll} on this ${forKind === "reply" ? "reply" : "note"} in all.`;
    if (dialogRef.current?.open === true) {
      showProblems(found);
      setStatus(summary);
      return;
    }
    // The dialog was closed while the files uploaded: say it where the admin
    // is, and leave none of it in the dialog, where opening it again would
    // read an old result as if it were about the draft now.
    setProblems([]);
    setStatus("");
    if (summary !== "" || found.length > 0) {
      announce(
        [summary, ...found].filter((part) => part !== "").join(" "),
        found.length > 0 ? "alert" : "status",
      );
    }
  }

  async function remove(file: AttachmentProp, index: number): Promise<void> {
    if (uploading || busy.current) {
      showProblems(["Wait for the upload to finish, then remove files."]);
      return;
    }
    if (leaving.current.has(file.id)) return;
    leaving.current.add(file.id);
    const reply = await deskRequest(
      `/api/admin/support/attachments/${encodeURIComponent(file.id)}`,
      { method: "DELETE" },
    );
    leaving.current.delete(file.id);
    // Closed while the request ran: said on the outcome line and left nowhere
    // in the dialog, the same as an upload that ends after it closed.
    const open = dialogRef.current?.open === true;
    if (reply === null || !reply.ok) {
      const refusal = `${file.filename}: ${failureSentence(reply)}`;
      if (open) showProblems([refusal]);
      else announce(refusal, "alert");
      return;
    }
    focusRow.current = index;
    onFiles(kind, (current) => current.filter((other) => other.id !== file.id));
    setProblems([]);
    if (open) setStatus(`Removed ${file.filename}.`);
    else announce(`Removed ${file.filename}.`, "status");
  }

  return (
    <dialog
      ref={dialogRef}
      className="ticket-dialog"
      aria-labelledby={titleId}
      aria-describedby={rulesId}
      onClose={() => {
        // Closed with nothing uploading: the next open starts clean, never
        // with the last summary or refusal above "No files attached yet."
        // An upload still running clears them itself when it ends.
        if (!busy.current) {
          setStatus("");
          setProblems([]);
        }
        onClosed();
      }}
    >
      <h2 id={titleId} className="ticket-dialog__title">
        Attach files
      </h2>
      <p id={rulesId} className="small">
        Images, PDF, text, CSV, Word and Excel files. Each file up to 10 MB; at most{" "}
        {MAX_ATTACHMENTS} files and 25 MB in all. Photos are attached without their location or
        other details; HEIC photos can’t be attached.
      </p>
      <label htmlFor={inputId} className="ticket-dialog__label">
        Choose files
      </label>
      <input
        ref={input}
        id={inputId}
        className="ticket-dialog__input"
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        aria-describedby={rulesId}
        onChange={(event) => {
          const chosen = Array.from(event.target.files ?? []);
          // Cleared, so choosing the same file again is a new choice.
          event.target.value = "";
          void upload(chosen);
        }}
      />
      <p className="small ticket-dialog__status" role="status">
        {status}
      </p>
      {progress === null ? null : (
        <progress
          className="ticket-dialog__progress"
          max={100}
          value={progress.percent}
          aria-label={`Uploading ${progress.name}`}
        >
          {progress.percent} percent
        </progress>
      )}
      <div role="alert" className="ticket-dialog__problems">
        {problems.length === 0 ? null : (
          <ul key={problemsSeq}>
            {problems.map((problem, index) => (
              <li key={index} className="admin__error">
                {problem}
              </li>
            ))}
          </ul>
        )}
      </div>

      <h3 className="ticket-dialog__subtitle">Attached files</h3>
      {uploading ? (
        <p id={`${id}-wait`} className="small">
          Files can be removed once the upload has finished.
        </p>
      ) : null}
      {files.length === 0 ? (
        <p className="small">No files attached yet.</p>
      ) : (
        <ul ref={list} className="ticket-dialog__files">
          {files.map((file, index) => (
            <li key={file.id}>
              <span>
                {file.filename}{" "}
                <span className="small">
                  ({fileTypeLabel(file.contentType)}, {formatBytes(file.size)})
                </span>
              </span>
              <button
                type="button"
                className="btn btn--quiet ticket-dialog__remove"
                aria-label={`Remove ${file.filename}`}
                aria-disabled={uploading || undefined}
                aria-describedby={uploading ? `${id}-wait` : undefined}
                onClick={() => void remove(file, index)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="admin__actions">
        <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
          Done
        </button>
      </div>
    </dialog>
  );
}

/* ---------------------------------------------------------------------- */
/* Link                                                                     */
/* ---------------------------------------------------------------------- */

interface LinkDialogProps {
  dialogRef: RefObject<HTMLDialogElement>;
  titleId: string;
  /** The text selected in the box when Link was pressed. */
  initialText: string;
  onInsert(text: string, href: string): void;
  onClosed(inserted: boolean): void;
}

/**
 * Link: a small modal asking for the link's text (the selection, to start
 * with) and its address. Only `https:` and `mailto:` addresses are taken —
 * the same rule the server applies — and anything else is refused with a
 * sentence saying why.
 */
function LinkDialog({ dialogRef, titleId, initialText, onInsert, onClosed }: LinkDialogProps) {
  const id = useId();
  const textId = `${id}-text`;
  const hrefId = `${id}-href`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // A fresh dialog for each press of Link (the composer keys it), so these start from the selection.
  const [text, setText] = useState(initialText.replace(/\s+/g, " ").trim());
  const [href, setHref] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Bumped for every refusal, so pressing Add link again on the same address is still read again. */
  const [tries, setTries] = useState(0);
  const inserted = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const address = linkAddress(href);
    if (address === null) {
      setError(
        "That address cannot be a link. Use a web address that starts with https://, or an email address.",
      );
      setTries((count) => count + 1);
      return;
    }
    inserted.current = true;
    dialogRef.current?.close();
    onInsert(text, address);
  }

  return (
    <dialog
      ref={dialogRef}
      className="ticket-dialog"
      aria-labelledby={titleId}
      onClose={() => onClosed(inserted.current)}
    >
      <form onSubmit={submit} noValidate>
        <h2 id={titleId} className="ticket-dialog__title">
          Add a link
        </h2>
        <label htmlFor={textId} className="ticket-dialog__label">
          Link text
        </label>
        <input
          id={textId}
          className="field"
          type="text"
          value={text}
          maxLength={500}
          onChange={(event) => setText(event.target.value)}
        />
        <label htmlFor={hrefId} className="ticket-dialog__label">
          Address
        </label>
        <input
          id={hrefId}
          className="field"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={href}
          maxLength={2048}
          aria-describedby={error === null ? hintId : `${hintId} ${errorId}`}
          aria-invalid={error === null ? undefined : true}
          onChange={(event) => {
            setHref(event.target.value);
            setError(null);
          }}
        />
        <p id={hintId} className="small">
          A web address (https://…) or an email address.
        </p>
        {error === null ? null : (
          // Drawn afresh for each refusal: the same sentence again is a new alert, not silence.
          <p key={tries} id={errorId} className="admin__error" role="alert">
            {error}
          </p>
        )}
        <div className="admin__actions">
          <button type="submit" className="btn">
            Add link
          </button>
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => dialogRef.current?.close()}
          >
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
