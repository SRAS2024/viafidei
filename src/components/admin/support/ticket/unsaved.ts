"use client";

import { useEffect } from "react";

import type { AttachmentProp, ComposerKind } from "./types";

/**
 * Work on the ticket page that the server does not have yet — a reply or a
 * note being written, a note being edited — and what keeps it from being
 * thrown away by leaving the page.
 *
 * - Anything holding such work carries `data-unsaved`
 *   (`UNSAVED_ATTRIBUTE` in `console-refresh.ts`), so the console never
 *   reloads the page out from under it.
 * - `useLeaveGuard` asks the browser to confirm before the page is unloaded
 *   (`beforeunload`: a plain link, Sign out, closing the tab), which the
 *   browser reads out itself. With `confirmLinks` it also asks, with that
 *   sentence, before a link inside the console moves to another page —
 *   which `beforeunload` does not see when the link is a client-side one.
 *
 * The composer adds to this by saving the draft itself when the page goes
 * away (`Composer.tsx`), so a reply typed and left is kept rather than asked
 * about twice.
 */

const KINDS: readonly ComposerKind[] = ["reply", "note"];

/** The kinds whose text differs from what the server holds for them. */
export function unsavedKinds(
  bodies: Readonly<Record<ComposerKind, string>>,
  saved: Readonly<Record<ComposerKind, string>>,
): ComposerKind[] {
  return KINDS.filter((kind) => bodies[kind] !== saved[kind]);
}

/** A list of files with `added` joined on, each file once (by id), in the order they came. */
export function withFiles(
  current: readonly AttachmentProp[],
  added: readonly AttachmentProp[],
): AttachmentProp[] {
  const seen = new Set(current.map((file) => file.id));
  return [...current, ...added.filter((file) => !seen.has(file.id) && seen.add(file.id))];
}

/** The parts of a click that decide whether it leaves the page through a link. */
export interface ClickLike {
  defaultPrevented: boolean;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target: EventTarget | null;
}

interface AnchorLike {
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
}

/**
 * Whether a click follows a link to another page of this site in this tab —
 * the one way of leaving that `beforeunload` does not catch (a client-side
 * link). A click already handled, a modified click (a new tab or window), a
 * link opening elsewhere or downloading, another site (the browser's own
 * `beforeunload` asks for that) and a jump within this page are not.
 */
export function leavesThroughLink(
  event: ClickLike,
  here: { href: string; origin: string },
): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const target = event.target as { closest?: (selector: string) => AnchorLike | null } | null;
  const link = typeof target?.closest === "function" ? target.closest("a[href]") : null;
  if (link === null) return false;
  const opens = link.getAttribute("target");
  if ((opens !== null && opens !== "" && opens !== "_self") || link.hasAttribute("download"))
    return false;
  let to: URL;
  let from: URL;
  try {
    to = new URL(link.getAttribute("href") ?? "", here.href);
    from = new URL(here.href);
  } catch {
    return false;
  }
  if (to.origin !== here.origin) return false;
  return !(to.pathname === from.pathname && to.search === from.search);
}

/**
 * While `active`, ask before the page is left: the browser's own question on
 * unload, and — with `confirmLinks` — this sentence before a link inside the
 * site is followed (`window.confirm`, which VoiceOver reads and answers like
 * any dialog). Answering "OK" to the link question lets the page go without
 * asking a second time.
 */
export function useLeaveGuard(active: boolean, confirmLinks?: string): void {
  useEffect(() => {
    if (!active) return;
    let agreed = false;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (agreed) return;
      event.preventDefault();
      // Older Safari and Chrome ask only when this is set.
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      if (confirmLinks === undefined || !leavesThroughLink(event, window.location)) return;
      if (window.confirm(confirmLinks)) {
        agreed = true;
        return;
      }
      // Stay: neither the browser nor the client-side router follows the link.
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    // Capture, on the window: before React's own handlers on the document.
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [active, confirmLinks]);
}
