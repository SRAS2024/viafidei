/**
 * The pages that take gifts through Stripe.js. src/middleware.ts gives these alone a
 * Content-Security-Policy that lets Stripe in; every other page keeps the site's own.
 *
 * A browser keeps the policy of the page it loaded for as long as that document lives, and
 * a move inside the site (a Next.js <Link>, router.push) keeps the document. Reached that
 * way from any other page, the Give page still carried that page's policy, the browser
 * refused Stripe.js, and the page said "Something went wrong. Please reload the page and
 * try again." although nothing was wrong (2026-12-05: the footer's Give link was a <Link>).
 * So the Give page is always loaded afresh: links to it are plain <a> elements
 * (src/lib/footer-links.ts, the thank-you page), and the form reloads the page once if it
 * finds it was reached by a move all the same (GiveForm).
 */
export const GIVE_PATHS: ReadonlySet<string> = new Set(["/give", "/give/thank-you"]);

export function isGivePath(pathname: string): boolean {
  return GIVE_PATHS.has(pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);
}

type NavigationWindow = Pick<Window, "performance">;

/**
 * Whether this document was loaded at a Give page, so that its policy lets Stripe.js in.
 * Read from the document's own navigation record, which keeps the address the document
 * was loaded at: a move inside the site changes the address bar, not that record (checked
 * in Chromium and WebKit). Null when the browser keeps no such record.
 */
export function documentLoadedAtGivePage(win: NavigationWindow = window): boolean | null {
  try {
    const [entry] = win.performance?.getEntriesByType?.("navigation") ?? [];
    if (!entry?.name) return null;
    return isGivePath(new URL(entry.name).pathname);
  } catch {
    return null;
  }
}

/** sessionStorage key: when the Give page last loaded itself afresh. */
export const GIVE_RELOAD_MARK = "vf-give-reloaded-at";
/** A second reload this soon after the first is never made, so the page cannot loop. */
export const GIVE_RELOAD_GUARD_MS = 30_000;

type ReloadWindow = Pick<Window, "sessionStorage"> & { location: Pick<Location, "reload"> };

/**
 * Loads the Give page afresh, so that it has its own policy. At most once in
 * GIVE_RELOAD_GUARD_MS, and never when the browser keeps no session storage to remember
 * that it did: false then, and the page goes on as it is.
 */
export function reloadGivePageOnce(win: ReloadWindow = window, now: number = Date.now()): boolean {
  try {
    const last = Number(win.sessionStorage.getItem(GIVE_RELOAD_MARK) ?? "0");
    if (Number.isFinite(last) && now - last >= 0 && now - last < GIVE_RELOAD_GUARD_MS) {
      return false;
    }
    win.sessionStorage.setItem(GIVE_RELOAD_MARK, String(now));
  } catch {
    return false;
  }
  win.location.reload();
  return true;
}
