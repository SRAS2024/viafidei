import type { Hotkey } from "./types";

/**
 * How the ticket page's client components talk to each other without a
 * shared React context: a single DOM event on `window`.
 *
 * - `open` — a hotkey asked for the status or Assign picker, or the reply or
 *   note composer (`TicketHotkeys` sends it; `TicketPills` and
 *   `TicketComposer` answer it).
 * - `escape` — Escape was pressed outside any control that handles it: every
 *   open picker and menu closes.
 * - `outcome` — what an action ended with, for the one outcome line under
 *   the title (`DeskOutcome`): a `role="status"` sentence or a
 *   `role="alert"` refusal, and whether the focus should move to it (when
 *   the control that acted has gone, so the focus is never lost).
 * - `changed` — the ticket changed on the server: `TicketHotkeys` refreshes
 *   the page's Server Components (the conversation, the pills, the sidebar).
 * - `stale` — that refresh could not be shown (`refreshConsole`'s
 *   `onStuck`; the ticket page is never loaded again by itself): the
 *   outcome line says so, beside whatever it already said, and asks for a
 *   save first when something on the page is unsaved.
 *
 * Kept as plain DOM events so the leaf components (a note's menu, Send
 * again) need no context provider and no router. Every listener checks the
 * shape before acting.
 */

export type DeskEvent =
  | { type: "open"; target: Hotkey }
  | { type: "escape" }
  | {
      type: "outcome";
      message: string;
      tone: "status" | "alert";
      focus: boolean;
      /** A reply that was saved but not emailed: the outcome line offers Send again for it. */
      retry?: { ticketId: string; itemId: string };
    }
  | { type: "changed" }
  | { type: "stale" };

const EVENT_NAME = "viafidei:support-ticket";

function isDeskEvent(value: unknown): value is DeskEvent {
  if (value === null || typeof value !== "object") return false;
  const type = (value as { type?: unknown }).type;
  switch (type) {
    case "open": {
      const target = (value as { target?: unknown }).target;
      return target === "s" || target === "a" || target === "r" || target === "n";
    }
    case "escape":
    case "changed":
    case "stale":
      return true;
    case "outcome": {
      const outcome = value as { message?: unknown; tone?: unknown };
      return (
        typeof outcome.message === "string" &&
        (outcome.tone === "status" || outcome.tone === "alert")
      );
    }
    default:
      return false;
  }
}

export function emitDesk(event: DeskEvent): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: event }));
}

/** Listen; returns the function that stops listening (for a `useEffect` cleanup). */
export function onDesk(handler: (event: DeskEvent) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const detail: unknown = (event as CustomEvent<unknown>).detail;
    if (isDeskEvent(detail)) handler(detail);
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

/** Say what happened, and refresh the page when the ticket changed. */
export function announce(
  message: string,
  tone: "status" | "alert",
  options: {
    focus?: boolean;
    changed?: boolean;
    retry?: { ticketId: string; itemId: string };
  } = {},
): void {
  emitDesk({
    type: "outcome",
    message,
    tone,
    focus: options.focus === true,
    ...(options.retry === undefined ? {} : { retry: options.retry }),
  });
  if (options.changed === true) emitDesk({ type: "changed" });
}
