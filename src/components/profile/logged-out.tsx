"use client";

import type { LoggedOutLabels } from "./logged-out-labels";

/**
 * Whether the server refused because nobody is logged in in this browser any more (logged out
 * of every device in another window, the password changed or the account deleted in an app),
 * or, with 403, because somebody else is by now. "Please try again" is wrong there, for it
 * can never work; the way on is to log in. A refusal for the terms, or for a wrong password,
 * is told apart before this is asked.
 */
export function isLoggedOut(res: Pick<Response, "status">): boolean {
  return res.status === 401 || res.status === 403;
}

/**
 * Opens in a new tab, so that this page and whatever is written in it stay as they are. Only
 * ever shown after a press, so never by the server, which has no `window`.
 */
export function LogInLink({
  label,
  next = `${window.location.pathname}${window.location.search}`,
}: {
  label: string;
  /** The page to come to after logging in; this one, when not given. */
  next?: string;
}) {
  return (
    <a
      href={`/login?next=${encodeURIComponent(next).replaceAll("%2F", "/")}`}
      target="_blank"
      rel="noopener noreferrer"
      className="vf-link"
    >
      {label}
    </a>
  );
}

/** What to say then, and the way to log in. */
export function LoggedOut({ labels, next }: { labels: LoggedOutLabels; next?: string }) {
  return (
    <>
      {labels.signedOut} <LogInLink label={labels.logInNewTab} next={next} />
    </>
  );
}
