"use client";

import { useId, useState, type ReactNode } from "react";
import type { NewerVersionLabels } from "./change-labels";
import { LandingNotice, type Notice } from "./LandingNotice";

/**
 * What a form's words have met at Save, and what is said of it. `newer` is null where there is
 * no such version to look at: what was to be changed has been deleted.
 */
export type Met<T extends { updatedAt: string }> = Notice & { newer: T | null };

/**
 * Said in a form whose words met a newer version: that one was not replaced, and these are
 * still in the form. Their writer can keep them in the way `keep` says, or look at the newer
 * version, and who has seen it may save over it (`onLook`: the form now writes on that one).
 */
export function NewerVersion({
  met,
  keep,
  onLook,
  labels,
  children,
}: {
  met: Met<{ updatedAt: string }> | null;
  keep: { label: string; onPress: () => void; disabled: boolean; busy: boolean };
  onLook: () => void;
  labels: NewerVersionLabels;
  /** The words of the newer version. */
  children: ReactNode;
}) {
  const id = useId();
  // By its time: another one that comes later has not been looked at yet.
  const [lookedAt, setLookedAt] = useState<string | null>(null);
  const version = met?.newer?.updatedAt ?? null;
  const shown = version !== null && lookedAt === version;

  return (
    <div className={met ? undefined : "sr-only"}>
      <LandingNotice notice={met} className="mb-3" />
      {met ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="vf-btn vf-btn-ghost"
            disabled={keep.disabled}
            aria-disabled={keep.busy}
            onClick={keep.onPress}
          >
            {keep.label}
          </button>
          {version ? (
            <button
              type="button"
              className="vf-btn vf-btn-ghost"
              aria-expanded={shown}
              aria-controls={id}
              onClick={() => {
                setLookedAt(shown ? null : version);
                if (!shown) onLook();
              }}
            >
              {labels.look}
            </button>
          ) : null}
        </div>
      ) : null}
      <div id={id}>
        {shown ? (
          // An entry can be as long as a booklet, and Save comes after it: it scrolls by itself,
          // with the keyboard too.
          <section
            aria-labelledby={`${id}-heading`}
            tabIndex={0}
            className="mt-4 max-h-96 overflow-y-auto border-t border-[color:var(--rule)] pt-3"
          >
            <h3 id={`${id}-heading`} className="vf-eyebrow">
              {labels.heading}
            </h3>
            <p className="vf-fineprint mt-1">{labels.saveReplaces}</p>
            {children}
          </section>
        ) : null}
      </div>
    </div>
  );
}
