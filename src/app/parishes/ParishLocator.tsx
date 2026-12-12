"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { ListControls } from "@/components/ui/ListSearch";
import { PaginatedGrid } from "@/components/ui/PaginatedGrid";
import { ParishCard } from "@/components/ui/ParishCard";
import { OSM_ATTRIBUTION } from "@/lib/content-shared/parish-confirmed";
import {
  formatDistanceAway,
  formatRadius,
  navigatorLocales,
  parishDistanceMiles,
  resolveDistanceDisplay,
  type DistanceDisplay,
} from "@/lib/content-shared/distance";
import {
  COARSE_FIX,
  GEO_PERMISSION_DENIED,
  GEO_TIMEOUT,
  PRECISE_FIX,
  detectLocationPlatform,
  isRetryableGeoError,
  readGeolocationPermission,
  type LocationPlatform,
  type NavigatorLike,
} from "@/lib/content-shared/geolocation";
import type { ParishListItem } from "@/lib/data/published";
import { fill } from "@/lib/i18n/fill";
import { pluralCategory } from "@/lib/i18n/plural";

import { stillAt } from "../profile/still-at";
import type { LocatorLabels } from "./locator-labels";

/** What the button asks for first; the API widens from here on its own. */
const REQUESTED_RADIUS_MILES = 50;

/** Whole rows at two columns and at three. */
const FULL_ROWS = 6;

type Located = {
  kind: "located";
  /** The nearest, as many as have been asked for. */
  items: ParishListItem[];
  /** How many there are within the radius that answered. */
  total: number;
  /** Where the next ones begin; null when there are none. */
  nextAt: number | null;
  more: "idle" | "loading" | "failed";
  /** The card, by its place, that focus goes to: the first of those just added. */
  landOn: { card: number } | null;
  /** The visitor's own fix, kept only to label distances in this render. */
  origin: { latitude: number; longitude: number };
  /**
   * Units and wording, decided once from the site language and the browser's
   * own language list: metric outside English, and miles only for US English.
   */
  display: DistanceDisplay;
  requestedRadiusMiles: number;
  /** The radius that actually answered; null when the search was unlimited. */
  radiusMiles: number | null;
  widened: boolean;
};

/** Why the last tap did not end in a list of nearby parishes. */
type Problem =
  | "blocked"
  | "notShared"
  | "timeout"
  | "unavailable"
  | "unsupported"
  | "insecure"
  | "lookupFailed";

type LocateState =
  // `restoredTotal`: the directory came back at the visitor's own request, at this size.
  | { kind: "idle"; restoredTotal?: number }
  | { kind: "locating" }
  | Located
  | { kind: "problem"; problem: Problem; platform: LocationPlatform };

/**
 * Problems another tap can fix, so they get a Try again button. A browser with
 * no geolocation, or a page on plain http, will refuse every time.
 */
const RETRYABLE: ReadonlySet<Problem> = new Set<Problem>([
  "blocked",
  "notShared",
  "timeout",
  "unavailable",
  "lookupFailed",
]);

function problemMessage(problem: Problem, labels: LocatorLabels): string {
  switch (problem) {
    case "blocked":
      return labels.blocked;
    case "notShared":
      return labels.notShared;
    case "timeout":
      return labels.timeout;
    case "unsupported":
      return labels.unsupported;
    case "insecure":
      return labels.insecure;
    case "lookupFailed":
      return labels.lookupFailed;
    default:
      return labels.unavailable;
  }
}

/** Where location is switched back on, in the order worth checking. */
/** What /api/parishes/near answers. */
type NearAnswer = {
  items?: ParishListItem[];
  total?: number;
  offset?: number;
  hasMore?: boolean;
  requestedRadiusMiles?: number;
  radiusMiles?: number | null;
  widened?: boolean;
};

/** The nearest parishes, without the first `offset` of them. It throws when they do not come. */
async function lookUpNear(origin: Located["origin"], offset: number) {
  // Only a position rounded to about a kilometre leaves the device (Agreement section
  // 31(l)); the distances shown are still worked out here from the exact one.
  const sent = roundForLookup(origin);
  const res = await fetch(
    `/api/parishes/near?lat=${encodeURIComponent(sent.latitude)}&lng=${encodeURIComponent(
      sent.longitude,
    )}&radiusMiles=${REQUESTED_RADIUS_MILES}&offset=${offset}`,
  );
  if (!res.ok) throw new Error("near lookup failed");
  const data = (await res.json()) as NearAnswer;
  const items = data.items ?? [];
  return { ...data, items, nextAt: data.hasMore ? offset + items.length : null };
}

/** Those on the page. While there are more, none stands alone in the last row. */
function nearestShown({ items, nextAt }: Located): ParishListItem[] {
  if (nextAt === null || items.length < FULL_ROWS) return items;
  return items.slice(0, items.length - (items.length % FULL_ROWS));
}

