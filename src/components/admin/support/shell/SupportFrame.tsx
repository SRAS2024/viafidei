import type { ReactNode } from "react";

import { AvailabilityControl } from "./AvailabilityControl";
import type { SupportCounts } from "./model";
import { SupportNav } from "./SupportNav";
import { SupportSearch } from "./SupportSearch";

export interface SupportFrameProps {
  /** Queue, Mine and Escalated counts; null when they could not be read (then none is shown, never a zero that is not true). */
  counts: SupportCounts | null;
  /** Whether the role answers tickets, and so has the Availability switch at all. */
  canSetAvailability: boolean;
  /** The admin's Availability; null when it could not be read. */
  available: boolean | null;
  children: ReactNode;
}

/**
 * The Support area's frame, drawn by `app/admin/support/layout.tsx` around every page in it:
 * the Support sidebar down the left (`AdminShell` leaves the console's own out for every path
 * under /admin/support), the search and the Availability switch above, and the page.
 *
 * In reading order the sidebar comes first, then the search and the switch, then the page, whose
 * own `h1` names it. A div and not a `<main>`: the site's root layout already has the one main
 * landmark around all of this.
 */
export function SupportFrame({
  counts,
  canSetAvailability,
  available,
  children,
}: SupportFrameProps) {
  return (
    <div className="desk">
      <SupportNav counts={counts} />
      <div className="desk__bar">
        <SupportSearch />
        {!canSetAvailability ? null : available === null ? (
          <p className="small desk__bar-note">
            Availability could not be read just now. Reload the page to try again.
          </p>
        ) : (
          <AvailabilityControl initial={available} />
        )}
      </div>
      {/*
       * Where the console's "Skip to page content" lands in the Support area: past the Support
       * sidebar and the switch, on the list or the ticket. `AdminShell` gives up the id here,
       * so it is on the page once.
       */}
      <div className="desk__main" id="admin-content" tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}
