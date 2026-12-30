"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

import { UNSAVED_ATTRIBUTE } from "@/components/admin/console-refresh";
import { isBlankMarkup, MAX_MARKUP_LENGTH } from "@/lib/support/markup";
import { SUPPORT_ERRORS } from "@/lib/support/outcomes";

import { deskRequest, failureSentence, ticketApi } from "./client";
import { announce, onDesk } from "./desk-events";
import { useLeaveGuard } from "./unsaved";

/** Asked before a link moves away from an edited note: the edit is not kept anywhere else. */
export const LEAVE_EDITED_NOTE =
  "Your changes to this note are not saved. Leave this page and lose them?";

export interface NoteControlsProps {
  /** The ticket's id: its number may be another ticket's by the time a request is sent. */
  ticketId: string;
  itemId: string;
  /** The note's markup as written, for Edit. */
  source: string;
  authorName: string;
  /** The note's heading, which describes the three-dots button ("Note actions" for which note). */
  headingId: string;
  /** The note's text and files, as the conversation draws them. */
  children: ReactNode;
}

type Mode = "view" | "edit" | "confirm-delete";

/**
 * A note's three-dots menu (WAI-ARIA menu button): "Note actions" opens a
 * menu of Edit (charcoal) and, below it, Delete (red). Drawn only for the
 * note's author and the Super Admin — the server decides that
 * (`mayChangeNote`) and refuses anybody else whatever this page sends.
 *
 * Keys: Enter, Space or Down Arrow on the button opens the menu on Edit; Up
 * Arrow opens it on Delete; in the menu, the arrows, Home and End move, E and
 * D jump, Escape or Tab closes it and returns the focus to the button.
 *
 * Edit replaces the note's text in place with a labelled text box, Save and
 * Cancel. While the text in it differs from the note as stored, the edit is
 * unsaved work: it carries `data-unsaved` (the console never reloads the page
 * over it), the browser asks before the page is unloaded, and a link inside
 * the console asks first ("Your changes to this note are not saved…"). The
 * text the edit was started from goes with it (`was`), so an edit made on an
 * old page never writes over a newer one. Delete asks first ("Delete this
 * note?") with Delete note and Keep note. Both are plain forms to the note's
 * route, sent as JSON here; the outcome is read out from the line under the
 * title.
 */