/** A position rounded to 2 decimal places (about 1 km), as sent for a nearby lookup. */
export function roundForLookup(origin: { latitude: number; longitude: number }) {
  return {
    latitude: Math.round(origin.latitude * 100) / 100,
    longitude: Math.round(origin.longitude * 100) / 100,
  };
}

function stepsFor(platform: LocationPlatform, labels: LocatorLabels): string[] {
  const steps = labels.steps;
  switch (platform) {
    case "ios-safari":
      return [steps.iosSafariSettings, steps.iosSafariSite];
    case "ios-other":
      return [steps.iosOtherSettings];
    case "android":
      return [steps.androidSite, steps.androidDevice];
    case "mac-safari":
      return [steps.macSafariSite, steps.desktopDevice];
    default:
      return [steps.desktopSite, steps.desktopDevice];
  }
}

/**
 * What the visitor is told after a located search. Sparse coverage must never
 * present as a blank list: either the requested radius answered, or we say
 * plainly that it did not and that these are the nearest parishes instead.
 */
function locatedMessage(s: Located, near: LocatorLabels["near"]): string {
  if (s.items.length === 0) return near.none;
  const radius = (miles: number) =>
    formatRadius(miles, s.display.system, s.display.locale) ?? `${miles} mi`;
  const distance = radius(s.requestedRadiusMiles);
  if (!s.widened) return fill(near.within, { distance });
  if (s.radiusMiles === null) return fill(near.anywhere, { distance });
  return fill(near.widened, { distance, wider: radius(s.radiusMiles) });
}

/** A number in the site language's digits, so the server and the browser write it alike. */
const inDigits = (count: number, locale: string | undefined) =>
  count.toLocaleString(resolveDistanceDisplay(locale, []).locale);

/** "1,030 parishes in the directory.", in the plural form its number takes. */
function directorySizeText(total: number, locale: string | undefined, labels: LocatorLabels) {
  const forms = labels.directorySize;
  const text = forms[pluralCategory(locale, total)] ?? forms.other ?? "{count}";
  return fill(text, { count: inDigits(total, locale) });
}

/**
 * The parish directory page, with an optional "parishes near me" view.
 *
 * The component receives ONE page of the directory (a page of projected rows) —
 * it used to receive every published parish and sort the whole array in the
 * browser, which at the directory's 200,000-record goal is tens of megabytes
 * of client props per visitor. When the visitor grants location access the
 * fifty nearest parishes are fetched from `/api/parishes/near`, which does the
 * bounding-box + haversine work in SQL and widens the radius by itself when
 * nothing is close. A city has hundreds: "Show more", under the list, fetches the
 * next fifty, and focus goes on to the first of them. The coordinate is sent to
 * this site's own API and nowhere
 * else, is never written down, and is held in this component's state only for
 * as long as the "near me" view is on screen.
 *
 * Every tap of "Use my location" asks the device, from inside the tap itself:
 * iOS shows its Allow / Don't Allow sheet only for a request made during a
 * user gesture, and a device that already allows the site simply answers.
 * Nothing is remembered between taps — not an earlier refusal, not a stored
 * flag, not the Permissions API's opinion — because the visitor may have just
 * changed the setting, and a button that answers "denied" without asking is
 * exactly the failure this replaced. The Permissions API is read only after a
 * refusal, to say whether the browser has the site blocked or the device
 * simply did not share, followed by where this platform keeps the switch.
 *
 * The button sits in one control group with the page's search and filter, which
 * the server renders and passes in. Directly under them one spot in the page says
 * what the list is showing: the directory's size, then "Finding parishes near you…",
 * then the answer or what went wrong. A sighted reader sees one line change in place
 * while the cards below stay where they are, and a screen reader hears each thing the
 * button did. The size alone stays out of the live region when a filter or page link
 * changed it, because the router announces the page's new title for those, and the
 * two would be spoken over each other.
 */
