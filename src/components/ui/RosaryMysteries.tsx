"use client";

import { useState } from "react";

import {
  ROSARY_MYSTERY_SETS,
  daysForMysterySet,
  mysterySet,
  mysterySetForWeekday,
  type MysterySetKey,
} from "@/lib/content-shared/rosary";
import { markEnglish } from "@/lib/translation/page-language";

import { PrayAlongButton } from "@/components/pray-along/PrayAlongButton";
import { getPlayerState, stopPrayAlong } from "@/components/pray-along/player";

import { FilterChips } from "./FilterChips";
import { useLocalToday, useVisitDay } from "./useLocalToday";

/** Noon on that date, by the device's clock, which no clock change moves to another day. */
function atNoon(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00`);
}

function setForDay(isoDate: string): MysterySetKey {
  return mysterySetForWeekday(atNoon(isoDate).getDay());
}

/**
 * The Rosary's four mystery sets with an auto-by-weekday default.
 *
 * The visitor's weekday is read only after mount, so the server and client
 * first render identically (no hydration mismatch across timezones / the
 * midnight boundary). Once mounted, the set for today's weekday — in the
 * visitor's own timezone — is selected and marked "Today"; the visitor can
 * switch to any other set. The picker is the site's filter chips, selected in
 * blue. A mystery's fruit and reading are facts, so they are set as plain text.
 * The set's name is live, so a screen reader hears which set has come up.
 *
 * What "today" says moves with the day. The set on show does not move at midnight
 * under someone praying from it: it moves when the visitor comes back to the tab, and
 * not at all once they have chosen one for themselves.
 */
export function RosaryMysteries({
  todayChip = "{label} (today)",
  locale,
  prayAlongSlug,
}: {
  /** The chip of today's set, in the reader's language: "{label} (today)". */
  todayChip?: string;
  /** The page's language. The mysteries are named in English in every one, and marked so. */
  locale?: string;
  /**
   * The guide whose Rosary the pray-along button at the top right prays: the whole
   * Rosary on the set shown, following the chips. Omitted, there is no button.
   */
  prayAlongSlug?: string;
}) {
  const today = useLocalToday();
  const visitDay = useVisitDay();
  const [picked, setPicked] = useState<MysterySetKey | null>(null);

  const todaySet = today ? setForDay(today) : null;
  const selected = picked ?? (visitDay ? setForDay(visitDay) : todaySet);
  const active = selected ? mysterySet(selected) : null;
  const english = markEnglish(locale);

  return (
    <section className="vf-detail-section vf-mysteries">
      <div className="vf-mysteries-head" id="rosary-pray-along" data-jump-control>
        <h2 id="rosary-mysteries" tabIndex={-1} className="vf-subhead" lang={english}>
          The Mysteries of the Rosary
        </h2>
        {prayAlongSlug && active ? (
          // Top right, praying the set on show; choosing another set re-targets it.
          <PrayAlongButton
            target={{ kind: "guide", slug: prayAlongSlug, set: active.key }}
            title={`The Holy Rosary, ${active.label}`}
          />
        ) : prayAlongSlug ? (
          // The button's room until the day is known, so the heading wraps as it will.
          <span className="vf-pray-along" aria-hidden="true">
            <span className="vf-btn vf-btn-sm vf-pray-along-button vf-skeleton-control" />
          </span>
        ) : null}
      </div>
      {today && todaySet ? (
        <p className="vf-detail-note" lang={english}>
          Today ({atNoon(today).toLocaleDateString("en-US", { weekday: "long" })}) the{" "}
          {mysterySet(todaySet).label} are prayed.
        </p>
      ) : (
        // A line of the middle length holds its room until the day is known (the seven
        // run from 47 to 52 letters; the longest would leave most days a line short).
        <p className="vf-detail-note" aria-hidden="true" lang={english}>
          <span className="vf-skeleton-text">
            Today (Friday) the Sorrowful Mysteries are prayed.
          </span>
        </p>
      )}

      <FilterChips
        ariaLabel="Mystery set"
        lang={english}
        items={ROSARY_MYSTERY_SETS.map((set) => {
          const name = set.label.replace(" Mysteries", "");
          return {
            key: set.key,
            // Words alone, since a chip's label is one string and a voice would read a dot.
            label: set.key === todaySet ? todayChip.replace("{label}", name) : name,
          };
        })}
        activeKey={selected ?? ""}
        onSelect={(key) => {
          // A Rosary under way on another set stops: the button now prays the new one.
          const player = getPlayerState();
          if (
            prayAlongSlug &&
            player.targetId?.startsWith(`guide:${prayAlongSlug}:`) &&
            ["loading", "playing", "paused", "waiting"].includes(player.status)
          ) {
            stopPrayAlong();
          }
          setPicked(key as MysterySetKey);
        }}
        collapseAfter={ROSARY_MYSTERY_SETS.length}
        // The four sets fill the column evenly, so that none is left alone on a row.
        // How many go across is the column's to say, in the stylesheet: it follows
        // the reader's text size, as the window's width would not.
        className="vf-mysteries-picker !grid"
      />

      {active ? (
        <>
          <div aria-live="polite" lang={english}>
            <h3 className="vf-subhead-sm">{active.label}</h3>
            <p className="vf-detail-meta">Prayed on {daysForMysterySet(active.key)}</p>
          </div>
          {/* VoiceOver stops calling a list a list once its markers are gone. */}
          <ol role="list" className="vf-steps" lang={english}>
            {active.mysteries.map((m, i) => (
              <li key={m.name} className="vf-step">
                <span aria-hidden="true" className="vf-step-number">
                  {i + 1}
                </span>
                <h4 className="vf-step-title text-ink">
                  <span className="sr-only">{`Mystery ${i + 1}: `}</span>
                  {m.name}
                </h4>
                <div className="vf-step-body vf-mystery-facts">
                  <p>Fruit: {m.fruit}</p>
                  <p>
                    Meditation reading: <span translate="no">{m.scripture}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <MysteriesPlaceholder lang={english} />
      )}
    </section>
  );
}

/**
 * The room a set's five mysteries take, held while the visitor's day is unknown (the
 * server's render and the first one in the browser): one set's own words, drawn as
 * placeholder bars, in the finished block's classes. Without it the five appeared only once the page had
 * woken, and everything under them (the prayers, the footer) dropped by some 700px,
 * which a reader sent straight to "Prayer texts" saw as the page running away.
 */
function MysteriesPlaceholder({ lang }: { lang?: string }) {
  const set = mysterySet("sorrowful");
  return (
    <div aria-hidden="true" data-testid="mysteries-placeholder" lang={lang}>
      <div>
        <p className="vf-subhead-sm font-display font-medium tracking-[-0.005em] text-ink">
          <span className="vf-skeleton-text">{set.label}</span>
        </p>
        <p className="vf-detail-meta">
          <span className="vf-skeleton-text">Prayed on {daysForMysterySet(set.key)}</span>
        </p>
      </div>
      <div className="vf-steps">
        {set.mysteries.map((m, i) => (
          <div key={m.name} className="vf-step">
            <span className="vf-step-number">
              <span className="vf-skeleton-text">{i + 1}</span>
            </span>
            <p className="vf-step-title font-display font-medium tracking-[-0.005em] text-ink">
              <span className="vf-skeleton-text">{m.name}</span>
            </p>
            <div className="vf-step-body vf-mystery-facts">
              <p>
                <span className="vf-skeleton-text">Fruit: {m.fruit}</span>
              </p>
              <p>
                <span className="vf-skeleton-text">Meditation reading: {m.scripture}</span>
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
