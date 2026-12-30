"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";

import { STATUS_LABEL, TICKET_STATUSES, type TicketStatus } from "@/lib/support/status";

import { deskRequest, failureSentence, field, ticketApi } from "./client";
import { announce, onDesk } from "./desk-events";
import { firstActive, matchesName, matchesStatus } from "./ticket-text";
import type { AdminOption } from "./types";

/**
 * The two pills at the top left of a ticket, above the conversation: the
 * grey Assign pill, then the status pill (Active light green, Escalated
 * yellow, Closed grey — and the word on it, so the colour is never the only
 * way to tell).
 *
 * Each pill is a button that opens a picker in the WAI-ARIA combobox
 * pattern: a labelled text box (`role="combobox"`) that filters a listbox
 * below it as you type, with the highlighted option given by
 * `aria-activedescendant`.
 *
 * - Status (`s`): typing filters by the start of the word — `a`/`ac` Active,
 *   `e`/`esc` Escalated, `c`/`cl`/`clo` Closed — and highlights the match;
 *   Enter applies it. When nothing matches, nothing happens: the picker stays
 *   open, the pill stays highlighted, and the picker says so.
 * - Assign (`a`): the current, active admins only (the server's list), and
 *   "Unassigned"; typing filters by name (any word of it), the list scrolls,
 *   and Enter or a click assigns.
 *
 * Down and Up Arrow move through the options; Escape or Tab closes the
 * picker and puts the focus back on its pill; a click outside closes it.
 * After a choice the focus is back on the pill and the line under the title
 * says what happened, in the route's own words ("Status changed to Closed.",
 * "Assigned to you."). The server decides everything, who may be assigned
 * and what a status change means, and the page is refreshed from it.
 */

interface Choice {
  value: string;
  label: string;
  current: boolean;
}

interface PillPickerProps {
  /** "Status" or "Assign": the first word of the pill's name. */
  name: string;
  /** What the pill shows after the name: the status, or who has the ticket. */
  value: string;
  /** Show the name on the pill as well as saying it ("Assign: Jane Doe"), or only say it ("Status: Active" read, "Active" shown). */
  showName: boolean;
  tone: string;
  shortcut: "s" | "a";
  choices: readonly Choice[];
  matches(choice: Choice, typed: string): boolean;
  /** The text box's label, and the listbox's. */
  inputLabel: string;
  listLabel: string;
  hint: string;
  noMatch: string;
  busy: boolean;
  onChoose(choice: Choice): void;
}

