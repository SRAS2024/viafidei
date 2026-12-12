import type { ParishCardLabels } from "@/components/ui/ParishCard";
import { pluralForms } from "@/lib/i18n/plural";
import type { Translator } from "@/lib/i18n/translator";

/**
 * Every sentence the "Use my location" control can say, already in the
 * reader's language. The locator is a client component, so /parishes looks the
 * words up on the server and hands them down as plain strings.
 */
export interface LocatorLabels {
  button: string;
  locating: string;
  tryAgain: string;
  /** Heading over the platform's steps. */
  howTo: string;
  /** The browser has location blocked for this site (Permissions API: "denied"). */
  blocked: string;
  /** The device said no without the site being blocked: Don't Allow, or Location Services off. */
  notShared: string;
  timeout: string;
  unavailable: string;
  unsupported: string;
  insecure: string;
  /** The device answered but /api/parishes/near did not. */
  lookupFailed: string;
  /** How many parishes the directory has, in each plural form: {count}. */
  directorySize: Readonly<Record<string, string>>;
  /** The way back from the nearest parishes to the directory. */
  showDirectory: string;
  /** The button of each church's card, and the credit of the map data under the list. */
  maps: ParishCardLabels;
  /** What the list of nearest parishes holds, with {distance} and {wider}. */
  near: {
    /** The distance asked for answered. */
    within: string;
    /** It did not; a wider one did. */
    widened: string;
    /** Only a search without a limit did. */
    anywhere: string;
    /** There is no parish at all. */
    none: string;
    /** How many of how many are on the page, while there are more: {shown}, {total}. */
    shown: string;
    showMore: string;
    moreFailed: string;
  };
  steps: {
    iosSafariSettings: string;
    iosSafariSite: string;
    iosOtherSettings: string;
    androidSite: string;
    androidDevice: string;
    /** Safari on a Mac: its per-site switch is in Safari's Settings window. */
    macSafariSite: string;
    desktopSite: string;
    desktopDevice: string;
  };
}

/** The words of a church's card, on its own page and in the directory. */
export function parishCardLabels(t: Translator): ParishCardLabels {
  return {
    directions: t("parishes.directions"),
    directionsTo: t("parishes.directionsTo"),
    lookUp: t("parishes.lookUp"),
    lookUpNamed: t("parishes.lookUpNamed"),
    mapCredit: t("parishes.mapCredit"),
  };
}

export function parishLocatorLabels(t: Translator): LocatorLabels {
  return {
    button: t("parishes.locate.button"),
    locating: t("parishes.locate.locating"),
    tryAgain: t("parishes.locate.tryAgain"),
    howTo: t("parishes.locate.howTo"),
    blocked: t("parishes.locate.blocked"),
    notShared: t("parishes.locate.notShared"),
    timeout: t("parishes.locate.timeout"),
    unavailable: t("parishes.locate.unavailable"),
    unsupported: t("parishes.locate.unsupported"),
    insecure: t("parishes.locate.insecure"),
    lookupFailed: t("parishes.locate.lookupFailed"),
    directorySize: pluralForms(t, "parishes.directorySize"),
    showDirectory: t("parishes.showDirectory"),
    maps: parishCardLabels(t),
    near: {
      within: t("parishes.near.within"),
      widened: t("parishes.near.widened"),
      anywhere: t("parishes.near.anywhere"),
      none: t("parishes.near.none"),
      shown: t("parishes.near.shown"),
      showMore: t("common.showMore"),
      moreFailed: t("parishes.near.moreFailed"),
    },
    steps: {
      iosSafariSettings: t("parishes.locate.steps.iosSafariSettings"),
      iosSafariSite: t("parishes.locate.steps.iosSafariSite"),
      iosOtherSettings: t("parishes.locate.steps.iosOtherSettings"),
      androidSite: t("parishes.locate.steps.androidSite"),
      androidDevice: t("parishes.locate.steps.androidDevice"),
      macSafariSite: t("parishes.locate.steps.macSafariSite"),
      desktopSite: t("parishes.locate.steps.desktopSite"),
      desktopDevice: t("parishes.locate.steps.desktopDevice"),
    },
  };
}
