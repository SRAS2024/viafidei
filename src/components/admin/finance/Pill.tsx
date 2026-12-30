import type { ReactNode } from "react";

/**
 * How much ink a status spends: an outline for one that needs nothing, a filled pill for one
 * that has left the normal path. The word is always there; the weight only repeats it.
 */
export type Tone = "quiet" | "firm" | "strong" | "filled" | "done";

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="admin__pill" data-tone={tone}>
      {children}
    </span>
  );
}