export function ParishLocator({
  parishes,
  total,
  locale,
  awayTemplate,
  labels,
  empty,
  search,
  filter,
  pagination,
}: {
  parishes: ParishListItem[];
  total?: number;
  /** The site language (`vf_locale` cookie, else Accept-Language); English if absent. */
  locale?: string;
  /** The dictionary's `parishes.distanceAway` phrase in that language. */
  awayTemplate?: string;
  /** The control's words in that language (`parishLocatorLabels`). */
  labels: LocatorLabels;
  /** Shown in place of the directory when this page of it has no parishes. */
  empty?: ReactNode;
  /** The page's search field, the first of the control group. */
  search?: ReactNode;
  /** The page's filter. It keeps to the button's line whenever the row wraps. */
  filter?: ReactNode;
  /** The directory's page links. The nearest parishes are one list, so they go. */
  pagination?: ReactNode;
}) {
  const [state, setState] = useState<LocateState>({ kind: "idle" });
  // Each tap is a new attempt; an answer that arrives for an older one is dropped.
  const attemptRef = useRef(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const located = state.kind === "located" ? state : null;
  const problem = state.kind === "problem" ? state : null;
  const shown = located ? nearestShown(located) : parishes;

  const landOn = located?.landOn ?? null;
  useEffect(() => {
    // Not from something else the visitor has gone on to while the parishes were on their way.
    if (landOn === null || !stillAt(listRef.current)) return;
    const links = listRef.current?.querySelectorAll<HTMLElement>("a.vf-entry-link") ?? [];
    links[Math.min(landOn.card, links.length - 1)]?.focus();
  }, [landOn]);

  const locate = () => {
    const attempt = ++attemptRef.current;
    const isCurrent = () => attempt === attemptRef.current;
    const nav = typeof navigator === "undefined" ? undefined : navigator;
    const platform = detectLocationPlatform(nav as NavigatorLike | undefined);
    const fail = (reason: Problem) => setState({ kind: "problem", problem: reason, platform });

    // A page served over plain http is never given a position; say so rather
    // than blame a setting the visitor cannot find.
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      fail("insecure");
      return;
    }
    const geolocation: Geolocation | undefined = nav?.geolocation;
    if (!geolocation || typeof geolocation.getCurrentPosition !== "function") {
      fail("unsupported");
      return;
    }
    const device: Geolocation = geolocation;
    // Read once, here rather than at render: the component is server-rendered
    // too, and there is no navigator on the server to hydrate against.
    const display = resolveDistanceDisplay(locale, navigatorLocales(nav));
    setState({ kind: "locating" });

    const showNearby = async (pos: GeolocationPosition) => {
      const origin = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      try {
        const data = await lookUpNear(origin, 0);
        if (!isCurrent()) return;
        setState({
          kind: "located",
          items: data.items,
          total: data.total ?? data.items.length,
          nextAt: data.nextAt,
          more: "idle",
          landOn: null,
          origin,
          display,
          requestedRadiusMiles: data.requestedRadiusMiles ?? REQUESTED_RADIUS_MILES,
          radiusMiles: data.radiusMiles === undefined ? REQUESTED_RADIUS_MILES : data.radiusMiles,
          widened: data.widened === true,
        });
      } catch {
        // Fail open: the visitor keeps the directory they already have.
        if (isCurrent()) fail("lookupFailed");
      }
    };

    const refused = (err: GeolocationPositionError | null, retried: boolean) => {
      if (!isCurrent()) return;
      const code = err?.code;
      // No fix in time, or none at all: ask once more, coarse and patient,
      // before telling the visitor anything.
      if (!retried && isRetryableGeoError(code)) {
        ask(COARSE_FIX, true);
        return;
      }
      if (code === GEO_PERMISSION_DENIED) {
        void readGeolocationPermission(nav as NavigatorLike | undefined).then((permission) => {
          if (isCurrent()) fail(permission === "denied" ? "blocked" : "notShared");
        });
        return;
      }
      fail(code === GEO_TIMEOUT ? "timeout" : "unavailable");
    };

    function ask(options: PositionOptions, retried: boolean) {
      try {
        device.getCurrentPosition(
          (pos) => {
            if (isCurrent()) void showNearby(pos);
          },
          (err) => refused(err, retried),
          options,
        );
      } catch {
        refused(null, retried);
      }
    }

    // Synchronously, inside the tap: this call is what puts the Allow sheet
    // on an iPhone's screen.
    ask(PRECISE_FIX, false);
  };

  const showMore = async (from: Located, nextAt: number) => {
    if (from.more === "loading") return;
    const attempt = attemptRef.current;
    const settle = (next: Located) => {
      // The list this was for may have gone meanwhile, for the directory or a new search.
      if (attempt === attemptRef.current) setState(next);
    };
    setState({ ...from, more: "loading" });
    try {
      const data = await lookUpNear(from.origin, nextAt);
      const known = new Set(from.items.map((p) => p.id));
      settle({
        ...from,
        items: [...from.items, ...data.items.filter((p) => !known.has(p.id))],
        total: data.total ?? from.total,
        nextAt: data.nextAt,
        more: "idle",
        landOn: { card: nearestShown(from).length },
      });
    } catch {
      settle({ ...from, more: "failed" });
    }
  };

  const tryAgain = () => {
    // The Try again button leaves with the message; keep keyboard focus on
    // the control that stays.
    buttonRef.current?.focus();
    locate();
  };

  const showDirectory = () => {
    attemptRef.current += 1;
    // This control leaves with the sentence it sits in; keep keyboard focus on
    // the one that stays.
    buttonRef.current?.focus();
    setState({ kind: "idle", restoredTotal: total });
  };

  const steps =
    problem && (problem.problem === "blocked" || problem.problem === "notShared")
      ? stepsFor(problem.platform, labels)
      : [];
  const directoryLine =
    state.kind === "idle" && typeof total === "number" && total > parishes.length ? (
      <p className="vf-fineprint vf-locator-line">{directorySizeText(total, locale, labels)}</p>
    ) : null;
  // No title changes when the directory comes back, so this is the only word of it.
  const announceDirectory = state.kind === "idle" && state.restoredTotal === total;

  return (
    <div>
      <div className="vf-locator">
        <ListControls>
          {search}
          <div className="vf-locator-actions">
            {filter}
            {/* Never disabled and never renamed: a tap while an earlier ask is
                still open simply asks again, and the name a screen reader
                announced is the name that stays focused. */}
            <button ref={buttonRef} type="button" onClick={locate} className="vf-btn vf-btn-ghost">
              <LocationIcon />
              {labels.button}
            </button>
          </div>
        </ListControls>
        <div className={problem ? "vf-locator-problem" : undefined}>
          {announceDirectory ? null : directoryLine}
          {/* Always in the page, so a screen reader hears each new answer. */}
          <div role="status" aria-live="polite">
            {announceDirectory ? directoryLine : null}
            {state.kind === "locating" ? (
              <p className="vf-fineprint vf-locator-line">{labels.locating}</p>
            ) : null}
            {located ? (
              <p className="vf-fineprint vf-locator-line">
                {locatedMessage(located, labels.near)}{" "}
                <button type="button" onClick={showDirectory} className="vf-link -my-1 py-1">
                  {labels.showDirectory}
                </button>
              </p>
            ) : null}
            {problem ? (
              <div className="vf-reading">
                <p>{problemMessage(problem.problem, labels)}</p>
                {steps.length > 0 ? (
                  <>
                    <p className="vf-eyebrow">{labels.howTo}</p>
                    <ol className="!mt-2">
                      {steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
          {problem && RETRYABLE.has(problem.problem) ? (
            <button type="button" onClick={tryAgain} className="vf-btn vf-btn-sm vf-btn-ghost mt-3">
              {labels.tryAgain}
            </button>
          ) : null}
        </div>
      </div>

      {!located && shown.length === 0 && empty ? (
        empty
      ) : shown.length > 0 ? (
        <div ref={listRef}>
          <PaginatedGrid
            columns={3}
            items={shown.map((p) => (
              <ParishCard
                key={p.id}
                name={p.title}
                href={`/parishes/${p.slug}`}
                designation={p.designation}
                address={p.address}
                postalCode={p.postalCode}
                city={p.city}
                state={p.state}
                country={p.country}
                countryCode={p.countryCode}
                latitude={p.latitude}
                longitude={p.longitude}
                // Only ever shown once the visitor has located themselves — the plain
                // directory has no origin to measure from and no distance to claim.
                distanceSlot={located ? distanceAway(located, p, awayTemplate) : null}
                locale={locale}
                mapsLabels={labels.maps}
              />
            ))}
          />
          {located && located.nextAt !== null ? (
            <div className="mt-[var(--space-related)] text-center">
              <p className="vf-fineprint">
                {fill(labels.near.shown, {
                  shown: inDigits(shown.length, locale),
                  total: inDigits(located.total, locale),
                })}
              </p>
              {located.more === "failed" ? (
                <p role="alert" className="vf-notice vf-notice-error mt-3">
                  {labels.near.moreFailed}
                </p>
              ) : null}
              <button
                type="button"
                className="vf-btn vf-btn-ghost mt-3"
                aria-disabled={located.more === "loading"}
                aria-busy={located.more === "loading"}
                onClick={() => void showMore(located, located.nextAt!)}
              >
                {labels.near.showMore}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {located ? null : pagination}
      {shown.length > 0 ? (
        // The directory's records come from OpenStreetMap, whose licence (the ODbL)
        // asks for this credit wherever its data is shown.
        <p className="vf-entry-meta">
          <a href={OSM_ATTRIBUTION.url} rel="noopener noreferrer">
            {labels.maps.mapCredit}
          </a>
        </p>
      ) : null}
    </div>
  );
}

/**
 * "800 ft away" / "A 2,4 km de distância", recomputed by haversine from the
 * visitor's own fix. The API's SQL distance is the fallback for a row whose
 * stored coordinate did not come back with the projection.
 */
function distanceAway(state: Located, p: ParishListItem, template?: string): string | null {
  const miles =
    parishDistanceMiles(state.origin, {
      latitude: p.latitude ?? undefined,
      longitude: p.longitude ?? undefined,
    }) ?? p.distanceMiles;
  return formatDistanceAway(miles, state.display, template);
}

function LocationIcon() {
  return (
    <svg
      aria-hidden="true"
      width="1.15em"
      height="1.15em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}