export function NoteControls({
  ticketId,
  itemId,
  source,
  authorName,
  headingId,
  children,
}: NoteControlsProps) {
  const id = useId();
  const menuId = `${id}-menu`;
  const editorId = `${id}-editor`;
  const errorId = `${id}-error`;
  const questionId = `${id}-question`;
  const path = ticketApi(ticketId, `/notes/${encodeURIComponent(itemId)}`);

  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("view");
  const [text, setText] = useState(source);
  /** The note as it was when Edit was chosen: a refresh of the page may change `source` meanwhile. */
  const [was, setWas] = useState(source);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const editor = useRef<HTMLTextAreaElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const backToButton = useRef(false);
  const inFlight = useRef(false);

  const editedUnsaved = mode === "edit" && text !== was;
  useLeaveGuard(editedUnsaved, LEAVE_EDITED_NOTE);

  useEffect(() => onDesk((event) => event.type === "escape" && setMenuOpen(false)), []);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menuOpen]);

  useEffect(() => {
    if (mode === "edit") {
      // The caret at the end of the note, so what is typed adds to it.
      const element = editor.current;
      element?.focus();
      element?.setSelectionRange(element.value.length, element.value.length);
    } else if (mode === "confirm-delete") question.current?.focus();
    else if (backToButton.current) {
      backToButton.current = false;
      button.current?.focus();
    }
  }, [mode]);

  /** Open the menu with the focus on its first or last item, within the key press or click that asked. */
  function open(on: "first" | "last"): void {
    flushSync(() => setMenuOpen(true));
    const list = items.current.filter((item): item is HTMLButtonElement => item !== null);
    (on === "last" ? list[list.length - 1] : list[0])?.focus();
  }

  function closeMenu(focusButton: boolean): void {
    setMenuOpen(false);
    if (focusButton) button.current?.focus();
  }

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      open("first");
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      open("last");
    }
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>): void {
    const list = items.current.filter((item): item is HTMLButtonElement => item !== null);
    const at = list.findIndex((item) => item === document.activeElement);
    const move = (index: number) => list[(index + list.length) % list.length]?.focus();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(at + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(at - 1);
        break;
      case "Home":
        event.preventDefault();
        move(0);
        break;
      case "End":
        event.preventDefault();
        move(list.length - 1);
        break;
      case "Escape":
      case "Tab":
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      default:
        if (event.key.toLowerCase() === "e" && !event.metaKey && !event.ctrlKey && !event.altKey) {
          event.preventDefault();
          move(0);
        } else if (
          event.key.toLowerCase() === "d" &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey
        ) {
          event.preventDefault();
          move(1);
        }
    }
  }

  function startEdit(): void {
    setMenuOpen(false);
    setError(null);
    setText(source);
    setWas(source);
    setMode("edit");
  }

  function askDelete(): void {
    setMenuOpen(false);
    setError(null);
    setMode("confirm-delete");
  }

  function cancel(): void {
    setError(null);
    backToButton.current = true;
    setMode("view");
  }

  async function send(body: Record<string, unknown>, success: string): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const reply = await deskRequest(path, { body });
      if (reply !== null && reply.ok) {
        setMode("view");
        announce(success, "status", { focus: true, changed: true });
        return;
      }
      setError(failureSentence(reply));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function submitEdit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (isBlankMarkup(text)) {
      setError(SUPPORT_ERRORS.empty);
      editor.current?.focus();
      return;
    }
    void send({ action: "edit", body: text, was }, "Note saved.");
  }

  function submitDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void send({ action: "delete" }, "Note deleted.");
  }

  return (
    <>
      <div className="ticket-note__actions" ref={root}>
        <button
          ref={button}
          type="button"
          className="ticket-note__dots"
          aria-label="Note actions"
          aria-describedby={headingId}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => (menuOpen ? closeMenu(false) : open("first"))}
          onKeyDown={onButtonKey}
        >
          <span aria-hidden="true">⋯</span>
        </button>
        {menuOpen ? (
          // The focus goes to its items, never to the menu itself.
          // eslint-disable-next-line jsx-a11y/interactive-supports-focus
          <div
            id={menuId}
            role="menu"
            aria-label="Note actions"
            className="ticket-menu"
            onKeyDown={onMenuKey}
          >
            <button
              ref={(element) => {
                items.current[0] = element;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="ticket-menu__item"
              onClick={startEdit}
            >
              Edit
            </button>
            <button
              ref={(element) => {
                items.current[1] = element;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="ticket-menu__item ticket-menu__item--danger"
              onClick={askDelete}
            >
              Delete
            </button>
          </div>
        ) : null}
      </div>

      {mode === "confirm-delete" ? (
        <div
          className="admin__confirm ticket-note__confirm"
          role="group"
          aria-labelledby={questionId}
        >
          <p ref={question} id={questionId} tabIndex={-1}>
            <strong>Delete this note by {authorName}?</strong> It is removed from the conversation.
          </p>
          <form method="post" action={path} onSubmit={submitDelete}>
            <input type="hidden" name="action" value="delete" />
            <div className="admin__actions">
              <button
                className="btn btn--danger"
                type="submit"
                aria-disabled={pending || undefined}
              >
                {pending ? "Deleting…" : "Delete note"}
              </button>
              <button className="btn btn--quiet" type="button" onClick={cancel} disabled={pending}>
                Keep note
              </button>
            </div>
          </form>
          {error === null ? null : (
            <p className="admin__error" role="alert">
              {error}
            </p>
          )}
        </div>
      ) : null}

      {mode === "edit" ? (
        <form
          className="ticket-note__edit"
          method="post"
          action={path}
          onSubmit={submitEdit}
          {...(editedUnsaved ? { [UNSAVED_ATTRIBUTE]: "" } : {})}
        >
          <input type="hidden" name="action" value="edit" />
          <input type="hidden" name="was" value={was} />
          <label htmlFor={editorId}>Edit note</label>
          <textarea
            ref={editor}
            id={editorId}
            name="body"
            className="field ticket-note__editor"
            rows={5}
            maxLength={MAX_MARKUP_LENGTH}
            value={text}
            aria-describedby={error === null ? undefined : errorId}
            aria-invalid={error === null ? undefined : true}
            // The editor closes once the note is saved, and words typed meanwhile would go with it.
            readOnly={pending}
            onChange={(event) => setText(event.target.value)}
          />
          {error === null ? null : (
            <p id={errorId} className="admin__error" role="alert">
              {error}
            </p>
          )}
          <div className="admin__actions">
            <button
              className="btn ticket-note__save"
              type="submit"
              aria-disabled={pending || undefined}
            >
              {pending ? "Saving…" : "Save"}
            </button>
            <button className="btn btn--quiet" type="button" onClick={cancel} disabled={pending}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        children
      )}
    </>
  );
}
