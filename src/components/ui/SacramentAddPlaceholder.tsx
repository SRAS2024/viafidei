"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The place of a sacrament's add control (SacramentAdd) while its page loads. A page's
 * loading placeholder is the same for every page of /sacraments/<slug>, and the control's
 * words are the sacrament's own ("Baptism", "Received Anointing of the Sick"), so the address
 * says which words' room to hold: the control's classes and its words, unseen, after the room
 * of its drawn mark, so it is the very size of the control that takes its place, at any text
 * size and in any language, and wraps where the control will. Any other page of this kind
 * keeps Save, and so does its placeholder (`children`).
 *
 * Hidden from a screen reader with the rest of the row (DetailLoadingSkeleton).
 */
export function SacramentAddPlaceholder({
  words,
  children,
}: {
  /** The drawn words of each of the seven sacraments' add controls, by the page's slug. */
  words: Readonly<Record<string, string>>;
  /** The placeholder of the button any other page shows (Save). */
  children: ReactNode;
}) {
  const slug = usePathname()?.split("/").filter(Boolean).pop() ?? "";
  if (!Object.hasOwn(words, slug)) return <>{children}</>;
  return (
    <div className="vf-skeleton-add">
      <span className="vf-btn vf-btn-sm vf-skeleton-control">
        <span className="vf-skeleton-add-words">
          <span className="vf-skeleton-add-glyph" />
          <span className="invisible">{words[slug]}</span>
        </span>
      </span>
    </div>
  );
}
