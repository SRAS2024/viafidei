"use client";

import type { MouseEvent } from "react";

export interface JumpLink {
  /** The id of the element the link brings into view and focuses. */
  targetId: string;
  label: string;
}

/**
 * Compact in-page links near the top of a long guide ("Instructions · Prayer texts ·
 * Mysteries · Pray along"). Each is an ordinary `#id` link, so it works without script
 * and keeps the address shareable; with script, following it also moves keyboard and
 * VoiceOver focus to what it names, not only the scroll position. A target that holds a
 * control (`data-jump-control`, the pray-along button) gives the focus to that control,
 * so the next press plays; any other target takes the focus itself (tabIndex -1).
 * Scrolling follows the page's own scroll behaviour, which Reduce Motion turns off.
 */
export function JumpLinks({ label, links }: { label: string; links: readonly JumpLink[] }) {
  if (links.length === 0) return null;

  const follow = (event: MouseEvent<HTMLAnchorElement>, targetId: string) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const target = document.getElementById(targetId);
    if (!target) return;
    event.preventDefault();
    const control = target.hasAttribute("data-jump-control")
      ? target.querySelector<HTMLElement>("button:not([disabled]), a[href]")
      : null;
    const focusable = control ?? target;
    if (!control && !focusable.hasAttribute("tabindex")) focusable.setAttribute("tabindex", "-1");
    focusable.scrollIntoView({ block: control ? "center" : "start" });
    focusable.focus({ preventScroll: true });
    if (window.location.hash !== `#${targetId}`) {
      window.history.replaceState(window.history.state, "", `#${targetId}`);
    }
  };

  return (
    <nav aria-label={label} className="vf-jump-links">
      <ul role="list">
        {links.map((link) => (
          <li key={link.targetId}>
            <a
              href={`#${link.targetId}`}
              className="vf-jump-link"
              onClick={(event) => follow(event, link.targetId)}
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
