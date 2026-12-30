"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { refreshConsole } from "@/components/admin/console-refresh";

import { emitDesk, onDesk } from "./desk-events";
import { singleKeysOn } from "./Shortcuts";
import { hotkeyFor } from "./ticket-text";

/**
 * The ticket page's keyboard and refresh, drawing nothing.
 *
 * Keys: `s` opens the status picker, `a` the
 * Assign picker, `r` the reply composer, `n` the note composer — only when
 * no modifier key is held and the focus is not in a text field, a list or a
 * menu, and never while a dialog is open (`hotkeyFor`). A key a control
 * already handled (`defaultPrevented`) is left alone, and the default is
 * prevented only when a shortcut actually fires. Escape closes any open
 * picker or menu that did not close itself. The four letters can be turned
 * off in the Keyboard shortcuts list (`singleKeysOn`), for anyone a stray
 * letter would move away from where they were reading; Escape always works.
 *
 * Listening on `window`, so every control's own key handling (React's, on
 * the document) has run first.
 *
 * Refresh: when an action changed the ticket, the Server Components are
 * fetched again (`refreshConsole(router)`), which keeps every client component's
 * state — an open composer keeps its text. If that refresh cannot be shown,
 * the page is never loaded again in full (`reload: false`): the outcome line
 * says it is behind instead (`stale`).
 */
export function TicketHotkeys() {
  const router = useRouter();

  useEffect(
    () =>
      onDesk((event) => {
        if (event.type !== "changed") return;
        // Never a full reload: it would throw away a draft, a note being
        // edited or a Send again offer, and even with nothing unsaved it
        // would send VoiceOver back to the top of the page with the outcome
        // line empty. The outcome line says the page is behind instead.
        refreshConsole(router, { reload: false, onStuck: () => emitDesk({ type: "stale" }) });
      }),
    [router],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        if (!event.defaultPrevented) emitDesk({ type: "escape" });
        return;
      }
      // Read at every key press, so the switch in the shortcuts list counts at once.
      if (!singleKeysOn()) return;
      const target = event.target instanceof Element ? event.target : document.activeElement;
      const key = hotkeyFor(event, target, document.querySelector("dialog[open]") !== null);
      if (key === null) return;
      event.preventDefault();
      emitDesk({ type: "open", target: key });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return null;
}