function PillPicker(props: PillPickerProps) {
  const id = useId();
  const popupId = `${id}-popup`;
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  // Each option's id is its place in the whole list, not in the filtered
  // one, so the id moves with the highlight: Safari tells VoiceOver about a
  // new highlight only when `aria-activedescendant` itself changes, and an id
  // by filtered place left the top match always "-option-0" — typing "sa"
  // after "s" moved the highlight to another admin without a word.
  const optionId = (choice: Choice) => `${id}-option-${props.choices.indexOf(choice)}`;

  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const filtered = props.choices.filter((choice) => props.matches(choice, typed));
  const nothingMatches = typed.trim() !== "" && filtered.length === 0;
  const activeChoice = active >= 0 ? filtered[active] : undefined;
  const activeId = activeChoice === undefined ? undefined : optionId(activeChoice);

  function openPicker(): void {
    if (open) {
      input.current?.focus();
      return;
    }
    // Drawn and focused within the key press that asked for it, so the very
    // next letter typed lands in the filter, not on the page (where it could
    // be another shortcut).
    flushSync(() => {
      setTyped("");
      setActive(-1);
      setOpen(true);
    });
    input.current?.focus();
  }

  function close(focusPill: boolean): void {
    setOpen(false);
    setTyped("");
    setActive(-1);
    if (focusPill) pill.current?.focus();
  }

  // The hotkey, and Escape pressed anywhere else.
  const shortcut = props.shortcut;
  useEffect(
    () =>
      onDesk((event) => {
        if (event.type === "open" && event.target === shortcut) openPicker();
        if (event.type === "escape") close(false);
      }),
    // openPicker and close read only refs and setters, apart from `open`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shortcut, open],
  );

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (open && activeId !== undefined)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId]);

  function choose(choice: Choice | undefined): void {
    if (choice === undefined) return;
    close(true);
    props.onChoose(choice);
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>): void {
    const count = filtered.length;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (count > 0) setActive(active < 0 ? 0 : (active + 1) % count);
        break;
      case "ArrowUp":
        event.preventDefault();
        if (count > 0) setActive(active < 0 ? count - 1 : (active - 1 + count) % count);
        break;
      case "Enter":
        // Nothing highlighted (nothing typed, or nothing matches): nothing happens.
        event.preventDefault();
        if (active >= 0) choose(filtered[active]);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case "Tab":
        event.preventDefault();
        close(true);
        break;
    }
  }

  const said = `${props.name}: ${props.value}`;
  return (
    <div className="ticket-picker" ref={root} data-open={open || undefined}>
      <button
        ref={pill}
        type="button"
        className="ticket-pill"
        data-tone={props.tone}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        aria-keyshortcuts={props.shortcut}
        aria-busy={props.busy || undefined}
        onClick={() => (open ? close(false) : openPicker())}
      >
        {props.showName ? (
          <span>{said}</span>
        ) : (
          <>
            <span className="admin-sr">{props.name}: </span>
            <span>{props.value}</span>
          </>
        )}
        {props.busy ? <span className="ticket-pill__busy"> (saving)</span> : null}
        <span className="ticket-pill__caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div id={popupId} className="ticket-picker__popup">
          <label htmlFor={inputId} className="ticket-picker__label">
            {props.inputLabel}
          </label>
          <input
            ref={input}
            id={inputId}
            className="field ticket-picker__input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            aria-describedby={hintId}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => {
              const next = event.target.value;
              setTyped(next);
              setActive(
                firstActive(
                  next,
                  props.choices.filter((choice) => props.matches(choice, next)).length,
                ),
              );
            }}
            onKeyDown={onInputKey}
          />
          <p id={hintId} className="small ticket-picker__hint">
            {props.hint}
          </p>
          <div
            id={listId}
            role="listbox"
            aria-label={props.listLabel}
            className="ticket-picker__list"
          >
            {filtered.map((choice, index) => (
              // The focus and the keys stay in the field, which names the option it is on.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
              <div
                key={choice.value === "" ? "(none)" : choice.value}
                id={optionId(choice)}
                role="option"
                aria-selected={index === active}
                data-current={choice.current || undefined}
                className="ticket-picker__option"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(choice)}
              >
                {choice.label}
                {choice.current ? <span className="ticket-picker__current"> (current)</span> : null}
              </div>
            ))}
          </div>
          <p className="small ticket-picker__status" role="status">
            {nothingMatches ? props.noMatch : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export interface TicketPillsProps {
  /** The ticket's id: its number may be another ticket's by the time a request is sent. */
  ticketId: string;
  status: TicketStatus;
  assignee: { key: string; name: string } | null;
  /** The admins the ticket can be given to (`activeSupportAdmins`), the Super Admin first. */
  admins: readonly AdminOption[];
  /** The role answers tickets, and this one can be changed (it is not in Spam). */
  canChange: boolean;
}

/** Chosen again on a page that was behind: somebody had already done it. */
const alreadyStatus = (status: TicketStatus) => `The status is already ${STATUS_LABEL[status]}.`;

const alreadyAssigned = (assignee: { name: string } | null) =>
  assignee === null
    ? "The ticket is already unassigned."
    : `The ticket is already assigned to ${assignee.name}.`;

export function TicketPills({ ticketId, status, assignee, admins, canChange }: TicketPillsProps) {
  const [shownStatus, setShownStatus] = useState<TicketStatus>(status);
  const [shownAssignee, setShownAssignee] = useState(assignee);
  // Each pill has its own request in flight: a status change never blocks an
  // assignment, and a second choice on a busy pill is told to wait.
  const [statusBusy, setStatusBusy] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const statusInFlight = useRef(false);
  const assignInFlight = useRef(false);

  // The server's answer wins once the page is refreshed.
  useEffect(() => setShownStatus(status), [status]);
  const assigneeKey = assignee?.key ?? null;
  const assigneeName = assignee?.name ?? null;
  useEffect(
    () =>
      setShownAssignee(
        assigneeKey === null ? null : { key: assigneeKey, name: assigneeName ?? "" },
      ),
    [assigneeKey, assigneeName],
  );

  async function setStatus(value: string): Promise<void> {
    if (!(TICKET_STATUSES as readonly string[]).includes(value)) return;
    const wanted = value as TicketStatus;
    if (wanted === shownStatus) {
      announce(alreadyStatus(wanted), "status");
      return;
    }
    if (statusInFlight.current) {
      announce("Wait for the status change to finish, then try again.", "status");
      return;
    }
    statusInFlight.current = true;
    setStatusBusy(true);
    try {
      const reply = await deskRequest(ticketApi(ticketId, "/status"), { body: { status: wanted } });
      if (reply !== null && reply.ok) {
        setShownStatus(wanted);
        announce(
          field(reply, "done") === "unchanged"
            ? alreadyStatus(wanted)
            : (field(reply, "message") ?? `Status changed to ${STATUS_LABEL[wanted]}.`),
          "status",
          { changed: true },
        );
      } else {
        announce(failureSentence(reply), "alert");
      }
    } finally {
      statusInFlight.current = false;
      setStatusBusy(false);
    }
  }

  async function assign(id: string): Promise<void> {
    if (id === (shownAssignee?.key ?? "")) {
      announce(alreadyAssigned(shownAssignee), "status");
      return;
    }
    if (assignInFlight.current) {
      announce("Wait for the assignment to finish, then try again.", "status");
      return;
    }
    assignInFlight.current = true;
    setAssignBusy(true);
    try {
      const reply = await deskRequest(ticketApi(ticketId, "/assign"), { body: { assignee: id } });
      if (reply !== null && reply.ok) {
        const answered = reply.data?.["assignee"] as { id?: unknown; name?: unknown } | null;
        const now =
          typeof answered?.id === "string"
            ? { key: answered.id, name: String(answered.name ?? "") }
            : null;
        setShownAssignee(now);
        announce(
          field(reply, "done") === "unchanged"
            ? alreadyAssigned(now)
            : (field(reply, "message") ??
                (now === null ? "Unassigned." : `Assigned to ${now.name}.`)),
          "status",
          { changed: true },
        );
      } else {
        announce(failureSentence(reply), "alert");
      }
    } finally {
      assignInFlight.current = false;
      setAssignBusy(false);
    }
  }

  const statusChoices: Choice[] = TICKET_STATUSES.map((value) => ({
    value,
    label: STATUS_LABEL[value],
    current: value === shownStatus,
  }));
  const assignChoices: Choice[] = [
    { value: "", label: "Unassigned", current: shownAssignee === null },
    ...admins.map((admin) => ({
      value: admin.id,
      label: admin.name,
      current: admin.id === shownAssignee?.key,
    })),
  ];

  const assignValue = shownAssignee === null ? "Unassigned" : shownAssignee.name;
  return (
    <div className="ticket-pills">
      {canChange ? (
        <PillPicker
          name="Assign"
          value={assignValue}
          showName
          tone="assign"
          shortcut="a"
          choices={assignChoices}
          matches={(choice, typed) => matchesName(choice.label, typed)}
          inputLabel="Assign to"
          listLabel="Admins"
          hint="Type a name to filter, then press Enter. Escape closes."
          noMatch="No admin matches that name."
          busy={assignBusy}
          onChoose={(choice) => void assign(choice.value)}
        />
      ) : (
        <span className="ticket-pill" data-tone="assign" data-static>
          Assign: {assignValue}
        </span>
      )}
      {canChange ? (
        <PillPicker
          name="Status"
          value={STATUS_LABEL[shownStatus]}
          showName={false}
          tone={shownStatus}
          shortcut="s"
          choices={statusChoices}
          matches={(choice, typed) => matchesStatus(choice.label, typed)}
          inputLabel="Set the status"
          listLabel="Statuses"
          hint="Type a, e or c, then press Enter. Escape closes."
          noMatch="No status starts with that."
          busy={statusBusy}
          onChoose={(choice) => void setStatus(choice.value)}
        />
      ) : (
        <span className="ticket-pill" data-tone={shownStatus} data-static>
          <span className="admin-sr">Status: </span>
          {STATUS_LABEL[shownStatus]}
        </span>
      )}
    </div>
  );
}
